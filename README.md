# 1000 HILLS IMS

The central digital workplace for **1000 Hills Technology Ltd** — tasks, reports,
attendance, payroll, customers, announcements, meetings, leave, goals and internal
support in one secure, role-aware system.

Built with **Next.js 16 · React 19 · TypeScript · Tailwind CSS v4 · Convex**.

---

## Getting started

The app needs a Convex deployment for its database, functions and auth.

```bash
npm install

# 1. Provision Convex and push the schema + functions.
#    Opens a browser to log in the first time, and writes .env.local for you.
npx convex dev

# 2. In a second terminal, load the demo dataset.
npx convex run seed:run

# 3. Run the app.
npm run dev
```

Then open <http://localhost:3000>.

`npx convex dev` must stay running while you develop — it pushes function changes
and keeps `convex/_generated` in sync.

### Demo accounts

The seed creates one sign-in account per role:

| Role | Email | What it demonstrates |
|---|---|---|
| Operations Officer | `admin@1000hillsenergy.com` | Everything — the only portal with Customers, plus Payroll, Admin, audit log and role management |
| Human Resources | `hr@1000hillsenergy.com` | Employee records, company attendance, announcements |
| Finance Officer | `accounting@1000hillsenergy.com` | Payroll runs, salary profiles, approvals — and no Customers |
| Manager | `manager@1000hillsenergy.com` | Team tasks, report review, leave approvals |
| Employee | `employee@1000hillsenergy.com` | The ordinary staff view — no Customers, no Payroll |

Password for every seeded account: **`Demo1000Hills!`**

> These are demo credentials in source control. Rotate them before this system
> handles real data.

---

## Architecture

```
convex/                    Backend: schema, functions, auth, cron jobs, seed
  lib/permissions.ts       ⚠ dependency-free — imported by BOTH server and client
  lib/guards.ts            requireCapability / scope resolution — the security boundary
  lib/domain.ts            shared status vocabulary and their display tones
  lib/email.ts             ⚠ dependency-free — addresses and message bodies, shared
  lib/mailer.ts            queueEmail — records the message, schedules the send
  email.ts                 Dime Mail delivery, retries and the outbox
  mail.ts                  in-app mail + the Dime Mail inbound webhook
  chat.ts                  real-time chat, relayed by email when a member is away
  lib/audit.ts lib/notify.ts
  schema.ts                33 tables and their indexes, plus Convex Auth's own
  crons.ts                 absence marking, reminders, SLA flags, goal re-scoring
  seed.ts                  deterministic demo dataset

src/
  app/(auth)/              login, forgot password
  app/(app)/               the 24 application routes, behind the app shell
  components/ui/           design-system primitives on Radix
  components/patterns/     StatusBadge, StatCard, DataTable, PermissionGate…
  components/charts/       themed Recharts wrappers
  components/shell/        sidebar, top bar, command palette, notification tray
  features/<module>/       per-module screens and dialogs
  lib/                     tokens-to-classes helpers, formatting, navigation config
```

### Access control

Permissions are **capability-based**, not role-string-based, so a permission can be
regranted from the admin UI without touching function code.

`convex/lib/permissions.ts` is the single source of truth. It imports nothing, which
lets the React client import the exact same table through the `@convex/*` alias for
nav filtering and disabled states — one file, no drift.

**The client copy decides what to render. It is not the security boundary.** Every
query and mutation independently re-derives the caller from the auth session and
calls `requireCapability` before touching data. Row-level scope (`.own` / `.team` /
`.all`) is resolved server-side from the caller's own record and manager chain, never
from a filter supplied by the client.

Extra hardening where it matters:

- **No open sign-up.** The `createOrUpdateUser` callback in `convex/auth.ts` refuses
  to mint a credential for an email with no employee record, so the password form
  cannot become a way in. HR provisions the record first.
- **Payroll is audited on read**, not just on write — "who looked at salaries" is the
  question that actually gets asked. Amounts are masked until explicitly revealed.
- **Four-eyes on payroll**: whoever created a run cannot approve it.
- **Last-administrator protection**: the system refuses to remove or suspend the final
  active admin.
- **Internal ticket notes** are filtered server-side, never hidden with CSS.
- **Customers is Operations-only, Payroll is Finance and Operations.** Neither page
  appears in any other portal, and not as a personal-payslip view either: the
  capabilities are absent from every other role rather than the nav entry being
  hidden, so the server refuses the query as well.
- **Employees are registered on their business email.** `admin.createEmployee`
  completes a bare local part to the company domain and refuses an address on any
  other, because that address is both the sign-in identity and the channel the
  system reaches the person on.

Roles are labelled for how this company is organised: `admin` is the **Operations
Officer** (full system access), `accounting` is the **Finance Officer**. The
underlying capability model is unchanged — see `ROLE_LABELS` and `ROLE_CAPABILITIES`
in `convex/lib/permissions.ts`.

