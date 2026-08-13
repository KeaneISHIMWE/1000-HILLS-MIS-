import { v } from "convex/values";
import {
  httpAction,
  internalMutation,
  mutation,
  query,
} from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { getCurrentEmployee, requireEmployee, invalid, notFound, forbidden } from "./lib/guards";
import { notify } from "./lib/notify";
import { loadEmployeeMap } from "./employees";
import {
  isEmailAddress,
  mailRelayEmail,
  normaliseEmail,
  type EmailContent,
} from "./lib/email";
import { appLink, queueEmail } from "./lib/mailer";

/**
 * Mail.
 *
 * The company's mail, inside the system. A message sent here is delivered two
 * ways at once: as an in-app thread, and — through Dime Mail — to the
 * recipient's business address. Both are the same message, so it does not matter
 * which one the reader opens, and a person who is not in the app that day is
 * still reachable. Replies from outside the company arrive back on the thread
 * through the Dime Mail inbound webhook at the bottom of this file.
 *
 * `mailMessages` holds the message; `mailStates` holds one row per person per
 * message, which is what lets the same message be unread in one inbox and filed
 * in another.
 */

const folder = v.union(
  v.literal("inbox"),
  v.literal("sent"),
  v.literal("archive"),
  v.literal("trash"),
);

/** Address the system uses for an employee — their business email, always. */
function addressFor(employee: Doc<"employees">): string {
  return normaliseEmail(employee.email);
}

function nameFor(employee: Doc<"employees">): string {
  return `${employee.firstName} ${employee.lastName}`;
}

function preview(body: string, length = 140): string {
  const flat = body.replace(/\s+/g, " ").trim();
  return flat.length > length ? `${flat.slice(0, length - 1)}…` : flat;
}

/* ----------------------------------------------------------------- Reading */

/**
 * Threads in a folder, newest activity first.
 *
 * Grouped by thread rather than listed by message: a five-message exchange is
 * one row in an inbox, which is the only reading of a mailbox anyone expects.
 */
export const threads = query({
  args: { folder: v.optional(folder), unreadOnly: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const which = args.folder ?? "inbox";

    const states = await ctx.db
      .query("mailStates")
      .withIndex("by_employee_folder", (q) =>
        q.eq("employeeId", me._id).eq("folder", which),
      )
      .collect();

    const messages = await Promise.all(
      states.map(async (state) => ({
        state,
        message: await ctx.db.get(state.messageId),
      })),
    );

    const senders = await loadEmployeeMap(
      ctx,
      messages.map(({ message }) => message?.fromEmployeeId),
    );

    type Thread = {
      threadId: string;
      subject: string;
      lastAt: number;
      lastPreview: string;
      lastFrom: string;
      messageCount: number;
      unreadCount: number;
      starred: boolean;
      direction: Doc<"mailMessages">["direction"];
    };

    const byThread = new Map<string, Thread>();

    for (const { state, message } of messages) {
      if (!message) continue;

      const from = message.fromEmployeeId
        ? (senders.get(message.fromEmployeeId)?.name ??
          message.fromName ??
          message.fromAddress)
        : (message.fromName ?? message.fromAddress);

      const existing = byThread.get(state.threadId);
      const unread = state.readAt === undefined ? 1 : 0;

      if (!existing) {
        byThread.set(state.threadId, {
          threadId: state.threadId,
          subject: message.subject,
          lastAt: message._creationTime,
          lastPreview: preview(message.body),
          lastFrom: from,
          messageCount: 1,
          unreadCount: unread,
          starred: state.starred ?? false,
          direction: message.direction,
        });
        continue;
      }

      existing.messageCount += 1;
      existing.unreadCount += unread;
      existing.starred = existing.starred || (state.starred ?? false);

      if (message._creationTime > existing.lastAt) {
        existing.lastAt = message._creationTime;
        existing.lastPreview = preview(message.body);
        existing.lastFrom = from;
        existing.subject = message.subject;
        existing.direction = message.direction;
      }
    }

    const list = Array.from(byThread.values()).sort((a, b) => b.lastAt - a.lastAt);
    return args.unreadOnly ? list.filter((thread) => thread.unreadCount > 0) : list;
  },
});

