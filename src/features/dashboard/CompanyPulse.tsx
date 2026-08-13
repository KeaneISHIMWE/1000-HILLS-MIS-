"use client";

import * as React from "react";
import { useQuery } from "convex/react";
import { Building2, UserCheck, Home, CalendarOff } from "lucide-react";
import { api } from "@convex/_generated/api";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { StatItem } from "@/components/patterns/StatCard";
import { BarSeries } from "@/components/charts/ChartKit";
import { ProgressBar } from "@/components/ui/Progress";
import { Skeleton } from "@/components/ui/Feedback";

/**
 * Company roll-up, shown only to roles that manage other people.
 *
 * The query returns null rather than throwing for an ordinary employee, so this
 * renders nothing at all for them instead of an error or an empty panel.
 */
export function CompanyPulse() {
  const data = useQuery(api.dashboard.companyOverview);

  if (data === undefined) return <Skeleton className="h-64" />;
  if (data === null) return null;

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Company pulse</CardTitle>
          <p className="mt-0.5 text-meta text-fg-subtle">
            Attendance and delivery across the business today
          </p>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <StatItem
            label="Head count"
            value={
              <span className="inline-flex items-center gap-1.5">
                <Building2 className="size-3.5 text-fg-subtle" />
                {data.headCount}
              </span>
            }
          />
          <StatItem
            label="Present today"
            value={
              <span className="inline-flex items-center gap-1.5">
                <UserCheck className="size-3.5 text-good" />
                {data.presentToday}
              </span>
            }
            tone="good"
          />
          <StatItem
            label="Remote"
            value={
              <span className="inline-flex items-center gap-1.5">
                <Home className="size-3.5 text-active" />
                {data.remoteToday}
              </span>
            }
            tone="active"
          />
          <StatItem
            label="On leave"
            value={
              <span className="inline-flex items-center gap-1.5">
                <CalendarOff className="size-3.5 text-wait" />
                {data.onLeaveToday}
              </span>
            }
            tone="wait"
          />
        </div>

        <ProgressBar
          value={data.attendanceRate}
          label="Attendance rate today"
          showValue
          tone={
            data.attendanceRate >= 90
              ? "good"
              : data.attendanceRate >= 75
                ? "brand"
                : "bad"
          }
        />

        <div>
          <p className="mb-3 text-label text-fg-muted">
            Task completion by department
          </p>
          <BarSeries
            data={data.byDepartment.map((department) => ({
              label: department.code,
              name: department.name,
              completed: department.completed,
              open: department.tasks - department.completed,
            }))}
            series={[
              { key: "completed", label: "Completed" },
              { key: "open", label: "Open" },
            ]}
            xKey="label"
            stacked
            horizontal
            height={Math.max(160, data.byDepartment.length * 34)}
            caption="Completed and open tasks by department"
          />
        </div>
      </CardContent>
    </Card>
  );
}