### Mail, Chat and Dime Mail

Mail and Chat are part of the system, and both leave through **Dime Mail**, the
company mail service.

- **Mail** (`/mail`) is threaded, and every message is delivered twice — as an in-app
  thread and to the recipient's business address. A colleague is addressed from the
  directory so their address cannot be mistyped; anyone outside is addressed by email.
  Replies from outside come back onto the same thread through the inbound webhook.
- **Chat** (`/chat`) is real-time, direct or in a group. A message is relayed to Dime
  Mail only when the recipient has not read the channel for ten minutes — the case
  where it would otherwise sit unseen. Someone with the window open gets nothing in
  their inbox.
- **Meeting invitations** go to every selected participant's business email, with the
  agenda in the body, on top of the in-app notification and the reminder before it
  starts.
- **Welcome messages** go to a newly registered employee's business address.

Delivery is queued from the mutation that caused it and sent by a scheduled action, so
a provider outage never rolls back the meeting it was announcing. Every message and
its outcome is recorded and visible at **Administration → Outbox**, where a failed or
unsent message can be retried.

Configure it on the Convex deployment (`npx convex env set …`):

| Variable | Purpose |
|---|---|
| `DIME_MAIL_API_URL` | Dime Mail send endpoint |
| `DIME_MAIL_API_KEY` | Bearer token for that endpoint |
| `DIME_MAIL_FROM` | Envelope sender, default `ims@1000hillsenergy.com` |
| `DIME_MAIL_FROM_NAME` | Display name, default `1000 Hills IMS` |
| `DIME_MAIL_INBOUND_SECRET` | Shared secret for the inbound webhook |
| `BUSINESS_EMAIL_DOMAIN` | Company mail domain, default `1000hillsenergy.com` |
| `SITE_URL` | Base URL for the links inside emails |

Point Dime Mail's inbound delivery at:

```
POST https://<your-deployment>.convex.site/dime-mail/inbound
x-dime-signature: <DIME_MAIL_INBOUND_SECRET>
{ "from": "…", "to": ["…"], "subject": "…", "text": "…", "threadId": "…" }
```

Without credentials nothing is silently dropped on the floor: each message is recorded
as `not sent` with the reason, and resending it after the credentials are set delivers
it.

### Company-wide activity

Everything done in the system is announced to every worker onboarded on it — work
created and completed, reports submitted and reviewed, leave approved, meetings
scheduled, minutes published, enquiries raised and resolved, people onboarded, access
levels changed. These arrive as `system_activity` notifications, separated into
**Notifications → Company activity** so what is addressed to the reader personally
stays findable.

Two modules are announced narrowly, to the roles that hold them rather than to
everyone: **Customers** (`customer.read`) and **Payroll** (`payroll.read.all`), with no
figures in the body. A notification is readable by whoever receives it, so
broadcasting the contents of a restricted page company-wide would undo the restriction
on the page. Support enquiries are announced by reference and category only — the
subject stays between the requester and the handler.

### Real-time

Convex queries are reactive, so there is no polling, socket or cache layer of our own.
Notifications are written inside the mutation that caused them, which means a status
change and the notification about it commit in the same transaction.

---

## Design system

Direction: *a futuristic enterprise operating system* — near-black surfaces, the
1000 Hills orange as a strategic accent, restraint doing the work that neon usually
does badly.

Tokens live in `src/app/globals.css`.

**Two decisions worth knowing before changing colours:**

1. **Primary buttons use near-black text on orange, not white.** White on `#f69110`
   is ~2.4:1 and fails WCAG AA. Near-black is ~9:1.

2. **Chart colours are not the status colours.** The obvious palette — brand orange
   plus the status hues — fails colour-vision checks: emerald and rose sit at deutan
   ΔE 4.6, so a red/green-blind reader cannot tell "completed" from "overdue" in a
   chart. The six chart steps were solved against the `#0e1014` chart surface and
   pass all six checks of the dataviz validator (worst adjacent pair ΔE 11.2 deutan,
   22.7 normal vision, all ≥ 3:1 contrast). Re-validate before changing any of them.

Process states use a cyan/violet axis rather than amber so they never collide with
the brand accent. Orange means exactly two things app-wide: **brand** and **priority**.

**Synthwave restraint budget** — the rules that keep it corporate rather than
cyberpunk. One ambient glow per viewport; grid only on the dashboard hero and login
panel; `backdrop-blur` only on the top bar, command palette and modal scrim; neon only
on focus rings, the active nav item and live indicators. No gradient text, no animated
backgrounds, no glow on body text.

