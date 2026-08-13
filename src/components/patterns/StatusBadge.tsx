import * as React from "react";
import { ChevronsUp, ChevronUp, Minus, ChevronDown } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/cn";
import { toneText } from "@/lib/tone";
import {
  TASK_STATUS_META,
  TASK_PRIORITY_META,
  REPORT_STATUS_META,
  REQUEST_STATUS_META,
  ATTENDANCE_STATUS_META,
  TICKET_STATUS_META,
  GOAL_STATUS_META,
  DEAL_STAGE_META,
  PAYROLL_PERIOD_STATUS_META,
  ANNOUNCEMENT_CATEGORY_META,
  MEETING_STATUS_META,
  type TaskStatus,
  type TaskPriority,
  type ReportStatus,
  type RequestStatus,
  type AttendanceStatus,
  type TicketStatus,
  type GoalStatus,
  type DealStage,
  type PayrollPeriodStatus,
  type AnnouncementCategory,
  type MeetingStatus,
} from "@convex/lib/domain";

/**
 * Every status pill in the app resolves its label and colour from the shared
 * `*_META` tables rather than a local mapping, so a status renders identically
 * on the Kanban card, the table row, the dashboard timeline and the detail page.
 */

type BadgeSize = "sm" | "md";

export function TaskStatusBadge({ status, size = "sm" }: { status: TaskStatus; size?: BadgeSize }) {
  const meta = TASK_STATUS_META[status];
  return (
    <Badge tone={meta.tone} size={size} dot>
      {meta.label}
    </Badge>
  );
}

const priorityIcons = {
  urgent: ChevronsUp,
  high: ChevronUp,
  medium: Minus,
  low: ChevronDown,
} as const;

/**
 * Priority is the one place besides brand chrome where orange appears — an
 * intentional overlap, since "needs attention" is exactly what the brand accent
 * signals everywhere else in the interface.
 */
export function PriorityBadge({
  priority,
  size = "sm",
  variant = "badge",
}: {
  priority: TaskPriority;
  size?: BadgeSize;
  variant?: "badge" | "icon";
}) {
  const meta = TASK_PRIORITY_META[priority];
  const Icon = priorityIcons[priority];

  if (variant === "icon") {
    return (
      <span
        className={cn("inline-flex items-center gap-1", toneText[meta.tone])}
        title={`${meta.label} priority`}
      >
        <Icon className="size-3.5" strokeWidth={2.5} />
        <span className="text-meta">{meta.label}</span>
      </span>
    );
  }

  return (
    <Badge tone={meta.tone} size={size}>
      <Icon className="size-3" strokeWidth={2.5} aria-hidden />
      {meta.label}
    </Badge>
  );
}

export function ReportStatusBadge({ status, size = "sm" }: { status: ReportStatus; size?: BadgeSize }) {
  const meta = REPORT_STATUS_META[status];
  return (
    <Badge tone={meta.tone} size={size} dot>
      {meta.label}
    </Badge>
  );
}

export function RequestStatusBadge({ status, size = "sm" }: { status: RequestStatus; size?: BadgeSize }) {
  const meta = REQUEST_STATUS_META[status];
  return (
    <Badge tone={meta.tone} size={size} dot>
      {meta.label}
    </Badge>
  );
}

export function AttendanceStatusBadge({
  status,
  size = "sm",
}: {
  status: AttendanceStatus;
  size?: BadgeSize;
}) {
  const meta = ATTENDANCE_STATUS_META[status];
  return (
    <Badge tone={meta.tone} size={size} dot>
      {meta.label}
    </Badge>
  );
}

export function TicketStatusBadge({ status, size = "sm" }: { status: TicketStatus; size?: BadgeSize }) {
  const meta = TICKET_STATUS_META[status];
  return (
    <Badge tone={meta.tone} size={size} dot>
      {meta.label}
    </Badge>
  );
}

export function GoalStatusBadge({ status, size = "sm" }: { status: GoalStatus; size?: BadgeSize }) {
  const meta = GOAL_STATUS_META[status];
  return (
    <Badge tone={meta.tone} size={size} dot>
      {meta.label}
    </Badge>
  );
}

export function DealStageBadge({ stage, size = "sm" }: { stage: DealStage; size?: BadgeSize }) {
  const meta = DEAL_STAGE_META[stage];
  return (
    <Badge tone={meta.tone} size={size} dot>
      {meta.label}
    </Badge>
  );
}

export function PayrollStatusBadge({
  status,
  size = "sm",
}: {
  status: PayrollPeriodStatus;
  size?: BadgeSize;
}) {
  const meta = PAYROLL_PERIOD_STATUS_META[status];
  return (
    <Badge tone={meta.tone} size={size} dot>
      {meta.label}
    </Badge>
  );
}

export function AnnouncementCategoryBadge({
  category,
  size = "sm",
}: {
  category: AnnouncementCategory;
  size?: BadgeSize;
}) {
  const meta = ANNOUNCEMENT_CATEGORY_META[category];
  return (
    <Badge tone={meta.tone} size={size}>
      {meta.label}
    </Badge>
  );
}

export function MeetingStatusBadge({
  status,
  size = "sm",
}: {
  status: MeetingStatus;
  size?: BadgeSize;
}) {
  const meta = MEETING_STATUS_META[status];
  return (
    <Badge tone={meta.tone} size={size} dot>
      {meta.label}
    </Badge>
  );
}

/** Due-date chip driven by `dueState`, so urgency reads the same everywhere. */
export function DueBadge({
  state,
  size = "sm",
}: {
  state: { label: string; tone: "idle" | "good" | "bad" | "brand" | "wait" };
  size?: BadgeSize;
}) {
  return (
    <Badge tone={state.tone} size={size}>
      {state.label}
    </Badge>
  );
}
