"use client";

import * as React from "react";
import Link from "next/link";
import { useConvexAuth, useQuery } from "convex/react";
import {
  CheckSquare,
  Clock,
  CircleCheck,
  FileText,
  CalendarClock,
  CalendarDays,
  Target,
  LifeBuoy,
  Megaphone,
  Users,
  ArrowRight,
  Inbox,
} from "lucide-react";
import { api } from "@convex/_generated/api";
import { cn } from "@/lib/cn";
import { greeting, formatDate, dueState, pluralize } from "@/lib/format";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { StatCard } from "@/components/patterns/StatCard";
import { Button } from "@/components/ui/Button";
import { EmptyState, SkeletonCards, Skeleton } from "@/components/ui/Feedback";
import { AreaTrend } from "@/components/charts/ChartKit";
import { PriorityBadge, DueBadge } from "@/components/patterns/StatusBadge";
import { PermissionGate } from "@/components/patterns/PermissionGate";
import { CheckInWidget } from "./CheckInWidget";
import { ActivityTimeline } from "./ActivityTimeline";
import { CompanyPulse } from "./CompanyPulse";

const QUICK_ACTIONS = [
  { label: "Create task", href: "/tasks?new=1", icon: CheckSquare },
  { label: "Submit report", href: "/reports/new", icon: FileText },
  { label: "Request leave", href: "/leave?new=leave", icon: CalendarDays },
  { label: "Remote work", href: "/leave?new=remote", icon: CalendarClock },
  { label: "New enquiry", href: "/support?new=1", icon: LifeBuoy },
];

