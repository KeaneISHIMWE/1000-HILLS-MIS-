/**
 * Capability-based access control — the single source of truth for the whole app.
 *
 * This file must stay dependency-free (no `convex/server`, no `_generated`) so the
 * Next.js client can import the exact same map via the `@convex/*` path alias for
 * nav filtering and disabled states. One file, zero drift between UI and server.
 *
 * The UI uses this to decide what to *show*. It is never the security boundary —
 * every Convex query and mutation independently calls `requireCapability`.
 */

export const ROLES = [
  "employee",
  "manager",
  "hr",
  "accounting",
  "admin",
] as const;

export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  employee: "Employee",
  manager: "Manager",
  hr: "Human Resources",
  accounting: "Finance Officer",
  admin: "Operations Officer",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  employee:
    "Personal tasks, reports, attendance, leave, goals and support tickets.",
  manager:
    "Everything an employee can do, plus team tasks, report review, attendance oversight, leave approval and meetings.",
  hr: "Employee records, company-wide attendance and leave, announcements and org structure.",
  accounting:
    "The only role besides Operations that reaches payroll: periods, salary profiles and payslip generation.",
  admin:
    "Operations Officer — full system access, including customers, payroll, role management, audit log and settings.",
};

/**
 * Capabilities are scoped by reach where it matters: `.own` < `.team` < `.all`.
 * Row-level scoping is resolved server-side from the caller's employee record
 * and manager chain — never from a client-supplied filter.
 */
export const CAPABILITIES = [
  // Tasks
  "task.read.own",
  "task.read.team",
  "task.read.all",
  "task.write",
  "task.assign",
  // Reports
  "report.submit",
  "report.review.team",
  "report.review.all",
  "report.export",
  // Attendance
  "attendance.checkin",
  "attendance.read.team",
  "attendance.read.all",
  "attendance.edit",
  // Payroll
  "payroll.read.own",
  "payroll.read.all",
  "payroll.write",
  "payroll.approve",
  // Customers
  "customer.read",
  "customer.write",
  "customer.assign",
  // Announcements
  "announcement.read",
  "announcement.publish",
  // Meetings
  "meeting.read",
  "meeting.write",
  // Leave & remote work
  "leave.request",
  "leave.review.team",
  "leave.review.all",
  // Goals
  "goal.read",
  "goal.write.own",
  "goal.write.department",
  "goal.write.company",
  // Support
  "ticket.create",
  "ticket.assign",
  "ticket.resolve",
  // Administration
  "employee.read",
  "employee.write",
  "role.manage",
  "audit.read",
  "settings.manage",
] as const;

export type Capability = (typeof CAPABILITIES)[number];

/**
 * Granted to every authenticated employee regardless of role.
 *
 * Payroll and Customers are deliberately absent. Both modules are restricted to
 * the roles that own them — Customers to Operations only, Payroll to Finance and
 * Operations — so the two pages do not appear in any other portal at all, not
 * even as a personal-payslip view. Removing the capability rather than hiding
 * the nav entry is what makes that true on the server as well as in the UI.
 */
const BASE_CAPABILITIES: Capability[] = [
  "task.read.own",
  "task.write",
  "report.submit",
  "attendance.checkin",
  "announcement.read",
  "meeting.read",
  "leave.request",
  "goal.read",
  "goal.write.own",
  "ticket.create",
];

export const ROLE_CAPABILITIES: Record<Role, readonly Capability[]> = {
  employee: BASE_CAPABILITIES,

  manager: [
    ...BASE_CAPABILITIES,
    "task.read.team",
    "task.assign",
    "report.review.team",
    "report.export",
    "attendance.read.team",
    "meeting.write",
    "leave.review.team",
    "goal.write.department",
    "ticket.assign",
    "employee.read",
  ],

  hr: [
    ...BASE_CAPABILITIES,
    "task.read.all",
    "report.review.all",
    "report.export",
    "attendance.read.all",
    "attendance.edit",
    "announcement.publish",
    "meeting.write",
    "leave.review.all",
    "goal.write.department",
    "ticket.assign",
    "ticket.resolve",
    "employee.read",
    "employee.write",
  ],

  // Finance Officer. The only role other than Operations that holds payroll,
  // and it holds no customer capability — Payroll is the whole of its Business
  // section, per the access rules for the finance portal.
  accounting: [
    ...BASE_CAPABILITIES,
    "attendance.read.all",
    "payroll.read.own",
    "payroll.read.all",
    "payroll.write",
    "payroll.approve",
    "report.export",
    "employee.read",
  ],

  // Operations Officer. Holds every capability — including the Customers and
  // Payroll modules that no other portal reaches. Spreading CAPABILITIES keeps
  // that true as new capabilities are added rather than requiring this list to
  // be updated.
  admin: [...CAPABILITIES],
};

export function capabilitiesForRole(role: Role): readonly Capability[] {
  return ROLE_CAPABILITIES[role] ?? BASE_CAPABILITIES;
}

/**
 * @param extraCapabilities per-employee grants layered on top of the role,
 *   set from Admin → Roles & Permissions.
 */
export function hasCapability(
  role: Role | undefined | null,
  capability: Capability,
  extraCapabilities: readonly string[] = [],
): boolean {
  if (!role) return false;
  if (extraCapabilities.includes(capability)) return true;
  return capabilitiesForRole(role).includes(capability);
}

export function hasAnyCapability(
  role: Role | undefined | null,
  capabilities: readonly Capability[],
  extraCapabilities: readonly string[] = [],
): boolean {
  return capabilities.some((c) => hasCapability(role, c, extraCapabilities));
}

/** Broadest reach the role has over a resource, for scoping list queries. */
export type Scope = "own" | "team" | "all" | "none";

export function resolveScope(
  role: Role | undefined | null,
  own: Capability,
  team: Capability,
  all: Capability,
  extraCapabilities: readonly string[] = [],
): Scope {
  if (hasCapability(role, all, extraCapabilities)) return "all";
  if (hasCapability(role, team, extraCapabilities)) return "team";
  if (hasCapability(role, own, extraCapabilities)) return "own";
  return "none";
}

/** Capabilities whose use is always written to the audit log. */
export const AUDITED_CAPABILITIES: readonly Capability[] = [
  "payroll.read.all",
  "payroll.write",
  "payroll.approve",
  "role.manage",
  "employee.write",
  "settings.manage",
];