---

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Next dev server (Turbopack) |
| `npm run dev:convex` | Convex dev server — run alongside `dev` |
| `npm run build` | Production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run seed` | Load the demo dataset |
| `node scripts/codegen-local.mjs` | Regenerate `convex/_generated` without a deployment |

`scripts/codegen-local.mjs` exists because `npx convex codegen` refuses to run without
a provisioned deployment, which would otherwise leave the whole frontend
untypecheckable before anyone logs in. It writes the same deterministic templates that
`npx convex dev` produces.

---

## Production

| Piece | Where |
|---|---|
| App | Vercel project `1000hills-ims` (team `leocode09s-projects`), custom domain `ims.1000hillsenergy.com` |
| Backend | Convex production deployment `accurate-dotterel-218` |
| DNS | Cloudflare zone `1000hillsenergy.com` — `ims` CNAME to `cname.vercel-dns.com` |

Deploying is two commands, backend first so the frontend never ships against a
schema that is not there yet:

```bash
npx convex deploy -y          # schema + functions to the production deployment
npx vercel deploy --prod      # the Next.js app
```

`NEXT_PUBLIC_CONVEX_URL` on Vercel Production points at the Convex **production**
deployment, and `SITE_URL` on that deployment is the custom domain — the links
inside the emails the system sends are built from it.

### First sign-in on a fresh deployment

There is no open sign-up, so a deployment with no employee records has no way in.
`convex/setup.ts` is that way in — internal functions, reachable only from an
operator's machine:

```bash
# Create (or adopt) the employee record and attach a password credential.
# Re-running with a new password rotates the credential instead of duplicating it,
# which is also how a lost password is reset for anyone.
npx convex run --prod setup:provisionAdmin   '{"email":"admin@1000hillsenergy.com","password":"…"}'

# Stop a credential reaching data without deleting the record.
npx convex run --prod setup:setStatusByEmail   '{"emails":["someone@1000hillsenergy.com"],"status":"suspended"}'
```

> The demo accounts in `seed.ts` share a password that is in source control. If a
> deployment was ever seeded, suspend them before it serves real data — production
> has them suspended already.

---

## Verifying it works

**Static**

```bash
npm run typecheck   # zero errors
npm run lint        # zero errors, zero warnings
npm run build       # clean production build, 28 routes
```

**Access control — the check that actually matters.** Hiding a button is not access
control, so verify the server refuses too. Sign in as the Employee account, then open
the Convex dashboard's function runner and call `payroll:periodRecords` directly. It
must throw `FORBIDDEN` rather than return data. Repeat with `admin:changeRole` and
`admin:auditLog`.

**Real-time.** Open two browsers signed in as a manager and one of their reports.
Assign a task in one — it appears in the other, with the notification badge
incrementing, without a refresh.

**Role differences.** Sign in as each of the five accounts and confirm the sidebar
changes: an Employee sees neither Customers nor Payroll and no Administration entry;
the Finance Officer sees Payroll but not Customers; only the Operations Officer sees
both; HR sees company-wide attendance and can publish announcements.

**Mail and Chat.** Open two browsers signed in as different people. Send mail from one
— it appears in the other's Inbox immediately, and in Administration → Outbox as the
Dime Mail relay. Send a chat message and watch it arrive without a refresh; leave the
other window unread for ten minutes and the next message is relayed by email too.

**Company activity.** Do anything as one account — create a task, submit a report,
schedule a meeting — and check **Notifications → Company activity** as another. Then
add a customer as the Operations Officer and confirm that announcement does *not*
reach an Employee.

**Meeting invitations.** Schedule a meeting with participants and check the Outbox:
one queued message per participant, addressed to their business email.

**Responsive.** Walk the routes at 1440 / 1024 / 768 / 390. Below `lg` the sidebar
becomes a drawer; below `md` the tables in Tasks, Reports, Customers, Payroll and
Support reflow into stacked cards, and the Kanban and pipeline boards become
horizontal scroll-snap columns.

**Accessibility.** Tab through the shell, a form and a Kanban card — the drag handle
is focusable and dnd-kit's keyboard sensor moves cards between columns without a
mouse. Turn on "reduce motion" at OS level and confirm transitions stop.

---

## Notes and limitations

- **Password reset is still in-app.** *Forgot password* files a request that reaches
  HR and administrators in their notification tray rather than emailing a reset link.
  The response is identical whether or not the address belongs to staff, so the form
  cannot be used to enumerate the company directory. Everything else the system sends
  goes out through Dime Mail.
- **Attendance check-in and check-out are not announced company-wide.** Every other
  action is. One row per person per check-in per colleague would be tens of thousands
  of notifications a day for nothing anybody reads; the day's arrivals are on the
  dashboard timeline and in Attendance instead.
- **Payroll tax** uses Rwanda PAYE bands and a 3% RSSB employee pension contribution,
  in `convex/payroll.ts`. Confirm the current rates before relying on the figures.
- **Notification preferences** in Settings are stored per-device in `localStorage`;
  approvals you are responsible for are always delivered regardless.