export function DashboardView() {
  const { isAuthenticated } = useConvexAuth();
  const data = useQuery(api.dashboard.overview, isAuthenticated ? {} : "skip");

  if (data === undefined) {
    return <DashboardSkeleton />;
  }

  const { tasks, reports, goals, leave, support, announcements } = data;

  const productivitySeries = [
    { key: "completed", label: "Tasks completed" },
    { key: "created", label: "Tasks created" },
    { key: "reports", label: "Reports submitted" },
  ];

  const summary = buildSummary(data);

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div className="relative">
        <div
          className="ambient-glow -left-32 -top-40 size-[30rem] rounded-full"
          aria-hidden
        />
        <div className="surface-grid absolute inset-x-0 -top-6 h-40 opacity-60" aria-hidden />
        <div className="relative flex flex-col gap-4 pb-2 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h1 className="text-display text-fg">
              {greeting()}, {data.employee.firstName}
            </h1>
            <p className="mt-1.5 max-w-2xl text-body text-fg-muted">{summary}</p>
          </div>
          <CheckInWidget
            checkedIn={data.attendance.checkedIn}
            checkedOut={data.attendance.checkedOut}
            record={data.attendance.today}
          />
        </div>
      </div>

      {/* Stat tiles */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Active tasks"
          value={tasks.pending}
          sublabel={`${tasks.inProgress} in progress · ${tasks.todo} to do`}
          icon={<CheckSquare />}
          tone="brand"
          href="/tasks"
        />
        <StatCard
          label="Overdue"
          value={tasks.overdue}
          sublabel={
            tasks.overdue === 0
              ? "Nothing past its due date"
              : `${tasks.dueToday} also due today`
          }
          icon={<Clock />}
          tone={tasks.overdue > 0 ? "bad" : "good"}
          href="/tasks?filter=overdue"
        />
        <StatCard
          label="Completed this week"
          value={tasks.completedThisWeek}
          sublabel={`${tasks.completed} completed in total`}
          icon={<CircleCheck />}
          tone="good"
          href="/tasks?status=completed"
        />
        <StatCard
          label="Reports"
          value={reports.submitted + reports.approved}
          sublabel={
            reports.submittedToday
              ? "Today's report submitted"
              : "No report submitted today"
          }
          icon={<FileText />}
          tone={reports.submittedToday ? "good" : "wait"}
          href="/reports"
        />
        <StatCard
          label="Attendance"
          value={
            data.attendance.today
              ? data.attendance.today.status === "late"
                ? "Late"
                : data.attendance.today.status === "remote"
                  ? "Remote"
                  : data.attendance.checkedIn
                    ? "Present"
                    : "Not in"
              : "Not in"
          }
          sublabel={
            data.attendance.today?.checkInAt
              ? `Checked in at ${new Date(data.attendance.today.checkInAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`
              : "You have not checked in yet"
          }
          icon={<CalendarClock />}
          tone={data.attendance.checkedIn ? "good" : "idle"}
          href="/attendance"
        />
        <StatCard
          label="Leave requests"
          value={leave.pending + leave.remotePending}
          sublabel={
            leave.approvedUpcoming > 0
              ? `${leave.approvedUpcoming} approved upcoming`
              : "No pending decisions"
          }
          icon={<CalendarDays />}
          tone={leave.pending > 0 ? "wait" : "idle"}
          href="/leave"
        />
        <StatCard
          label="Goal progress"
          value={`${goals.averageProgress}%`}
          sublabel={`${goals.active} active · ${goals.atRisk} needing attention`}
          icon={<Target />}
          tone={goals.atRisk > 0 ? "brand" : "good"}
          href="/goals"
        />
        <StatCard
          label="Open enquiries"
          value={support.open}
          sublabel={
            support.assignedToMe > 0
              ? `${support.assignedToMe} assigned to you`
              : "Nothing assigned to you"
          }
          icon={<LifeBuoy />}
          tone={support.open > 0 ? "active" : "idle"}
          href="/support"
        />
      </div>

      {/* Approvals waiting on this person */}
      {(leave.pendingApprovals > 0 || reports.toReview > 0) && (
        <Card className="border-brand-500/25 bg-brand-500/[0.04]">
          <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span
                className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-500/12 text-brand-400"
                aria-hidden
              >
                <Inbox className="size-4" />
              </span>
              <div>
                <p className="text-body text-fg">Waiting for your review</p>
                <p className="mt-0.5 text-meta text-fg-muted">
                  {[
                    leave.pendingApprovals > 0 &&
                      `${leave.pendingApprovals} ${pluralize(leave.pendingApprovals, "request")}`,
                    reports.toReview > 0 &&
                      `${reports.toReview} ${pluralize(reports.toReview, "report")}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              {reports.toReview > 0 && (
                <Button variant="secondary" size="sm" asChild>
                  <Link href="/reports?status=submitted">Review reports</Link>
                </Button>
              )}
              {leave.pendingApprovals > 0 && (
                <Button variant="primary" size="sm" asChild>
                  <Link href="/leave?tab=approvals">Review requests</Link>
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        {/* Productivity */}
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Productivity overview</CardTitle>
              <p className="mt-0.5 text-meta text-fg-subtle">
                Your last 14 days
              </p>
            </div>
          </CardHeader>
          <CardContent>
            <AreaTrend
              data={data.productivity}
              series={productivitySeries}
              xKey="date"
              height={248}
              formatX={(value) =>
                new Date(String(value)).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                })
              }
              caption="Tasks completed, tasks created and reports submitted per day over the last 14 days"
            />
          </CardContent>
        </Card>

        {/* Quick actions + upcoming */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Quick actions</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-2">
              {QUICK_ACTIONS.map((action) => (
                <Link
                  key={action.href}
                  href={action.href}
                  className={cn(
                    "group flex items-center gap-2.5 rounded-[var(--radius-sm)]",
                    "border border-line-subtle bg-inset px-3 py-2.5",
                    "transition-colors duration-[var(--dur-fast)]",
                    "hover:border-line-brand hover:bg-brand-500/[0.06]",
                  )}
                >
                  <action.icon className="size-4 shrink-0 text-fg-subtle transition-colors group-hover:text-brand-500" />
                  <span className="truncate text-meta text-fg-muted transition-colors group-hover:text-fg">
                    {action.label}
                  </span>
                </Link>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Due next</CardTitle>
              <Link
                href="/tasks"
                className="text-meta text-fg-subtle transition-colors hover:text-brand-500"
              >
                All tasks
              </Link>
            </CardHeader>
            <CardContent className="pt-0">
              {data.upcomingTasks.length === 0 ? (
                <EmptyState
                  size="sm"
                  icon={<CheckSquare />}
                  title="Nothing scheduled"
                  description="Tasks with a due date will appear here."
                />
              ) : (
                <ul className="space-y-2">
                  {data.upcomingTasks.map((task) => (
                    <li key={task._id}>
                      <Link
                        href={`/tasks/${task._id}`}
                        className={cn(
                          "flex items-start gap-3 rounded-[var(--radius-sm)] px-2 py-2",
                          "transition-colors hover:bg-white/[0.04]",
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-meta text-fg">{task.title}</p>
                          <div className="mt-1.5 flex items-center gap-1.5">
                            <PriorityBadge priority={task.priority} size="sm" />
                            <DueBadge state={dueState(task.dueDate)} size="sm" />
                          </div>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Today&rsquo;s activity</CardTitle>
          </CardHeader>
          <CardContent>
            <ActivityTimeline entries={data.timeline} />
          </CardContent>
        </Card>

        <div className="space-y-4">
          {announcements.unread > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Unread announcements</CardTitle>
                <span className="rounded-full bg-brand-500 px-1.5 text-eyebrow font-medium text-fg-inverse">
                  {announcements.unread}
                </span>
              </CardHeader>
              <CardContent className="space-y-2 pt-0">
                {announcements.latest.map((announcement) => (
                  <Link
                    key={announcement._id}
                    href="/announcements"
                    className={cn(
                      "flex items-start gap-2.5 rounded-[var(--radius-sm)] px-2 py-2",
                      "transition-colors hover:bg-white/[0.04]",
                    )}
                  >
                    <Megaphone className="mt-0.5 size-3.5 shrink-0 text-brand-500" />
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-meta text-fg">
                        {announcement.title}
                      </p>
                      <p className="mt-0.5 text-eyebrow text-fg-subtle">
                        {formatDate(announcement.publishedAt)}
                      </p>
                    </div>
                  </Link>
                ))}
                <Button variant="ghost" size="sm" fullWidth asChild>
                  <Link href="/announcements">
                    View all
                    <ArrowRight />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Upcoming meetings</CardTitle>
              <Link
                href="/meetings"
                className="text-meta text-fg-subtle transition-colors hover:text-brand-500"
              >
                All
              </Link>
            </CardHeader>
            <CardContent className="pt-0">
              {data.upcomingMeetings.length === 0 ? (
                <EmptyState
                  size="sm"
                  icon={<Users />}
                  title="No meetings scheduled"
                />
              ) : (
                <ul className="space-y-2">
                  {data.upcomingMeetings.map((meeting) => (
                    <li key={meeting._id}>
                      <Link
                        href={`/meetings/${meeting._id}`}
                        className={cn(
                          "block rounded-[var(--radius-sm)] px-2 py-2",
                          "transition-colors hover:bg-white/[0.04]",
                        )}
                      >
                        <p className="truncate text-meta text-fg">{meeting.title}</p>
                        <p className="mt-0.5 text-eyebrow text-fg-subtle">
                          {new Date(meeting.startAt).toLocaleString("en-GB", {
                            weekday: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                          {meeting.location ? ` · ${meeting.location}` : ""}
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <PermissionGate anyOf={["task.read.team", "task.read.all"]}>
        <CompanyPulse />
      </PermissionGate>
    </div>
  );
}

/**
 * One sentence naming what actually needs attention, so the number tiles below
 * have a point of view rather than just being counted at.
 */
function buildSummary(data: {
  tasks: { overdue: number; dueToday: number; pending: number };
  reports: { submittedToday: boolean; toReview: number };
  leave: { pendingApprovals: number };
  announcements: { unread: number };
}): string {
  const parts: string[] = [];

  if (data.tasks.overdue > 0) {
    parts.push(
      `${data.tasks.overdue} ${pluralize(data.tasks.overdue, "task")} overdue`,
    );
  }
  if (data.tasks.dueToday > 0) {
    parts.push(`${data.tasks.dueToday} due today`);
  }
  if (data.leave.pendingApprovals > 0) {
    parts.push(
      `${data.leave.pendingApprovals} ${pluralize(data.leave.pendingApprovals, "request")} to approve`,
    );
  }
  if (data.reports.toReview > 0) {
    parts.push(
      `${data.reports.toReview} ${pluralize(data.reports.toReview, "report")} to review`,
    );
  }
  if (data.announcements.unread > 0) {
    parts.push(
      `${data.announcements.unread} unread ${pluralize(data.announcements.unread, "announcement")}`,
    );
  }

  if (parts.length === 0) {
    return data.tasks.pending > 0
      ? `You are on top of things — ${data.tasks.pending} active ${pluralize(data.tasks.pending, "task")} and nothing overdue.`
      : "You are all caught up. Nothing needs your attention right now.";
  }

  const last = parts.pop();
  return `${parts.length > 0 ? `${parts.join(", ")} and ${last}` : last}.`;
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-4 w-96" />
      </div>
      <SkeletonCards count={4} />
      <div className="grid gap-4 xl:grid-cols-3">
        <Skeleton className="h-80 xl:col-span-2" />
        <Skeleton className="h-80" />
      </div>
    </div>
  );
}
