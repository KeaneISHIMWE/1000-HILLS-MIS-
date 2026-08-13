/**
 * Email vocabulary: addresses and message bodies.
 *
 * Like `permissions.ts` and `domain.ts`, this file stays dependency-free so the
 * Next.js client can import it — the admin registration form needs the same
 * business-address rules the server enforces, and the mail composer needs the
 * same address validation. Nothing here talks to a network; sending lives in
 * `lib/mailer.ts` (queueing) and `email.ts` (delivery).
 */

/**
 * The company mail domain. Every employee is registered on an address at this
 * domain, and that address is where the system reaches them.
 *
 * Overridable per deployment via `BUSINESS_EMAIL_DOMAIN` (read server-side in
 * `email.ts`); this constant is the default and what the client renders as the
 * suffix in the registration form.
 */
export const BUSINESS_EMAIL_DOMAIN = "1000hillsenergy.com";

/** Address the system sends from when no `DIME_MAIL_FROM` is configured. */
export const DEFAULT_SENDER = `ims@${BUSINESS_EMAIL_DOMAIN}`;

export const SENDER_NAME = "1000 Hills IMS";

export function normaliseEmail(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Deliberately loose. The strict grammar of RFC 5322 accepts addresses no mail
 * server in Rwanda will ever route, and rejecting a valid address is worse than
 * accepting one that bounces — a bounce is visible in the outbox.
 */
export function isEmailAddress(value: string): boolean {
  const email = normaliseEmail(value);
  return /^[^\s@,;]+@[^\s@,;]+\.[a-z]{2,}$/i.test(email);
}

export function emailDomain(value: string): string {
  return normaliseEmail(value).split("@")[1] ?? "";
}

export function isBusinessEmail(
  value: string,
  domain: string = BUSINESS_EMAIL_DOMAIN,
): boolean {
  return isEmailAddress(value) && emailDomain(value) === normaliseEmail(domain);
}

/**
 * `first.last@domain`, punctuation and accents stripped.
 *
 * Used to pre-fill the address when an employee is registered, so the directory
 * ends up with one address shape rather than five.
 */
export function suggestBusinessEmail(
  firstName: string,
  lastName: string,
  domain: string = BUSINESS_EMAIL_DOMAIN,
): string {
  const slug = (part: string) =>
    part
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "");

  const local = [slug(firstName), slug(lastName)].filter(Boolean).join(".");
  return local ? `${local}@${normaliseEmail(domain)}` : "";
}

/** Splits a comma or semicolon separated list into addresses. */
export function parseAddressList(value: string): string[] {
  return Array.from(
    new Set(
      value
        .split(/[,;\n]/)
        .map((part) => normaliseEmail(part))
        .filter(Boolean),
    ),
  );
}

// --- Message bodies ---------------------------------------------------------

export type EmailContent = { subject: string; body: string };

const SIGN_OFF = [
  "—",
  "1000 Hills IMS",
  "This message was sent by the internal management system.",
].join("\n");

/** Joins body paragraphs and appends the sign-off, dropping empty lines. */
function compose(lines: (string | false | null | undefined)[]): string {
  return [...lines.filter((line): line is string => Boolean(line)), "", SIGN_OFF].join(
    "\n",
  );
}

export function meetingInviteEmail(args: {
  recipientFirstName: string;
  title: string;
  organizerName: string;
  when: string;
  location?: string;
  agenda?: string[];
  link: string;
}): EmailContent {
  return {
    subject: `Meeting invitation: ${args.title}`,
    body: compose([
      `Hello ${args.recipientFirstName},`,
      "",
      `${args.organizerName} has scheduled a meeting and included you as a participant.`,
      "",
      `  Meeting:  ${args.title}`,
      `  When:     ${args.when}`,
      args.location ? `  Where:    ${args.location}` : undefined,
      args.agenda && args.agenda.length > 0 ? "" : undefined,
      args.agenda && args.agenda.length > 0 ? "Agenda:" : undefined,
      ...(args.agenda ?? []).map((item, index) => `  ${index + 1}. ${item}`),
      "",
      `Details, agenda and minutes: ${args.link}`,
    ]),
  };
}

export function meetingChangedEmail(args: {
  recipientFirstName: string;
  title: string;
  organizerName: string;
  when: string;
  location?: string;
  cancelled: boolean;
  link: string;
}): EmailContent {
  return {
    subject: args.cancelled
      ? `Meeting cancelled: ${args.title}`
      : `Meeting updated: ${args.title}`,
    body: compose([
      `Hello ${args.recipientFirstName},`,
      "",
      args.cancelled
        ? `${args.organizerName} has cancelled the following meeting.`
        : `${args.organizerName} has changed the details of the following meeting.`,
      "",
      `  Meeting:  ${args.title}`,
      `  When:     ${args.when}`,
      args.location ? `  Where:    ${args.location}` : undefined,
      "",
      args.cancelled
        ? "Nothing is required from you."
        : `Updated details: ${args.link}`,
    ]),
  };
}

export function welcomeEmail(args: {
  firstName: string;
  businessEmail: string;
  employeeCode: string;
  jobTitle: string;
  roleLabel: string;
  registeredBy: string;
  link: string;
}): EmailContent {
  return {
    subject: `Your 1000 Hills IMS account — ${args.businessEmail}`,
    body: compose([
      `Hello ${args.firstName},`,
      "",
      `${args.registeredBy} has registered you on the 1000 Hills IMS.`,
      "",
      `  Business email: ${args.businessEmail}`,
      `  Employee code:  ${args.employeeCode}`,
      `  Job title:      ${args.jobTitle}`,
      `  Access level:   ${args.roleLabel}`,
      "",
      "Sign in with your business email at:",
      `  ${args.link}`,
      "",
      "If you have not been given a password yet, use “Forgot password” on the sign-in page and the administrators will be notified.",
    ]),
  };
}

/** The Dime Mail copy of an in-app mail message. */
export function mailRelayEmail(args: {
  subject: string;
  body: string;
  senderName: string;
  senderEmail: string;
  link: string;
}): EmailContent {
  return {
    subject: args.subject,
    body: compose([
      args.body,
      "",
      "---",
      `Sent by ${args.senderName} <${args.senderEmail}> through 1000 Hills IMS.`,
      `Reply in the app: ${args.link}`,
    ]),
  };
}

/**
 * Chat relay.
 *
 * Chat is real-time in the app, so mailing every message would be noise. This
 * only goes out when the recipient has not been reading the channel, which is
 * the case where the message would otherwise sit unseen.
 */
export function chatRelayEmail(args: {
  recipientFirstName: string;
  senderName: string;
  channelLabel: string;
  message: string;
  link: string;
}): EmailContent {
  return {
    subject: `New message from ${args.senderName}`,
    body: compose([
      `Hello ${args.recipientFirstName},`,
      "",
      `${args.senderName} sent you a message in ${args.channelLabel} while you were away:`,
      "",
      args.message
        .split("\n")
        .map((line) => `  ${line}`)
        .join("\n"),
      "",
      `Reply in the app: ${args.link}`,
    ]),
  };
}
