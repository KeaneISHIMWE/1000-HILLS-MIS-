/**
 * Shared domain vocabulary — statuses, priorities and their presentation.
 *
 * Like `permissions.ts`, this stays dependency-free so both Convex functions and
 * React components import the same definitions. Status colours map onto the
 * design-token names, keeping the colour system honest: process states use the
 * cyan/violet axis so they never collide with brand orange.
 */

export type Tone = "idle" | "active" | "wait" | "good" | "bad" | "brand";

// --- Tasks ------------------------------------------------------------------

export const TASK_STATUSES = ["todo", "in_progress", "review", "completed"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_STATUS_META: Record<
  TaskStatus,
  { label: string; tone: Tone; description: string }
> = {
  todo: { label: "To Do", tone: "idle", description: "Not started yet" },
  in_progress: { label: "In Progress", tone: "active", description: "Being worked on" },
  review: { label: "Review", tone: "wait", description: "Awaiting review" },
  completed: { label: "Completed", tone: "good", description: "Done and accepted" },
};

export const TASK_PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

/** Priority is the one place besides brand chrome where orange is used. */
export const TASK_PRIORITY_META: Record<
  TaskPriority,
  { label: string; tone: Tone; weight: number }
> = {
  low: { label: "Low", tone: "idle", weight: 0 },
  medium: { label: "Medium", tone: "active", weight: 1 },
  high: { label: "High", tone: "brand", weight: 2 },
  urgent: { label: "Urgent", tone: "bad", weight: 3 },
};

// --- Reports ----------------------------------------------------------------

export const REPORT_STATUSES = [
  "draft",
  "submitted",
  "approved",
  "changes_requested",
] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const REPORT_STATUS_META: Record<ReportStatus, { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "idle" },
  submitted: { label: "Submitted", tone: "wait" },
  approved: { label: "Approved", tone: "good" },
  changes_requested: { label: "Changes Requested", tone: "bad" },
};

export const REPORT_PERIODS = ["daily", "weekly"] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number];

// --- Attendance -------------------------------------------------------------

export const ATTENDANCE_STATUSES = [
  "present",
  "late",
  "absent",
  "remote",
  "leave",
  "holiday",
] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const ATTENDANCE_STATUS_META: Record<
  AttendanceStatus,
  { label: string; tone: Tone }
> = {
  present: { label: "Present", tone: "good" },
  late: { label: "Late", tone: "brand" },
  absent: { label: "Absent", tone: "bad" },
  remote: { label: "Remote", tone: "active" },
  leave: { label: "On Leave", tone: "wait" },
  holiday: { label: "Holiday", tone: "idle" },
};

/** Grace period before a check-in counts as late. */
export const WORKDAY_START_MINUTES = 8 * 60;
export const LATE_GRACE_MINUTES = 15;
export const STANDARD_WORKDAY_MINUTES = 8 * 60;

// --- Leave & remote work ----------------------------------------------------

export const REQUEST_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "changes_requested",
  "cancelled",
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const REQUEST_STATUS_META: Record<RequestStatus, { label: string; tone: Tone }> = {
  pending: { label: "Pending", tone: "wait" },
  approved: { label: "Approved", tone: "good" },
  rejected: { label: "Rejected", tone: "bad" },
  changes_requested: { label: "Changes Requested", tone: "brand" },
  cancelled: { label: "Cancelled", tone: "idle" },
};

export const LEAVE_TYPES = [
  "annual",
  "sick",
  "maternity",
  "paternity",
  "compassionate",
  "unpaid",
  "study",
] as const;
export type LeaveType = (typeof LEAVE_TYPES)[number];

export const LEAVE_TYPE_META: Record<LeaveType, { label: string; entitlement: number }> = {
  annual: { label: "Annual Leave", entitlement: 18 },
  sick: { label: "Sick Leave", entitlement: 15 },
  maternity: { label: "Maternity Leave", entitlement: 84 },
  paternity: { label: "Paternity Leave", entitlement: 4 },
  compassionate: { label: "Compassionate Leave", entitlement: 6 },
  unpaid: { label: "Unpaid Leave", entitlement: 0 },
  study: { label: "Study Leave", entitlement: 10 },
};

export const WORK_LOCATIONS = ["home", "client_site", "field", "other_office"] as const;
export type WorkLocation = (typeof WORK_LOCATIONS)[number];

export const WORK_LOCATION_LABELS: Record<WorkLocation, string> = {
  home: "Home",
  client_site: "Client Site",
  field: "Field",
  other_office: "Other Office",
};

// --- Payroll ----------------------------------------------------------------

export const PAYROLL_PERIOD_STATUSES = [
  "draft",
  "processing",
  "approved",
  "paid",
] as const;
export type PayrollPeriodStatus = (typeof PAYROLL_PERIOD_STATUSES)[number];

export const PAYROLL_PERIOD_STATUS_META: Record<
  PayrollPeriodStatus,
  { label: string; tone: Tone }
> = {
  draft: { label: "Draft", tone: "idle" },
  processing: { label: "Processing", tone: "active" },
  approved: { label: "Approved", tone: "wait" },
  paid: { label: "Paid", tone: "good" },
};

export const DEDUCTION_TYPES = ["tax", "pension", "insurance", "loan", "other"] as const;
export type DeductionType = (typeof DEDUCTION_TYPES)[number];

// --- Customers --------------------------------------------------------------

export const CUSTOMER_TYPES = ["lead", "customer"] as const;
export type CustomerType = (typeof CUSTOMER_TYPES)[number];

