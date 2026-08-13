import { v } from "convex/values";
import {
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { requireAnyCapability, requireCapability } from "./lib/guards";
import { loadEmployeeMap } from "./employees";
import { DEFAULT_SENDER, SENDER_NAME } from "./lib/email";

/**
 * Dime Mail delivery.
 *
 * Everything the system emails — meeting invitations, welcome messages, the
 * relay of in-app mail and chat — is routed through Dime Mail, the company mail
 * service. This module owns the network call and the delivery record; the
 * queueing side lives in `lib/mailer.ts`.
 *
 * Two properties are deliberate. First, a failure is *recorded*, not thrown: the
 * business change that triggered the message has already committed, so the only
 * useful response to a provider outage is a retry and a visible failed row.
 * Second, an unconfigured deployment does not pretend to send. The row is marked
 * `dropped` with the reason, so the outbox shows the truth rather than a queue
 * that never moves.
 */

const MAX_ATTEMPTS = 3;
/** 1 min, then 5 — long enough to outlast a provider blip, short enough to matter. */
const RETRY_DELAYS_MS = [60_000, 300_000];

type Transport = {
  url: string;
  key: string;
  from: string;
  fromName: string;
};

function transport(): Transport | null {
  const url = process.env.DIME_MAIL_API_URL;
  const key = process.env.DIME_MAIL_API_KEY;
  if (!url || !key) return null;

  return {
    url,
    key,
    from: process.env.DIME_MAIL_FROM || DEFAULT_SENDER,
    fromName: process.env.DIME_MAIL_FROM_NAME || SENDER_NAME,
  };
}

export const record = internalQuery({
  args: { emailId: v.id("emailMessages") },
  handler: async (ctx, args) => ctx.db.get(args.emailId),
});

export const markSent = internalMutation({
  args: {
    emailId: v.id("emailMessages"),
    providerId: v.optional(v.string()),
    attempts: v.number(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.emailId, {
      status: "sent",
      sentAt: Date.now(),
      providerId: args.providerId,
      attempts: args.attempts,
      error: undefined,
    });
  },
});

export const markFailed = internalMutation({
  args: {
    emailId: v.id("emailMessages"),
    error: v.string(),
    attempts: v.number(),
    /** `dropped` is terminal: never attempted, rather than attempted and failed. */
    dropped: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const exhausted = args.attempts >= MAX_ATTEMPTS;

    await ctx.db.patch(args.emailId, {
      status: args.dropped ? "dropped" : exhausted ? "failed" : "queued",
      error: args.error,
      attempts: args.attempts,
    });

    if (args.dropped || exhausted) return;

    const delay =
      RETRY_DELAYS_MS[Math.min(args.attempts - 1, RETRY_DELAYS_MS.length - 1)];
    await ctx.scheduler.runAfter(delay, internal.email.deliver, {
      emailId: args.emailId,
    });
  },
});

export const deliver = internalAction({
  args: { emailId: v.id("emailMessages") },
  handler: async (ctx, args) => {
    const message = await ctx.runQuery(internal.email.record, {
      emailId: args.emailId,
    });

    // Already delivered, or the queue row was removed under us.
    if (!message || message.status === "sent" || message.status === "dropped") {
      return { ok: false as const, reason: "not_deliverable" };
    }

    const config = transport();
    if (!config) {
      await ctx.runMutation(internal.email.markFailed, {
        emailId: args.emailId,
        error:
          "Dime Mail is not configured for this deployment — set DIME_MAIL_API_URL and DIME_MAIL_API_KEY.",
        attempts: message.attempts,
        dropped: true,
      });
      return { ok: false as const, reason: "not_configured" };
    }

    const attempts = message.attempts + 1;

    try {
      const response = await fetch(config.url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${config.key}`,
        },
        body: JSON.stringify({
          from: { email: config.from, name: config.fromName },
          to: message.to,
          cc: message.cc ?? [],
          subject: message.subject,
          text: message.body,
          // Lets Dime Mail group the message in their own reporting, and lets us
          // find the counterpart of a queue row in their logs.
          tags: [message.kind],
          reference: args.emailId,
        }),
      });

      if (!response.ok) {
        const detail = (await response.text()).slice(0, 500);
        throw new Error(`Dime Mail responded ${response.status}: ${detail}`);
      }

      // The provider id is useful but not essential — a 2xx is the delivery
      // contract, so an unparseable body must not fail an accepted message.
      let providerId: string | undefined;
      try {
        const payload = (await response.json()) as {
          id?: string;
          messageId?: string;
        };
        providerId = payload.id ?? payload.messageId;
      } catch {
        providerId = undefined;
      }

      await ctx.runMutation(internal.email.markSent, {
        emailId: args.emailId,
        providerId,
        attempts,
      });

      return { ok: true as const };
    } catch (caught) {
      await ctx.runMutation(internal.email.markFailed, {
        emailId: args.emailId,
        error: caught instanceof Error ? caught.message : String(caught),
        attempts,
      });
      return { ok: false as const, reason: "send_failed" };
    }
  },
});

/**
 * Outbox for Administration → Communication.
 *
 * "Did the invitation actually go out?" is an operational question, so the
 * answer belongs in the app rather than in the Convex logs.
 */
export const outbox = query({
  args: {
    status: v.optional(
      v.union(
        v.literal("queued"),
        v.literal("sent"),
        v.literal("failed"),
        v.literal("dropped"),
      ),
    ),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAnyCapability(ctx, ["settings.manage", "audit.read"]);

    const rows = args.status
      ? await ctx.db
          .query("emailMessages")
          .withIndex("by_status", (q) => q.eq("status", args.status!))
          .order("desc")
          .take(args.limit ?? 100)
      : await ctx.db.query("emailMessages").order("desc").take(args.limit ?? 100);

    const senders = await loadEmployeeMap(
      ctx,
      rows.map((row) => row.fromEmployeeId),
    );

    return rows.map((row) => ({
      _id: row._id,
      _creationTime: row._creationTime,
      to: row.to,
      cc: row.cc ?? [],
      subject: row.subject,
      kind: row.kind,
      status: row.status,
      attempts: row.attempts,
      error: row.error ?? null,
      sentAt: row.sentAt ?? null,
      providerId: row.providerId ?? null,
      from: row.fromEmployeeId
        ? (senders.get(row.fromEmployeeId)?.name ?? null)
        : null,
    }));
  },
});

/** Counts for the outbox header, so a failure is visible without opening it. */
export const outboxSummary = query({
  args: {},
  handler: async (ctx) => {
    await requireAnyCapability(ctx, ["settings.manage", "audit.read"]);

    const recent = await ctx.db.query("emailMessages").order("desc").take(500);
    const count = (status: string) =>
      recent.filter((row) => row.status === status).length;

    return {
      total: recent.length,
      queued: count("queued"),
      sent: count("sent"),
      failed: count("failed"),
      dropped: count("dropped"),
      configured: Boolean(process.env.DIME_MAIL_API_URL),
    };
  },
});

/** Re-queues a failed or dropped message — e.g. after fixing the credentials. */
export const resend = mutation({
  args: { emailId: v.id("emailMessages") },
  handler: async (ctx, args) => {
    await requireCapability(ctx, "settings.manage");

    const message = await ctx.db.get(args.emailId);
    if (!message) return { ok: false };

    await ctx.db.patch(args.emailId, {
      status: "queued",
      attempts: 0,
      error: undefined,
    });
    await ctx.scheduler.runAfter(0, internal.email.deliver, {
      emailId: args.emailId,
    });

    return { ok: true };
  },
});