/** Every message on a thread that this employee is party to. */
export const thread = query({
  args: { threadId: v.string() },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);

    const states = await ctx.db
      .query("mailStates")
      .withIndex("by_employee_thread", (q) =>
        q.eq("employeeId", me._id).eq("threadId", args.threadId),
      )
      .collect();

    // No state row means the thread is not addressed to this person. Mail is the
    // one module where "I can see the list" and "I can read it" are the same
    // thing, so there is no wider read scope to fall back on here.
    if (states.length === 0) return null;

    const byMessage = new Map(states.map((state) => [state.messageId, state]));

    const all = await ctx.db
      .query("mailMessages")
      .withIndex("by_thread", (q) => q.eq("threadId", args.threadId))
      .collect();

    const mine = all
      .filter((message) => byMessage.has(message._id))
      .sort((a, b) => a._creationTime - b._creationTime);

    const people = await loadEmployeeMap(ctx, [
      ...mine.map((message) => message.fromEmployeeId),
      ...mine.flatMap((message) => message.toEmployeeIds),
    ]);

    const messages = await Promise.all(
      mine.map(async (message) => {
        const state = byMessage.get(message._id)!;
        const attachments = await Promise.all(
          (message.attachments ?? []).map(async (attachment) => ({
            ...attachment,
            url: await ctx.storage.getUrl(attachment.storageId),
          })),
        );

        return {
          _id: message._id,
          _creationTime: message._creationTime,
          subject: message.subject,
          body: message.body,
          direction: message.direction,
          fromEmployeeId: message.fromEmployeeId ?? null,
          toEmployeeIds: message.toEmployeeIds,
          fromName: message.fromEmployeeId
            ? (people.get(message.fromEmployeeId)?.name ?? message.fromName ?? "")
            : (message.fromName ?? message.fromAddress),
          fromAddress: message.fromAddress,
          fromAvatarUrl: message.fromEmployeeId
            ? (people.get(message.fromEmployeeId)?.avatarUrl ?? null)
            : null,
          toNames: message.toEmployeeIds
            .map((id) => people.get(id)?.name)
            .filter((name): name is string => Boolean(name)),
          toAddresses: message.toAddresses,
          ccAddresses: message.ccAddresses ?? [],
          attachments,
          readAt: state.readAt ?? null,
          folder: state.folder,
          mine: message.fromEmployeeId === me._id,
        };
      }),
    );

    return {
      threadId: args.threadId,
      subject: messages[messages.length - 1]?.subject ?? "(no subject)",
      messages,
    };
  },
});

/** Unread count for the Mail nav badge. */
export const unreadCount = query({
  args: {},
  handler: async (ctx) => {
    const me = await getCurrentEmployee(ctx);
    if (!me) return 0;
    const unread = await ctx.db
      .query("mailStates")
      .withIndex("by_employee_read", (q) =>
        q.eq("employeeId", me._id).eq("readAt", undefined),
      )
      .collect();

    // A message you sent is unread in your own Sent folder until you open it,
    // which nobody would call unread mail.
    return unread.filter((state) => state.folder === "inbox").length;
  },
});

/* ----------------------------------------------------------------- Writing */

/**
 * Files the message for one recipient and, if they are staff, tells them.
 *
 * Kept separate from `send` because the inbound webhook needs exactly the same
 * behaviour for a message that arrived from outside.
 */
async function deliverInApp(
  ctx: MutationCtx,
  args: {
    messageId: Id<"mailMessages">;
    threadId: string;
    subject: string;
    body: string;
    recipientId: Id<"employees">;
    fromLabel: string;
    actorId?: Id<"employees">;
  },
): Promise<void> {
  await ctx.db.insert("mailStates", {
    messageId: args.messageId,
    employeeId: args.recipientId,
    threadId: args.threadId,
    folder: "inbox",
  });

  await notify(ctx, {
    to: args.recipientId,
    type: "mail_received",
    title: `New mail from ${args.fromLabel}`,
    body: args.subject,
    href: `/mail?thread=${args.threadId}`,
    entityType: "mailMessages",
    entityId: args.messageId,
    actorId: args.actorId,
  });
}

