import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { getCurrentEmployee, requireEmployee, invalid, notFound, forbidden } from "./lib/guards";
import { notify } from "./lib/notify";
import { loadEmployeeMap } from "./employees";
import { chatRelayEmail } from "./lib/email";
import { appLink, queueEmail } from "./lib/mailer";

/**
 * Chat.
 *
 * Real-time messaging between colleagues, direct or in a named group. Delivery
 * is Convex's reactivity — a message appears in the other person's window as
 * soon as it is written, with no socket to keep alive.
 *
 * Where chat meets mail is deliberate and narrow. Emailing every message would
 * make the business inbox useless, so a message is relayed to Dime Mail only
 * when the recipient has not been reading the channel: exactly the case where it
 * would otherwise sit unseen. Someone with the window open gets it in the app
 * and nothing in their inbox.
 */

/** How long since a read counts as "away", and so worth an email. */
const AWAY_AFTER_MS = 10 * 60_000;

/** Direct channels are keyed by their pair, so opening one twice reuses it. */
function directKeyFor(a: Id<"employees">, b: Id<"employees">): string {
  return [a, b].sort().join(":");
}

function nameFor(employee: Doc<"employees">): string {
  return `${employee.firstName} ${employee.lastName}`;
}

function isMember(channel: Doc<"chatChannels">, employeeId: Id<"employees">) {
  return channel.memberIds.includes(employeeId);
}

async function requireMembership(
  ctx: QueryCtx | MutationCtx,
  channelId: Id<"chatChannels">,
  employeeId: Id<"employees">,
): Promise<Doc<"chatChannels">> {
  const channel = await ctx.db.get(channelId);
  if (!channel) notFound("Conversation");
  if (!isMember(channel, employeeId)) {
    forbidden("You are not part of this conversation.");
  }
  return channel;
}

async function readCursor(
  ctx: QueryCtx | MutationCtx,
  channelId: Id<"chatChannels">,
  employeeId: Id<"employees">,
): Promise<Doc<"chatReads"> | null> {
  return ctx.db
    .query("chatReads")
    .withIndex("by_channel_employee", (q) =>
      q.eq("channelId", channelId).eq("employeeId", employeeId),
    )
    .unique();
}

/* ----------------------------------------------------------------- Reading */

/**
 * The signed-in employee's conversations, most recent first.
 *
 * Membership lives in an array on the channel rather than in a join table, and
 * is filtered here in the same way `meetings.list` filters participants — at
 * this company's size the whole channel list is a handful of rows, and the
 * alternative is a second table to keep in step with the first.
 */
export const channels = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireEmployee(ctx);

    const all = await ctx.db.query("chatChannels").collect();
    const mine = all.filter((channel) => isMember(channel, me._id));

    const people = await loadEmployeeMap(
      ctx,
      mine.flatMap((channel) => channel.memberIds),
    );

    const rows = await Promise.all(
      mine.map(async (channel) => {
        const cursor = await readCursor(ctx, channel._id, me._id);
        const since = cursor?.lastReadAt ?? 0;

        const messages = await ctx.db
          .query("chatMessages")
          .withIndex("by_channel", (q) => q.eq("channelId", channel._id))
          .collect();

        const unread = messages.filter(
          (message) =>
            message.authorId !== me._id && message._creationTime > since,
        ).length;

        const others = channel.memberIds
          .filter((id) => id !== me._id)
          .map((id) => people.get(id))
          .filter((person) => person !== undefined);

        return {
          _id: channel._id,
          kind: channel.kind,
          // A direct conversation is named after the other person, which is the
          // only label that makes sense in a list of them.
          label:
            channel.kind === "direct"
              ? (others[0]?.name ?? "Unknown colleague")
              : (channel.name ?? "Group"),
          jobTitle: channel.kind === "direct" ? (others[0]?.jobTitle ?? null) : null,
          avatarUrl: channel.kind === "direct" ? (others[0]?.avatarUrl ?? null) : null,
          members: others,
          memberCount: channel.memberIds.length,
          topic: channel.topic ?? null,
          lastMessageAt: channel.lastMessageAt ?? channel._creationTime,
          lastMessagePreview: channel.lastMessagePreview ?? null,
          lastMessageFrom: channel.lastMessageAuthorId
            ? (people.get(channel.lastMessageAuthorId)?.firstName ?? null)
            : null,
          unread,
        };
      }),
    );

    return rows.sort((a, b) => b.lastMessageAt - a.lastMessageAt);
  },
});

