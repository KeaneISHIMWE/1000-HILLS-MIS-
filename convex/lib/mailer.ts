import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import {
  BUSINESS_EMAIL_DOMAIN,
  isEmailAddress,
  normaliseEmail,
  type EmailContent,
} from "./email";

/**
 * Queueing side of outbound mail.
 *
 * Called from inside the mutation that caused the message, so an invitation is
 * queued in the same transaction as the meeting it announces: if the mutation
 * rolls back there is no orphan email, and if Dime Mail is down the meeting is
 * still created. The row is picked up immediately afterwards by
 * `internal.email.deliver`, which owns the network call — a mutation cannot
 * perform one, and would not want to: a slow provider must not hold a database
 * transaction open.
 */

export type EmailKind =
  | "meeting_invite"
  | "meeting_changed"
  | "welcome"
  | "mail"
  | "chat"
  | "announcement";

/** The company mail domain for this deployment. */
export function businessEmailDomain(): string {
  return normaliseEmail(
    process.env.BUSINESS_EMAIL_DOMAIN || BUSINESS_EMAIL_DOMAIN,
  );
}

/** Base URL used for the links inside emails. */
export function siteUrl(): string {
  return (process.env.SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
}

export function appLink(path: string): string {
  return `${siteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

/**
 * Kigali time, spelled out — the reader of a meeting invitation should not have
 * to work out which timezone a bare timestamp is in.
 */
export function formatWhen(startAt: number, endAt?: number): string {
  const date = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Kigali",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(startAt);

  const time = (value: number) =>
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Kigali",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(value);

  const span = endAt ? `${time(startAt)}–${time(endAt)}` : time(startAt);
  return `${date}, ${span} (Kigali time)`;
}

/**
 * Records an outbound message and schedules its delivery.
 *
 * @returns the queue row id, or `null` when there was no valid address to send
 *   to — a caller with an empty recipient list is not an error.
 */
export async function queueEmail(
  ctx: MutationCtx,
  args: {
    to: string | string[];
    cc?: string[];
    content: EmailContent;
    kind: EmailKind;
    fromEmployeeId?: Id<"employees">;
    /** Set when this is the Dime Mail relay of an in-app mail message. */
    mailMessageId?: Id<"mailMessages">;
  },
): Promise<Id<"emailMessages"> | null> {
  const clean = (values: string[]) =>
    Array.from(new Set(values.map(normaliseEmail).filter(isEmailAddress)));

  const to = clean(Array.isArray(args.to) ? args.to : [args.to]);
  if (to.length === 0) return null;

  const cc = clean(args.cc ?? []).filter((address) => !to.includes(address));

  const emailId = await ctx.db.insert("emailMessages", {
    to,
    cc: cc.length > 0 ? cc : undefined,
    subject: args.content.subject,
    body: args.content.body,
    kind: args.kind,
    fromEmployeeId: args.fromEmployeeId,
    mailMessageId: args.mailMessageId,
    status: "queued",
    attempts: 0,
  });

  await ctx.scheduler.runAfter(0, internal.email.deliver, { emailId });
  return emailId;
}