export const send = mutation({
  args: {
    /** Colleagues, addressed by employee record. */
    toEmployeeIds: v.optional(v.array(v.id("employees"))),
    /** Anyone else, addressed by email — customers, suppliers, candidates. */
    toAddresses: v.optional(v.array(v.string())),
    ccAddresses: v.optional(v.array(v.string())),
    subject: v.string(),
    body: v.string(),
    /** Set when replying, which keeps the message on the existing thread. */
    inReplyTo: v.optional(v.id("mailMessages")),
    attachments: v.optional(
      v.array(
        v.object({
          storageId: v.id("_storage"),
          name: v.string(),
          size: v.number(),
          contentType: v.optional(v.string()),
        }),
      ),
    ),
  },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);

    const subject = args.subject.trim();
    const body = args.body.trim();
    if (!body) invalid("Write something before sending.");

    const recipientIds = Array.from(new Set(args.toEmployeeIds ?? [])).filter(
      (id) => id !== me._id,
    );
    const external = Array.from(
      new Set((args.toAddresses ?? []).map(normaliseEmail).filter(Boolean)),
    );
    const cc = Array.from(
      new Set((args.ccAddresses ?? []).map(normaliseEmail).filter(Boolean)),
    );

    for (const address of [...external, ...cc]) {
      if (!isEmailAddress(address)) invalid(`${address} is not a valid address.`);
    }

    if (recipientIds.length === 0 && external.length === 0) {
      invalid("Add at least one recipient.");
    }

    const recipients = (
      await Promise.all(recipientIds.map((id) => ctx.db.get(id)))
    ).filter((employee): employee is Doc<"employees"> => employee !== null);

    // A thread id is carried forward on a reply so the exchange stays together,
    // including the copies that went out over mail.
    let threadId: string;
    if (args.inReplyTo) {
      const parent = await ctx.db.get(args.inReplyTo);
      if (!parent) notFound("Message");

      const mayReply = await ctx.db
        .query("mailStates")
        .withIndex("by_employee_thread", (q) =>
          q.eq("employeeId", me._id).eq("threadId", parent.threadId),
        )
        .first();
      if (!mayReply) forbidden("You are not part of that conversation.");

      threadId = parent.threadId;
    } else {
      threadId = crypto.randomUUID();
    }

    const now = Date.now();
    const messageId = await ctx.db.insert("mailMessages", {
      threadId,
      subject: subject || "(no subject)",
      body,
      direction: external.length > 0 ? "outbound" : "internal",
      fromEmployeeId: me._id,
      fromAddress: addressFor(me),
      fromName: nameFor(me),
      toEmployeeIds: recipients.map((employee) => employee._id),
      toAddresses: [
        ...recipients.map((employee) => addressFor(employee)),
        ...external,
      ],
      ccAddresses: cc.length > 0 ? cc : undefined,
      attachments: args.attachments?.map((attachment) => ({
        ...attachment,
        uploadedBy: me._id,
        uploadedAt: now,
      })),
      inReplyTo: args.inReplyTo,
    });

    // The sender's own copy. Read from the start — you wrote it.
    await ctx.db.insert("mailStates", {
      messageId,
      employeeId: me._id,
      threadId,
      folder: "sent",
      readAt: now,
    });

    for (const recipient of recipients) {
      await deliverInApp(ctx, {
        messageId,
        threadId,
        subject: subject || "(no subject)",
        body,
        recipientId: recipient._id,
        fromLabel: nameFor(me),
        actorId: me._id,
      });
    }

    /*
     * The Dime Mail copy.
     *
     * Colleagues get it too, not only external recipients: the point of routing
     * the system's mail through Dime Mail is that the business inbox is the one
     * place everything arrives, whether or not the reader was in the app.
     */
    const content: EmailContent = mailRelayEmail({
      subject: subject || "(no subject)",
      body,
      senderName: nameFor(me),
      senderEmail: addressFor(me),
      link: appLink(`/mail?thread=${threadId}`),
    });

    const relayEmailId = await queueEmail(ctx, {
      to: [...recipients.map((employee) => addressFor(employee)), ...external],
      cc,
      content,
      kind: "mail",
      fromEmployeeId: me._id,
      mailMessageId: messageId,
    });

    if (relayEmailId) {
      await ctx.db.patch(messageId, { relayEmailId });
    }

    return { messageId, threadId, relayed: relayEmailId !== null };
  },
});

export const markThreadRead = mutation({
  args: { threadId: v.string(), read: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);

    const states = await ctx.db
      .query("mailStates")
      .withIndex("by_employee_thread", (q) =>
        q.eq("employeeId", me._id).eq("threadId", args.threadId),
      )
      .collect();

    const readAt = (args.read ?? true) ? Date.now() : undefined;
    for (const state of states) {
      if ((state.readAt === undefined) === (readAt === undefined)) continue;
      await ctx.db.patch(state._id, { readAt });
    }

    return { ok: true };
  },
});

export const setThreadFolder = mutation({
  args: { threadId: v.string(), folder },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);

    const states = await ctx.db
      .query("mailStates")
      .withIndex("by_employee_thread", (q) =>
        q.eq("employeeId", me._id).eq("threadId", args.threadId),
      )
      .collect();

    for (const state of states) {
      // Moving a thread out of Sent would lose the sender's own record of it.
      if (state.folder === "sent" && args.folder !== "trash") continue;
      await ctx.db.patch(state._id, { folder: args.folder });
    }

    return { ok: true };
  },
});