export const messages = query({
  args: { channelId: v.id("chatChannels"), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const channel = await requireMembership(ctx, args.channelId, me._id);

    const rows = await ctx.db
      .query("chatMessages")
      .withIndex("by_channel", (q) => q.eq("channelId", args.channelId))
      .order("desc")
      .take(args.limit ?? 100);

    const people = await loadEmployeeMap(ctx, [
      ...rows.map((message) => message.authorId),
      ...channel.memberIds,
    ]);

    const others = channel.memberIds
      .filter((id) => id !== me._id)
      .map((id) => people.get(id))
      .filter((person) => person !== undefined);

    return {
      channel: {
        _id: channel._id,
        kind: channel.kind,
        label:
          channel.kind === "direct"
            ? (others[0]?.name ?? "Unknown colleague")
            : (channel.name ?? "Group"),
        topic: channel.topic ?? null,
        members: channel.memberIds
          .map((id) => people.get(id))
          .filter((person) => person !== undefined),
      },
      // Read newest-first for the take, rendered oldest-first.
      messages: rows.reverse().map((message) => ({
        _id: message._id,
        _creationTime: message._creationTime,
        body: message.body,
        authorId: message.authorId,
        authorName: people.get(message.authorId)?.name ?? "Unknown",
        authorAvatarUrl: people.get(message.authorId)?.avatarUrl ?? null,
        mine: message.authorId === me._id,
        relayedByEmail: message.relayedAt !== undefined,
      })),
    };
  },
});

/** Unread messages across every conversation, for the nav badge. */
export const unreadCount = query({
  args: {},
  handler: async (ctx) => {
    const me = await getCurrentEmployee(ctx);
    if (!me) return 0;

    const all = await ctx.db.query("chatChannels").collect();
    const mine = all.filter((channel) => isMember(channel, me._id));

    let unread = 0;
    for (const channel of mine) {
      const cursor = await readCursor(ctx, channel._id, me._id);
      const since = cursor?.lastReadAt ?? 0;
      if ((channel.lastMessageAt ?? 0) <= since) continue;

      const messages = await ctx.db
        .query("chatMessages")
        .withIndex("by_channel", (q) => q.eq("channelId", channel._id))
        .collect();

      unread += messages.filter(
        (message) => message.authorId !== me._id && message._creationTime > since,
      ).length;
    }

    return unread;
  },
});

/* ----------------------------------------------------------------- Writing */

/** Opens the conversation with a colleague, reusing it if it already exists. */
export const startDirect = mutation({
  args: { employeeId: v.id("employees") },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    if (args.employeeId === me._id) {
      invalid("You cannot start a conversation with yourself.");
    }

    const other = await ctx.db.get(args.employeeId);
    if (!other) notFound("Employee");
    if (other.status !== "active") {
      invalid("That person is no longer active on the system.");
    }

    const directKey = directKeyFor(me._id, other._id);
    const existing = await ctx.db
      .query("chatChannels")
      .withIndex("by_direct_key", (q) => q.eq("directKey", directKey))
      .unique();

    if (existing) return { channelId: existing._id, created: false };

    const channelId = await ctx.db.insert("chatChannels", {
      kind: "direct",
      memberIds: [me._id, other._id],
      directKey,
      createdBy: me._id,
    });

    return { channelId, created: true };
  },
});

export const createGroup = mutation({
  args: {
    name: v.string(),
    topic: v.optional(v.string()),
    memberIds: v.array(v.id("employees")),
  },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);

    const name = args.name.trim();
    if (!name) invalid("Give the group a name.");

    const memberIds = Array.from(new Set([...args.memberIds, me._id]));
    if (memberIds.length < 2) invalid("Add at least one other person.");

    const channelId = await ctx.db.insert("chatChannels", {
      kind: "group",
      name,
      topic: args.topic?.trim(),
      memberIds,
      createdBy: me._id,
    });

    await notify(ctx, {
      to: memberIds,
      type: "chat_message",
      title: `You were added to ${name}`,
      href: `/chat?channel=${channelId}`,
      entityType: "chatChannels",
      entityId: channelId,
      actorId: me._id,
    });

    return { channelId };
  },
});

