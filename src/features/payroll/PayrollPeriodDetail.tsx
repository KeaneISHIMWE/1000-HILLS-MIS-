"use client";

import * as React from "react";
import { useQuery, useMutation } from "convex/react";
import { toast } from "sonner";
import { Wallet, RefreshCw, ShieldCheck, BadgeCheck, Eye } from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { formatCurrency, formatDate } from "@/lib/format";
import { PageHeader } from "@/components/shell/Topbar";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Avatar } from "@/components/ui/Avatar";
import { Skeleton, EmptyState } from "@/components/ui/Feedback";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { StatItem } from "@/components/patterns/StatCard";
import { PayrollStatusBadge } from "@/components/patterns/StatusBadge";
import { SensitiveValue } from "@/components/patterns/PermissionGate";
import { messageFrom } from "@/features/dashboard/CheckInWidget";

export function PayrollPeriodDetail({ periodId }: { periodId: string }) {
  const data = useQuery(api.payroll.periodRecords, {
    periodId: periodId as Id<"payrollPeriods">,
  });
  const logAccess = useMutation(api.payroll.logPayrollAccess);
  const generate = useMutation(api.payroll.generateRecords);
  const approve = useMutation(api.payroll.approvePeriod);
  const markPaid = useMutation(api.payroll.markPaid);

  const [busy, setBusy] = React.useState<string | null>(null);
  const [confirm, setConfirm] = React.useState<
    "generate" | "approve" | "pay" | null
  >(null);
  const [revealAll, setRevealAll] = React.useState(false);

  // A query cannot write, so the audit entry for "who opened this payroll run"
  // is written here, once, on first successful load.
  const logged = React.useRef(false);
  React.useEffect(() => {
    if (data && !logged.current) {
      logged.current = true;
      void logAccess({ periodId: periodId as Id<"payrollPeriods"> });
    }
  }, [data, logAccess, periodId]);

  if (data === undefined) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  if (data === null) {
    return (
      <EmptyState
        icon={<Wallet />}
        title="Payroll period not found"
        action={{ label: "Back to payroll", href: "/payroll" }}
      />
    );
  }

  const { period, records, totals, canWrite, canApprove } = data;

  async function run(
    action: "generate" | "approve" | "pay",
    fn: () => Promise<unknown>,
    successMessage: string,
  ) {
    setBusy(action);
    try {
      await fn();
      toast.success(successMessage);
      setConfirm(null);
    } catch (error) {
      toast.error(messageFrom(error, "That action could not be completed."));
    } finally {
      setBusy(null);
    }
  }

  const columns: Column<(typeof records)[number]>[] = [
    {
      id: "employee",
      header: "Employee",
      primary: true,
      sortable: true,
      sortValue: (record) => record.employee?.name.toLowerCase() ?? "",
      cell: (record) => (
        <div className="flex items-center gap-2">
          <Avatar
            name={record.employee?.name ?? "Unknown"}
            src={record.employee?.avatarUrl}
            size="xs"
          />
          <div className="min-w-0">
            <p className="truncate text-meta font-medium text-fg">
              {record.employee?.name ?? "Unknown"}
            </p>
            <p className="truncate text-eyebrow text-fg-subtle">
              {record.employee?.jobTitle}
            </p>
          </div>
        </div>
      ),
    },
    {
      id: "base",
      header: "Base",
      align: "right",
      hideBelow: "lg",
      cell: (record) =>
        revealAll ? (
          <span className="text-meta tabular text-fg-muted">
            {formatCurrency(record.baseSalary, record.currency)}
          </span>
        ) : (
          <SensitiveValue
            className="text-meta tabular text-fg-muted"
            value={formatCurrency(record.baseSalary, record.currency)}
          />
        ),
    },
    {
      id: "gross",
      header: "Gross",
      align: "right",
      hideBelow: "sm",
      sortable: true,
      sortValue: (record) => record.grossPay,
      cell: (record) =>
        revealAll ? (
          <span className="text-meta tabular text-fg-muted">
            {formatCurrency(record.grossPay, record.currency)}
          </span>
        ) : (
          <SensitiveValue
            className="text-meta tabular text-fg-muted"
            value={formatCurrency(record.grossPay, record.currency)}
          />
        ),
    },
    {
      id: "deductions",
      header: "Deductions",
      align: "right",
      hideBelow: "xl",
      cell: (record) =>
        revealAll ? (
          <span className="text-meta tabular text-bad">
            −{formatCurrency(record.totalDeductions, record.currency)}
          </span>
        ) : (
          <SensitiveValue
            className="text-meta tabular text-bad"
            value={`−${formatCurrency(record.totalDeductions, record.currency)}`}
          />
        ),
    },
    {
      id: "days",
      header: "Days",
      align: "right",
      hideBelow: "xl",
      cell: (record) => (
        <span className="text-meta tabular text-fg-subtle">
          {record.daysWorked ?? "—"}
        </span>
      ),
    },
    {
      id: "net",
      header: "Net pay",
      align: "right",
      sortable: true,
      sortValue: (record) => record.netPay,
      cell: (record) =>
        revealAll ? (
          <span className="text-meta font-medium tabular text-fg">
            {formatCurrency(record.netPay, record.currency)}
          </span>
        ) : (
          <SensitiveValue
            className="text-meta font-medium tabular text-fg"
            value={formatCurrency(record.netPay, record.currency)}
          />
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={period.label}
        breadcrumb={[{ label: "Payroll", href: "/payroll" }, { label: period.label }]}
        actions={
          <>
            <PayrollStatusBadge status={period.status} size="md" />
            {canWrite && period.status === "draft" && (
              <Button
                variant="primary"
                icon={<RefreshCw />}
                loading={busy === "generate"}
                onClick={() => setConfirm("generate")}
              >
                Generate records
              </Button>
            )}
            {canApprove && period.status === "processing" && (
              <Button
                variant="primary"
                icon={<ShieldCheck />}
                loading={busy === "approve"}
                onClick={() => setConfirm("approve")}
              >
                Approve run
              </Button>
            )}
            {canApprove && period.status === "approved" && (
              <Button
                variant="primary"
                icon={<BadgeCheck />}
                loading={busy === "pay"}
                onClick={() => setConfirm("pay")}
              >
                Mark as paid
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-4">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Period</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <dl className="space-y-4">
              <StatItem
                label="Range"
                value={`${formatDate(period.startDate)} – ${formatDate(period.endDate)}`}
              />
              <StatItem label="Pay date" value={formatDate(period.payDate)} />
              <StatItem label="Employees" value={totals.count} />
              <StatItem
                label="Total gross"
                value={
                  <SensitiveValue
                    value={formatCurrency(totals.gross, period.currency)}
                  />
                }
              />
              <StatItem
                label="Total deductions"
                value={
                  <SensitiveValue
                    value={formatCurrency(totals.deductions, period.currency)}
                  />
                }
                tone="bad"
              />
              <StatItem
                label="Total net"
                value={
                  <SensitiveValue
                    value={formatCurrency(totals.net, period.currency)}
                  />
                }
                tone="good"
              />
              {period.approvedAt && (
                <StatItem
                  label="Approved"
                  value={formatDate(period.approvedAt)}
                  tone="good"
                />
              )}
            </dl>
          </CardContent>
        </Card>

        <Card className="overflow-hidden lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle p-3">
            <span className="text-label font-medium text-fg-muted">
              Records ({records.length})
            </span>
            <Button
              variant="secondary"
              size="sm"
              icon={<Eye />}
              onClick={() => setRevealAll((v) => !v)}
            >
              {revealAll ? "Hide amounts" : "Reveal all amounts"}
            </Button>
          </div>

          <DataTable
            data={records}
            columns={columns}
            getRowId={(record) => record._id}
            responsive="cards"
            density="compact"
            caption={`Payroll records for ${period.label}`}
            empty={
              <EmptyState
                icon={<Wallet />}
                title="No records generated yet"
                description="Generate records from salary profiles and attendance to populate this run."
                size="sm"
              />
            }
          />
        </Card>
      </div>

      <ConfirmDialog
        open={confirm === "generate"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title="Generate payroll records?"
        description="This replaces any existing records for this period, recalculating pay from each salary profile and their attendance in the window."
        confirmLabel="Generate"
        variant="primary"
        loading={busy === "generate"}
        onConfirm={() =>
          run(
            "generate",
            () => generate({ periodId: period._id }),
            "Records generated",
          )
        }
      />

      <ConfirmDialog
        open={confirm === "approve"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title="Approve this payroll run?"
        description="Once approved the amounts are locked and can no longer be edited. This action is recorded in the audit log."
        confirmLabel="Approve run"
        confirmText="APPROVE"
        loading={busy === "approve"}
        onConfirm={() =>
          run("approve", () => approve({ periodId: period._id }), "Run approved")
        }
      />

      <ConfirmDialog
        open={confirm === "pay"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title="Mark this run as paid?"
        description="Every employee in the run will be notified that their payslip is available. This cannot be undone."
        confirmLabel="Mark as paid"
        confirmText="PAY"
        loading={busy === "pay"}
        onConfirm={() =>
          run("pay", () => markPaid({ periodId: period._id }), "Run marked as paid")
        }
      />
    </div>
  );
}
