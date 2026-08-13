"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useQuery } from "convex/react";
import { FileText, Plus, ClipboardCheck } from "lucide-react";
import { api } from "@convex/_generated/api";
import { PageHeader } from "@/components/shell/Topbar";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { SimpleSelect } from "@/components/ui/Select";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState, Skeleton } from "@/components/ui/Feedback";
import { StatCard } from "@/components/patterns/StatCard";
import { ReportStatusBadge } from "@/components/patterns/StatusBadge";
import { PermissionGate } from "@/components/patterns/PermissionGate";
import { AreaTrend } from "@/components/charts/ChartKit";
import { formatDate, formatAgo } from "@/lib/format";
import { REPORT_STATUSES, REPORT_STATUS_META, type ReportStatus } from "@convex/lib/domain";
import type { Doc, Id } from "@convex/_generated/dataModel";

type ReportRow = Doc<"reports"> & {
  employee: { _id: Id<"employees">; name: string; avatarUrl: string | null } | null;
  reviewer: { name: string } | null;
  departmentName: string | null;
  canReview: boolean;
};

export function ReportsView() {
  const router = useRouter();
  const params = useSearchParams();

  const status = (params.get("status") as ReportStatus | null) ?? undefined;
  const scope = params.get("scope") ?? "mine";
  const mineOnly = scope === "mine";

  const reports = useQuery(api.reports.list, { status, mineOnly });
  const analytics = useQuery(api.reports.analytics, { weeks: 8 });

  function setParam(key: string, value: string | undefined) {
    const next = new URLSearchParams(params.toString());
    if (!value) next.delete(key);
    else next.set(key, value);
    router.replace(`/reports?${next.toString()}`, { scroll: false });
  }

  const columns = React.useMemo<Column<ReportRow>[]>(
    () => [
      {
        id: "period",
        header: "Report",
        primary: true,
        sortable: true,
        sortValue: (report) => report.reportDate,
        cell: (report) => (
          <div className="min-w-0">
            <p className="truncate font-medium text-fg">
              {report.periodType === "daily" ? "Daily" : "Weekly"} —{" "}
              {formatDate(report.reportDate)}
            </p>
            <p className="mt-0.5 truncate text-eyebrow text-fg-subtle">
              {report.workPerformed.slice(0, 90)}
              {report.workPerformed.length > 90 ? "…" : ""}
            </p>
          </div>
        ),
      },
      {
        id: "employee",
        header: "Employee",
        hideBelow: "md",
        sortable: true,
        sortValue: (report) => report.employee?.name.toLowerCase() ?? "",
        cell: (report) =>
          report.employee ? (
            <div className="flex items-center gap-2">
              <Avatar
                name={report.employee.name}
                src={report.employee.avatarUrl}
                size="xs"
              />
              <span className="truncate text-meta text-fg-muted">
                {report.employee.name}
              </span>
            </div>
          ) : (
            "—"
          ),
      },
      {
        id: "department",
        header: "Department",
        hideBelow: "xl",
        cell: (report) => (
          <span className="text-meta text-fg-subtle">
            {report.departmentName ?? "—"}
          </span>
        ),
      },
      {
        id: "hours",
        header: "Hours",
        align: "right",
        hideBelow: "xl",
        sortable: true,
        sortValue: (report) => report.hoursWorked ?? 0,
        cell: (report) => (
          <span className="text-meta tabular text-fg-muted">
            {report.hoursWorked ?? "—"}
          </span>
        ),
      },
      {
        id: "status",
        header: "Status",
        sortable: true,
        sortValue: (report) => report.status,
        cell: (report) => (
          <div className="flex items-center gap-2">
            <ReportStatusBadge status={report.status} />
            {report.canReview && (
              <span className="text-eyebrow text-brand-400">Needs review</span>
            )}
          </div>
        ),
      },
      {
        id: "submitted",
        header: "Submitted",
        align: "right",
        sortable: true,
        sortValue: (report) => report.submittedAt ?? 0,
        cell: (report) => (
          <span className="text-meta text-fg-subtle">
            {report.submittedAt ? formatAgo(report.submittedAt) : "Not submitted"}
          </span>
        ),
      },
    ],
    [],
  );

  const pendingReview = (reports ?? []).filter((r) => r.canReview).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports"
        description="Daily and weekly work reports, and the reviews that follow them."
        actions={
          <Button variant="primary" icon={<Plus />} asChild>
            <Link href="/reports/new">Submit report</Link>
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total reports"
          value={analytics?.total ?? 0}
          sublabel={mineOnly ? "Submitted by you" : "Across your scope"}
          icon={<FileText />}
          tone="idle"
        />
        <StatCard
          label="Awaiting review"
          value={analytics?.pendingReview ?? 0}
          sublabel={
            pendingReview > 0 ? `${pendingReview} you can review` : "Nothing waiting"
          }
          icon={<ClipboardCheck />}
          tone={(analytics?.pendingReview ?? 0) > 0 ? "wait" : "good"}
          href="/reports?status=submitted"
        />
        <StatCard
          label="Approved"
          value={analytics?.byStatus.approved ?? 0}
          tone="good"
          href="/reports?status=approved"
        />
        <StatCard
          label="Changes requested"
          value={analytics?.byStatus.changes_requested ?? 0}
          tone={(analytics?.byStatus.changes_requested ?? 0) > 0 ? "bad" : "idle"}
          href="/reports?status=changes_requested"
        />
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Reporting activity</CardTitle>
            <p className="mt-0.5 text-meta text-fg-subtle">
              Reports submitted per day over the last eight weeks
            </p>
          </div>
        </CardHeader>
        <CardContent>
          {analytics === undefined ? (
            <Skeleton className="h-48" />
          ) : (
            <AreaTrend
              data={analytics.trend}
              series={[{ key: "count", label: "Reports submitted" }]}
              xKey="date"
              height={180}
              formatX={(value) =>
                new Date(String(value)).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                })
              }
              caption="Reports submitted per day over the last eight weeks"
            />
          )}
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line-subtle p-3">
          <SimpleSelect
            size="sm"
            className="w-auto min-w-[10rem]"
            aria-label="Filter by status"
            value={status ?? "all"}
            onValueChange={(value) =>
              setParam("status", value === "all" ? undefined : value)
            }
            options={[
              { value: "all", label: "All statuses" },
              ...REPORT_STATUSES.map((s) => ({
                value: s,
                label: REPORT_STATUS_META[s].label,
              })),
            ]}
          />
          <PermissionGate anyOf={["report.review.team", "report.review.all"]}>
            <SimpleSelect
              size="sm"
              className="w-auto min-w-[9rem]"
              aria-label="Filter by scope"
              value={scope}
              onValueChange={(value) =>
                setParam("scope", value === "mine" ? undefined : value)
              }
              options={[
                { value: "mine", label: "My reports" },
                { value: "team", label: "Team reports" },
              ]}
            />
          </PermissionGate>
        </div>

        <DataTable
          data={reports ?? []}
          columns={columns}
          getRowId={(report) => report._id}
          onRowClick={(report) => router.push(`/reports/${report._id}`)}
          loading={reports === undefined}
          responsive="cards"
          caption="Work reports"
          empty={
            <EmptyState
              icon={<FileText />}
              title="No reports here yet"
              description={
                mineOnly
                  ? "Submit your first work report to start building your history."
                  : "No reports match these filters."
              }
              action={
                mineOnly
                  ? { label: "Submit a report", href: "/reports/new" }
                  : undefined
              }
            />
          }
        />
      </Card>
    </div>
  );
}