export const DEAL_STAGES = [
  "qualification",
  "proposal",
  "negotiation",
  "won",
  "lost",
] as const;
export type DealStage = (typeof DEAL_STAGES)[number];

export const DEAL_STAGE_META: Record<
  DealStage,
  { label: string; tone: Tone; probability: number }
> = {
  qualification: { label: "Qualification", tone: "idle", probability: 20 },
  proposal: { label: "Proposal", tone: "active", probability: 45 },
  negotiation: { label: "Negotiation", tone: "wait", probability: 70 },
  won: { label: "Won", tone: "good", probability: 100 },
  lost: { label: "Lost", tone: "bad", probability: 0 },
};

export const CUSTOMER_NOTE_KINDS = ["note", "call", "meeting", "site_visit"] as const;
export type CustomerNoteKind = (typeof CUSTOMER_NOTE_KINDS)[number];

// --- Announcements ----------------------------------------------------------

export const ANNOUNCEMENT_CATEGORIES = [
  "general",
  "policy",
  "event",
  "urgent",
] as const;
export type AnnouncementCategory = (typeof ANNOUNCEMENT_CATEGORIES)[number];

export const ANNOUNCEMENT_CATEGORY_META: Record<
  AnnouncementCategory,
  { label: string; tone: Tone }
> = {
  general: { label: "General", tone: "idle" },
  policy: { label: "Policy Update", tone: "wait" },
  event: { label: "Event", tone: "active" },
  urgent: { label: "Urgent", tone: "bad" },
};

// --- Meetings ---------------------------------------------------------------

export const MEETING_STATUSES = ["scheduled", "completed", "cancelled"] as const;
export type MeetingStatus = (typeof MEETING_STATUSES)[number];

export const MEETING_STATUS_META: Record<MeetingStatus, { label: string; tone: Tone }> = {
  scheduled: { label: "Scheduled", tone: "active" },
  completed: { label: "Completed", tone: "good" },
  cancelled: { label: "Cancelled", tone: "idle" },
};

export const ACTION_ITEM_STATUSES = ["open", "in_progress", "done"] as const;
export type ActionItemStatus = (typeof ACTION_ITEM_STATUSES)[number];

// --- Goals ------------------------------------------------------------------

export const GOAL_LEVELS = ["company", "department", "team", "individual"] as const;
export type GoalLevel = (typeof GOAL_LEVELS)[number];

export const GOAL_LEVEL_LABELS: Record<GoalLevel, string> = {
  company: "Company",
  department: "Department",
  team: "Team",
  individual: "Individual",
};

export const GOAL_STATUSES = [
  "on_track",
  "at_risk",
  "off_track",
  "completed",
] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];

export const GOAL_STATUS_META: Record<GoalStatus, { label: string; tone: Tone }> = {
  on_track: { label: "On Track", tone: "good" },
  at_risk: { label: "At Risk", tone: "brand" },
  off_track: { label: "Off Track", tone: "bad" },
  completed: { label: "Completed", tone: "active" },
};

export const METRIC_TYPES = ["number", "percent", "currency", "boolean"] as const;
export type MetricType = (typeof METRIC_TYPES)[number];

// --- Support tickets --------------------------------------------------------

export const TICKET_STATUSES = [
  "open",
  "in_progress",
  "waiting",
  "resolved",
  "closed",
] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_STATUS_META: Record<TicketStatus, { label: string; tone: Tone }> = {
  open: { label: "Open", tone: "idle" },
  in_progress: { label: "In Progress", tone: "active" },
  waiting: { label: "Waiting", tone: "wait" },
  resolved: { label: "Resolved", tone: "good" },
  closed: { label: "Closed", tone: "idle" },
};

export const TICKET_CATEGORIES = [
  "technical",
  "hr",
  "administrative",
  "operational",
  "finance",
  "facilities",
] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number];

export const TICKET_CATEGORY_LABELS: Record<TicketCategory, string> = {
  technical: "Technical Issue",
  hr: "HR Enquiry",
  administrative: "Administrative Request",
  operational: "Operational Problem",
  finance: "Finance Query",
  facilities: "Facilities",
};

/** Hours until an SLA breach, by priority. Drives the hourly cron flag. */
export const TICKET_SLA_HOURS: Record<TaskPriority, number> = {
  urgent: 4,
  high: 8,
  medium: 24,
  low: 72,
};

// --- Notifications ----------------------------------------------------------

export const NOTIFICATION_TYPES = [
  "task_assigned",
  "task_due",
  "task_comment",
  "report_submitted",
  "report_reviewed",
  "leave_requested",
  "leave_reviewed",
  "remote_requested",
  "remote_reviewed",
  "announcement_published",
  "meeting_reminder",
  "meeting_action_item",
  "goal_updated",
  "ticket_created",
  "ticket_replied",
  "ticket_resolved",
  "payroll_published",
  "mail_received",
  "chat_message",
  /**
   * Company activity: something happened in the system that every onboarded
   * worker is told about. Kept as its own type so the tray can separate "this
   * needs you" from "this is what the company did today".
   */
  "system_activity",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

// --- Employment -------------------------------------------------------------

export const EMPLOYEE_STATUSES = ["active", "suspended", "offboarded"] as const;
export type EmployeeStatus = (typeof EMPLOYEE_STATUSES)[number];

export const EMPLOYMENT_TYPES = [
  "full_time",
  "part_time",
  "contract",
  "intern",
] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const EMPLOYMENT_TYPE_LABELS: Record<EmploymentType, string> = {
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract",
  intern: "Intern",
};

export const CURRENCY = "RWF";