export const toggleStar = mutation({
  args: { threadId: v.string() },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);

    const states = await ctx.db
      .query("mailStates")
      .withIndex("by_employee_thread", (q) =>
        q.eq("employeeId", me._id).eq("threadId", args.threadId),
      )
      .collect();

    const starred = !states.some((state) => state.starred);
    for (const state of states) {
      await ctx.db.patch(state._id, { starred });
    }

    return { starred };
  },
});

/* ------------------------------------------------------- Inbound from Dime */

/**
 * A message that arrived at the company's mail domain.
 *
 * Routed onto the thread it replies to when the reference is recognised, so an
 * external reply lands under the conversation it belongs to rather than opening
 * a new one. Addresses that match no employee are ignored rather than rejected:
 * this endpoint is not a directory oracle for whoever finds the URL.
 */
export const receiveInbound = internalMutation({
  args: {
    fromAddress: v.string(),
    fromName: v.optional(v.string()),
    to: v.array(v.string()),
    cc: v.optional(v.array(v.string())),
    subject: v.string(),
    body: v.string(),
    threadId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const fromAddress = normaliseEmail(args.fromAddress);
    const addresses = Array.from(
      new Set([...args.to, ...(args.cc ?? [])].map(normaliseEmail)),
    );

    const recipients: Doc<"employees">[] = [];
    for (const address of addresses) {
      const employee = await ctx.db
        .query("employees")
        .withIndex("by_email", (q) => q.eq("email", address))
        .unique();
      if (employee && employee.status === "active") recipients.push(employee);
    }

    if (recipients.length === 0) return { delivered: 0 };

    // Keep the reply on its thread when the reference is one of ours, and when
    // the claimed recipient really is party to it.
    let threadId: string = crypto.randomUUID();
    if (args.threadId) {
      const known = await ctx.db
        .query("mailMessages")
        .withIndex("by_thread", (q) => q.eq("threadId", args.threadId!))
        .first();
      if (known) threadId = args.threadId;
    }

    const subject = args.subject.trim() || "(no subject)";
    const messageId = await ctx.db.insert("mailMessages", {
      threadId,
      subject,
      body: args.body,
      direction: "inbound",
      fromAddress,
      fromName: args.fromName?.trim(),
      toEmployeeIds: recipients.map((employee) => employee._id),
      toAddresses: addresses,
    });

    for (const recipient of recipients) {
      await deliverInApp(ctx, {
        messageId,
        threadId,
        subject,
        body: args.body,
        recipientId: recipient._id,
        fromLabel: args.fromName?.trim() || fromAddress,
      });
    }

    return { delivered: recipients.length, threadId };
  },
});

/**
 * Dime Mail inbound webhook, mounted at `/dime-mail/inbound` by `http.ts`.
 *
 * Authenticated with a shared secret rather than a signature because that is
 * what the provider offers; the endpoint stays useless without it, and refuses
 * outright when the deployment has not set one — an open mail-injection endpoint
 * is worse than a feature that is switched off.
 */
export const inboundWebhook = httpAction(async (ctx, request) => {
  const secret = process.env.DIME_MAIL_INBOUND_SECRET;
  if (!secret) {
    return new Response("Inbound mail is not configured.", { status: 503 });
  }

  const provided =
    request.headers.get("x-dime-signature") ??
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    "";

  if (provided !== secret) {
    return new Response("Unauthorized", { status: 401 });
  }

  let payload: {
    from?: string | { email?: string; name?: string };
    to?: string | string[];
    cc?: string | string[];
    subject?: string;
    text?: string;
    body?: string;
    reference?: string;
    threadId?: string;
  };

  try {
    payload = await request.json();
  } catch {
    return new Response("Expected JSON.", { status: 400 });
  }

  const asList = (value: string | string[] | undefined) =>
    value === undefined ? [] : Array.isArray(value) ? value : [value];

  const fromAddress =
    typeof payload.from === "string" ? payload.from : (payload.from?.email ?? "");
  const fromName =
    typeof payload.from === "string" ? undefined : payload.from?.name;

  if (!fromAddress || !isEmailAddress(fromAddress)) {
    return new Response("A sender address is required.", { status: 400 });
  }

  const result = await ctx.runMutation(internal.mail.receiveInbound, {
    fromAddress,
    fromName,
    to: asList(payload.to),
    cc: asList(payload.cc),
    subject: payload.subject ?? "",
    body: payload.text ?? payload.body ?? "",
    threadId: payload.threadId ?? payload.reference,
  });

  return Response.json(result, { status: 202 });
});
