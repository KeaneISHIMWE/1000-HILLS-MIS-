"use client";

import * as React from "react";
import { useQuery } from "convex/react";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
} from "date-fns";
import {
  ChevronLeft,
  ChevronRight,
  CalendarClock,
  Clock,
  UserCheck,
  Home,
} from "lucide-react";
import { api } from "@convex/_generated/api";
import { cn } from "@/lib/cn";
import { formatDuration, formatTime, formatDate } from "@/lib/format";
import { toneBg } from "@/lib/tone";
import { PageHeader } from "@/components/shell/Topbar";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/Tabs";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Avatar } from "@/components/ui/Avatar";
import { Skeleton, EmptyState } from "@/components/ui/Feedback";
import { Tooltip } from "@/components/ui/Menu";
import { StatCard } from "@/components/patterns/StatCard";
import { AttendanceStatusBadge } from "@/components/patterns/StatusBadge";
import { PermissionGate } from "@/components/patterns/PermissionGate";
import { BarSeries } from "@/components/charts/ChartKit";
import { CheckInWidget } from "@/features/dashboard/CheckInWidget";
import { ATTENDANCE_STATUS_META, type AttendanceStatus } from "@convex/lib/domain";
import type { Doc } from "@convex/_generated/dataModel";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function AttendanceView() {
  const [month, setMonth] = React.useState(() => new Date());

  const today = useQuery(api.attendance.today);

  const range = React.useMemo(
    () => ({
      from: format(startOfMonth(month), "yyyy-MM-dd"),
      to: format(endOfMonth(month), "yyyy-MM-dd"),
    }),
    [month],
  );

  const history = useQuery(api.attendance.history, range);
  const analytics = useQuery(api.attendance.analytics, {
    from: format(subDays(new Date(), 29), "yyyy-MM-dd"),
    to: format(new Date(), "yyyy-MM-dd"),
  });
  const roster = useQuery(api.attendance.todayRoster);

  const byDate = React.useMemo(
    () => new Map((history ?? []).map((record) => [record.date, record])),
    [history],
  );

  const days = React.useMemo(() => {
    const start = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [month]);

  const historyColumns = React.useMemo<Column<Doc<"attendance">>[]>(
    () => [
      {
        id: "date",
        header: "Date",
        primary: true,
        sortable: true,
        sortValue: (record) => record.date,
        cell: (record) => (
          <span className="font-medium text-fg">{formatDate(record.date)}</span>
        ),
      },
      {
        id: "status",
        header: "Status",
        sortable: true,
        sortValue: (record) => record.status,
        cell: (record) => <AttendanceStatusBadge status={record.status} />,
      },
      {
        id: "in",
        header: "Check in",
        align: "right",
        cell: (record) => (
          <span className="text-meta tabular text-fg-muted">
            {record.checkInAt ? formatTime(record.checkInAt) : "—"}
          </span>
        ),
      },
      {
        id: "out",
        header: "Check out",
        align: "right",
        cell: (record) => (
          <span className="text-meta tabular text-fg-muted">
            {record.checkOutAt ? formatTime(record.checkOutAt) : "—"}
          </span>
        ),
      },
      {
        id: "hours",
        header: "Worked",
        align: "right",
        sortable: true,
        sortValue: (record) => record.workedMinutes ?? 0,
        cell: (record) => (
          <span className="text-meta tabular text-fg">
            {formatDuration(record.workedMinutes)}
          </span>
        ),
      },
      {
        id: "location",
        header: "Location",
        hideBelow: "lg",
        cell: (record) => (
          <span className="text-meta text-fg-subtle">{record.location ?? "—"}</span>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Attendance"
        description="Your check-in history, working hours and company attendance."
        actions={
          today ? (
            <CheckInWidget
              checkedIn={today.checkedIn}
              checkedOut={today.checkedOut}
              record={
                today.record
                  ? {
                      status: today.record.status,
                      checkInAt: today.record.checkInAt ?? null,
                      checkOutAt: today.record.checkOutAt ?? null,
                      workedMinutes: today.record.workedMinutes ?? null,
                    }
                  : null
              }
            />
          ) : null
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Attendance rate"
          value={`${analytics?.attendanceRate ?? 0}%`}
          sublabel="Last 30 days"
          icon={<UserCheck />}
          tone={
            (analytics?.attendanceRate ?? 0) >= 90
              ? "good"
              : (analytics?.attendanceRate ?? 0) >= 75
                ? "brand"
                : "bad"
          }
        />
        <StatCard
          label="Punctuality"
          value={`${analytics?.punctualityRate ?? 0}%`}
          sublabel={`${analytics?.byStatus.late ?? 0} late arrivals`}
          icon={<Clock />}
          tone={(analytics?.punctualityRate ?? 0) >= 85 ? "good" : "brand"}
        />
        <StatCard
          label="Average day"
          value={`${analytics?.averageHours ?? 0}h`}
          sublabel="Hours worked per attended day"
          icon={<CalendarClock />}
          tone="idle"
        />
        <StatCard
          label="Remote days"
          value={analytics?.byStatus.remote ?? 0}
          sublabel="Last 30 days"
          icon={<Home />}
          tone="active"
        />
      </div>

      <Tabs defaultValue="calendar">
        <TabsList>
          <TabsTrigger value="calendar">Calendar</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
          <PermissionGate anyOf={["attendance.read.team", "attendance.read.all"]}>
            <TabsTrigger value="team">Team today</TabsTrigger>
            <TabsTrigger value="analytics">Analytics</TabsTrigger>
          </PermissionGate>
        </TabsList>

        <TabsContent value="calendar" className="pt-4">
          <Card>
            <header className="flex flex-wrap items-center gap-3 border-b border-line-subtle px-4 py-3">
              <h3 className="text-section text-fg">{format(month, "MMMM yyyy")}</h3>
              <div className="ml-auto flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setMonth((m) => subMonths(m, 1))}
                  aria-label="Previous month"
                >
                  <ChevronLeft />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setMonth(new Date())}>
                  This month
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setMonth((m) => addMonths(m, 1))}
                  aria-label="Next month"
                >
                  <ChevronRight />
                </Button>
              </div>
            </header>

            <CardContent className="pt-4">
              {history === undefined ? (
                <Skeleton className="h-72" />
              ) : (
                <>
                  <div className="grid grid-cols-7 gap-1.5">
                    {WEEKDAYS.map((day) => (
                      <div
                        key={day}
                        className="pb-1 text-center text-eyebrow uppercase text-fg-subtle"
                      >
                        {day}
                      </div>
                    ))}

                    {days.map((day) => {
                      const key = format(day, "yyyy-MM-dd");
                      const record = byDate.get(key);
                      const outside = !isSameMonth(day, month);
                      const meta = record
                        ? ATTENDANCE_STATUS_META[record.status as AttendanceStatus]
                        : null;

                      const cell = (
                        <div
                          className={cn(
                            "flex aspect-square flex-col items-center justify-center rounded-[var(--radius-sm)]",
                            "border text-meta transition-colors",
                            outside
                              ? "border-transparent text-fg-subtle/40"
                              : record
                                ? "border-line-subtle"
                                : "border-line-subtle/50 text-fg-subtle",
                            isToday(day) && "ring-1 ring-brand-500/50",
                          )}
                          style={
                            meta && !outside
                              ? {
                                  backgroundColor: `color-mix(in oklab, var(--color-${meta.tone === "brand" ? "brand-500" : meta.tone}) 14%, transparent)`,
                                }
                              : undefined
                          }
                        >
                          <span
                            className={cn(
                              "tabular",
                              isToday(day) && "font-semibold text-brand-400",
                            )}
                          >
                            {format(day, "d")}
                          </span>
                          {record && !outside && (
                            <span
                              className={cn(
                                "mt-1 size-1.5 rounded-full",
                                toneBg[meta!.tone],
                              )}
                              aria-hidden
                            />
                          )}
                        </div>
                      );

                      return (
                        <div key={key}>
                          {record && !outside ? (
                            <Tooltip
                              side="top"
                              content={
                                <span className="block">
                                  <span className="block text-fg">
                                    {meta?.label}
                                  </span>
                                  {record.checkInAt && (
                                    <span className="block text-fg-subtle">
                                      {formatTime(record.checkInAt)}
                                      {record.checkOutAt
                                        ? ` – ${formatTime(record.checkOutAt)}`
                                        : ""}
                                      {record.workedMinutes
                                        ? ` · ${formatDuration(record.workedMinutes)}`
                                        : ""}
                                    </span>
                                  )}
                                </span>
                              }
                            >
                              {cell}
                            </Tooltip>
                          ) : (
                            cell
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-line-subtle pt-3">
                    {(
                      Object.keys(ATTENDANCE_STATUS_META) as AttendanceStatus[]
                    ).map((status) => (
                      <span key={status} className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            "size-1.5 rounded-full",
                            toneBg[ATTENDANCE_STATUS_META[status].tone],
                          )}
                          aria-hidden
                        />
                        <span className="text-eyebrow text-fg-subtle">
                          {ATTENDANCE_STATUS_META[status].label}
                        </span>
                      </span>
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history" className="pt-4">
          <Card className="overflow-hidden">
            <DataTable
              data={history ?? []}
              columns={historyColumns}
              getRowId={(record) => record._id}
              loading={history === undefined}
              responsive="cards"
              caption="Attendance history"
              empty={
                <EmptyState
                  icon={<CalendarClock />}
                  title="No attendance records this month"
                  description="Records appear here once you check in."
                />
              }
            />
          </Card>
        </TabsContent>

        <TabsContent value="team" className="pt-4">
          <Card>
            <CardHeader>
              <CardTitle>Who is in today</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              {roster === undefined ? (
                <Skeleton className="h-48" />
              ) : roster === null || roster.length === 0 ? (
                <EmptyState
                  icon={<UserCheck />}
                  title="No records for today yet"
                  description="Attendance appears as people check in."
                  size="sm"
                />
              ) : (
                <ul className="divide-y divide-line-subtle">
                  {roster.map((record) => (
                    <li
                      key={record._id}
                      className="flex items-center gap-3 py-2.5"
                    >
                      <Avatar
                        name={record.employee!.name}
                        src={record.employee!.avatarUrl}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-meta text-fg">
                          {record.employee!.name}
                        </p>
                        <p className="truncate text-eyebrow text-fg-subtle">
                          {record.employee!.jobTitle}
                        </p>
                      </div>
                      <span className="text-meta tabular text-fg-subtle">
                        {record.checkInAt ? formatTime(record.checkInAt) : "—"}
                      </span>
                      <AttendanceStatusBadge status={record.status} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="analytics" className="pt-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Attendance over the last 30 days</CardTitle>
                <p className="mt-0.5 text-meta text-fg-subtle">
                  Daily headcount by attendance status
                </p>
              </div>
            </CardHeader>
            <CardContent>
              {analytics === undefined ? (
                <Skeleton className="h-64" />
              ) : (
                <BarSeries
                  data={analytics.trend}
                  series={[
                    { key: "present", label: "Present" },
                    { key: "remote", label: "Remote" },
                    { key: "late", label: "Late" },
                    { key: "absent", label: "Absent" },
                  ]}
                  xKey="date"
                  stacked
                  height={280}
                  formatX={(value) =>
                    new Date(String(value)).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                    })
                  }
                  caption="Daily attendance by status over the last 30 days"
                />
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
