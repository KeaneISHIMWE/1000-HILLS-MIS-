"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { toast } from "sonner";
import {
  Wallet,
  Plus,
  ShieldCheck,
  Download,
  Users,
  TrendingUp,
} from "lucide-react";
import { api } from "@convex/_generated/api";
import { formatCurrency, formatDate } from "@/lib/format";
import { PageHeader } from "@/components/shell/Topbar";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Field } from "@/components/ui/Input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/Tabs";
import { DataTable, type Column } from "@/components/ui/DataTable";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
} from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/Feedback";
import { StatCard } from "@/components/patterns/StatCard";
import { PayrollStatusBadge } from "@/components/patterns/StatusBadge";
import { SensitiveValue } from "@/components/patterns/PermissionGate";
import { useCurrentEmployee } from "@/hooks/useCurrentEmployee";
import { messageFrom } from "@/features/dashboard/CheckInWidget";
import type { Doc } from "@convex/_generated/dataModel";

type PeriodRow = Doc<"payrollPeriods"> & {
  employeeCount: number;
  totalNet: number | null;
  totalGross: number | null;
};

/**
 * Payroll.
 *
 * Two distinct experiences behind one route: an employee sees only their own
 * payslips, while accounting sees the runs. Rather than a single table with
 * columns blanked out, the sections themselves differ — a page full of masked
 * values invites people to try to unmask them.
 */
export function PayrollView() {
  const router = useRouter();
  const { can } = useCurrentEmployee();
  const canSeeAll = can("payroll.read.all");

  const payslips = useQuery(api.payroll.myPayslips);
  const periods = useQuery(api.payroll.listPeriods);
  const summary = useQuery(api.payroll.summary, canSeeAll ? {} : "skip");

  const [createOpen, setCreateOpen] = React.useState(false);

  const periodColumns = React.useMemo<Column<PeriodRow>[]>(
    () => [
      {
        id: "label",
        header: "Period",
        primary: true,
        sortable: true,
        sortValue: (period) => period.startDate,
        cell: (period) => (
          <div className="min-w-0">
            <p className="truncate font-medium text-fg">{period.label}</p>
            <p className="mt-0.5 text-eyebrow text-fg-subtle">
              {formatDate(period.startDate)} – {formatDate(period.endDate)}
            </p>
          </div>
        ),
      },
      {
        id: "status",
        header: "Status",
        sortable: true,
        sortValue: (period) => period.status,
        cell: (period) => <PayrollStatusBadge status={period.status} />,
      },
      {
        id: "employees",
        header: "Employees",
        align: "right",
        cell: (period) => (
          <span className="text-meta tabular text-fg-muted">
            {period.employeeCount}
          </span>
        ),
      },
      {
        id: "gross",
        header: "Gross",
        align: "right",
        hideBelow: "lg",
        cell: (period) => (
          <span className="text-meta tabular text-fg-muted">
            {period.totalGross === null
              ? "—"
              : formatCurrency(period.totalGross, period.currency, {
                  compact: true,
                })}
          </span>
        ),
      },
      {
        id: "net",
        header: "Net total",
        align: "right",
        cell: (period) => (
          <span className="text-meta font-medium tabular text-fg">
            {period.totalNet === null
              ? "—"
              : formatCurrency(period.totalNet, period.currency, {
                  compact: true,
                })}
          </span>
        ),
      },
      {
        id: "pay",
        header: "Pay date",
        align: "right",
        hideBelow: "xl",
        cell: (period) => (
          <span className="text-meta text-fg-subtle">
            {formatDate(period.payDate)}
          </span>
        ),
      },
    ],
    [],
  );

  const payslipColumns = React.useMemo<
    Column<NonNullable<typeof payslips>[number]>[]
  >(
    () => [
      {
        id: "period",
        header: "Period",
        primary: true,
        sortable: true,
        sortValue: (record) => record.period?.startDate ?? "",
        cell: (record) => (
          <div className="min-w-0">
            <p className="truncate font-medium text-fg">
              {record.period?.label ?? "—"}
            </p>
            <p className="mt-0.5 text-eyebrow text-fg-subtle">
              Paid {record.period ? formatDate(record.period.payDate) : "—"}
            </p>
          </div>
        ),
      },
      {
        id: "gross",
        header: "Gross",
        align: "right",
        hideBelow: "sm",
        cell: (record) => (
          <span className="text-meta tabular text-fg-muted">
            {formatCurrency(record.grossPay, record.currency)}
          </span>
        ),
      },
      {
        id: "deductions",
        header: "Deductions",
        align: "right",
        hideBelow: "lg",
        cell: (record) => (
          <span className="text-meta tabular text-bad">
            −{formatCurrency(record.totalDeductions, record.currency)}
          </span>
        ),
      },
      {
        id: "net",
        header: "Net pay",
        align: "right",
        cell: (record) => (
          // Even your own pay is masked by default — a payslip open on a shared
          // screen is the most common way this information leaks.
          <SensitiveValue
            className="text-meta font-medium tabular text-fg"
            value={formatCurrency(record.netPay, record.currency)}
          />
        ),
      },
      {
        id: "status",
        header: "Status",
        align: "right",
        hideBelow: "sm",
        cell: (record) =>
          record.period ? (
            <PayrollStatusBadge status={record.period.status} />
          ) : null,
      },
    ],
    [],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Payroll"
        description={
          canSeeAll
            ? "Salary runs, payslips and employee compensation records."
            : "Your payslips and payment history."
        }
        actions={
          can("payroll.write") ? (
            <Button
              variant="primary"
              icon={<Plus />}
              onClick={() => setCreateOpen(true)}
            >
              New period
            </Button>
          ) : null
        }
      />

      <Card className="border-wait/20 bg-wait/[0.04]">
        <CardContent className="flex items-start gap-3 py-3">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-wait" aria-hidden />
          <p className="text-meta leading-relaxed text-fg-muted">
            Payroll data is restricted.{" "}
            {canSeeAll
              ? "Opening a payroll period is recorded in the audit log, along with who opened it."
              : "You can see your own payslips only."}{" "}
            Amounts are hidden until you choose to reveal them.
          </p>
        </CardContent>
      </Card>

      {canSeeAll && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Monthly salary cost"
            value={formatCurrency(summary?.monthlyCost ?? 0, undefined, {
              compact: true,
            })}
            sublabel={`${summary?.onPayroll ?? 0} employees on payroll`}
            icon={<Wallet />}
            tone="brand"
          />
          <StatCard
            label="Last paid run"
            value={formatCurrency(summary?.latestNetTotal ?? 0, undefined, {
              compact: true,
            })}
            sublabel={summary?.latestPeriodLabel ?? "No paid runs yet"}
            icon={<TrendingUp />}
            tone="good"
          />
          <StatCard
            label="Awaiting approval"
            value={summary?.pendingApproval ?? 0}
            sublabel="Periods being processed"
            icon={<ShieldCheck />}
            tone={(summary?.pendingApproval ?? 0) > 0 ? "wait" : "idle"}
          />
          <StatCard
            label="Periods"
            value={summary?.periods ?? 0}
            sublabel="Total payroll runs"
            icon={<Users />}
            tone="idle"
          />
        </div>
      )}

      <Tabs defaultValue={canSeeAll ? "periods" : "mine"}>
        <TabsList>
          {canSeeAll && <TabsTrigger value="periods">Payroll runs</TabsTrigger>}
          <TabsTrigger value="mine">My payslips</TabsTrigger>
        </TabsList>

        {canSeeAll && (
          <TabsContent value="periods" className="pt-4">
            <Card className="overflow-hidden">
              <DataTable
                data={periods ?? []}
                columns={periodColumns}
                getRowId={(period) => period._id}
                onRowClick={(period) => router.push(`/payroll/${period._id}`)}
                loading={periods === undefined}
                responsive="cards"
                caption="Payroll periods"
                empty={
                  <EmptyState
                    icon={<Wallet />}
                    title="No payroll periods yet"
                    description="Create a period, generate records from salary profiles, then approve and pay."
                  />
                }
              />
            </Card>
          </TabsContent>
        )}

        <TabsContent value="mine" className="pt-4">
          <Card className="overflow-hidden">
            <DataTable
              data={payslips ?? []}
              columns={payslipColumns}
              getRowId={(record) => record._id}
              loading={payslips === undefined}
              responsive="cards"
              caption="My payslips"
              empty={
                <EmptyState
                  icon={<Download />}
                  title="No payslips yet"
                  description="Payslips appear here once a payroll run has been paid."
                />
              }
            />
          </Card>
        </TabsContent>
      </Tabs>

      <CreatePeriodDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}

function CreatePeriodDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const createPeriod = useMutation(api.payroll.createPeriod);

  const now = new Date();
  const [label, setLabel] = React.useState(
    now.toLocaleString("en-GB", { month: "long", year: "numeric" }),
  );
  const [startDate, setStartDate] = React.useState(
    new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10),
  );
  const [endDate, setEndDate] = React.useState(
    new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10),
  );
  const [payDate, setPayDate] = React.useState(
    new Date(now.getFullYear(), now.getMonth() + 1, 5).toISOString().slice(0, 10),
  );
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const periodId = await createPeriod({
        label,
        startDate,
        endDate,
        payDate,
      });
      toast.success("Payroll period created");
      onOpenChange(false);
      router.push(`/payroll/${periodId}`);
    } catch (caught) {
      setError(messageFrom(caught, "Could not create the period."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>New payroll period</DialogTitle>
            <DialogDescription>
              Create the period first, then generate records from salary profiles
              and attendance.
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="space-y-4">
            {error && (
              <p
                role="alert"
                className="rounded-[var(--radius-sm)] border border-bad/25 bg-bad/[0.07] px-3 py-2 text-meta text-fg"
              >
                {error}
              </p>
            )}

            <Field label="Label" htmlFor="period-label" required>
              <Input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                required
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Start" htmlFor="period-start" required>
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                />
              </Field>
              <Field label="End" htmlFor="period-end" required>
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  required
                />
              </Field>
              <Field label="Pay date" htmlFor="period-pay" required>
                <Input
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  required
                />
              </Field>
            </div>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Create period
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