export const addMembers = mutation({
  args: {
    channelId: v.id("chatChannels"),
    memberIds: v.array(v.id("employees")),
  },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const channel = await requireMembership(ctx, args.channelId, me._id);

    // A direct conversation is between two people by definition; widening it
    // would silently expose an existing exchange to a third person.
    if (channel.kind === "direct") {
      invalid("Start a group instead of adding someone to a direct conversation.");
    }

    const added = args.memberIds.filter((id) => !channel.memberIds.includes(id));
    if (added.length === 0) return { added: 0 };

    await ctx.db.patch(args.channelId, {
      memberIds: [...channel.memberIds, ...added],
    });

    await notify(ctx, {
      to: added,
      type: "chat_message",
      title: `You were added to ${channel.name ?? "a group"}`,
      href: `/chat?channel=${args.channelId}`,
      entityType: "chatChannels",
      entityId: args.channelId,
      actorId: me._id,
    });

    return { added: added.length };
  },
});

export const send = mutation({
  args: { channelId: v.id("chatChannels"), body: v.string() },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const channel = await requireMembership(ctx, args.channelId, me._id);

    const body = args.body.trim();
    if (!body) invalid("Write a message first.");

    const now = Date.now();
    const messageId = await ctx.db.insert("chatMessages", {
      channelId: args.channelId,
      authorId: me._id,
      body,
    });

    const preview = body.length > 120 ? `${body.slice(0, 119)}…` : body;
    await ctx.db.patch(args.channelId, {
      lastMessageAt: now,
      lastMessagePreview: preview,
      lastMessageAuthorId: me._id,
    });

    // The author has, by definition, read their own message.
    const mine = await readCursor(ctx, args.channelId, me._id);
    if (mine) {
      await ctx.db.patch(mine._id, { lastReadAt: now });
    } else {
      await ctx.db.insert("chatReads", {
        channelId: args.channelId,
        employeeId: me._id,
        lastReadAt: now,
      });
    }

    const label =
      channel.kind === "direct"
        ? "your direct conversation"
        : `the ${channel.name ?? "group"} group`;

    let relayed = 0;

    for (const memberId of channel.memberIds) {
      if (memberId === me._id) continue;

      const member = await ctx.db.get(memberId);
      if (!member || member.status !== "active") continue;

      await notify(ctx, {
        to: memberId,
        type: "chat_message",
        title: `${nameFor(me)} sent you a message`,
        body: preview,
        href: `/chat?channel=${args.channelId}`,
        entityType: "chatMessages",
        entityId: messageId,
        actorId: me._id,
      });

      /*
       * Relay to Dime Mail only for members who are away.
       *
       * "Away" is a read cursor older than ten minutes, or no cursor at all. The
       * cursor is written on send as well as on read, so an active back-and-forth
       * never generates mail, and a message left hanging always does.
       */
      const cursor = await readCursor(ctx, args.channelId, memberId);
      const away = !cursor || now - cursor.lastReadAt > AWAY_AFTER_MS;
      if (!away) continue;

      const queued = await queueEmail(ctx, {
        to: member.email,
        content: chatRelayEmail({
          recipientFirstName: member.firstName,
          senderName: nameFor(me),
          channelLabel: label,
          message: body,
          link: appLink(`/chat?channel=${args.channelId}`),
        }),
        kind: "chat",
        fromEmployeeId: me._id,
      });

      if (queued) relayed += 1;
    }

    if (relayed > 0) {
      await ctx.db.patch(messageId, { relayedAt: now });
    }

    return { messageId, relayed };
  },
});

export const markRead = mutation({
  args: { channelId: v.id("chatChannels") },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    await requireMembership(ctx, args.channelId, me._id);

    const cursor = await readCursor(ctx, args.channelId, me._id);
    const lastReadAt = Date.now();

    if (cursor) {
      await ctx.db.patch(cursor._id, { lastReadAt });
    } else {
      await ctx.db.insert("chatReads", {
        channelId: args.channelId,
        employeeId: me._id,
        lastReadAt,
      });
    }

    return { ok: true };
  },
});

/** Leaves a group. Direct conversations stay for the record. */
export const leaveGroup = mutation({
  args: { channelId: v.id("chatChannels") },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const channel = await requireMembership(ctx, args.channelId, me._id);

    if (channel.kind === "direct") {
      invalid("A direct conversation cannot be left.");
    }

    await ctx.db.patch(args.channelId, {
      memberIds: channel.memberIds.filter((id) => id !== me._id),
    });

    return { ok: true };
  },
});
