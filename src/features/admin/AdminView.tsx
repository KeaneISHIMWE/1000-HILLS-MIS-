"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { toast } from "sonner";
import {
  Users,
  Building2,
  ScrollText,
  Check,
  Minus,
  UserPlus,
  AlertTriangle,
  MailWarning,
  RefreshCw,
  Send,
} from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { cn } from "@/lib/cn";
import { formatDateTime, formatAgo } from "@/lib/format";
import { PageHeader } from "@/components/shell/Topbar";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { SimpleSelect } from "@/components/ui/Select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/Tabs";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Skeleton, EmptyState } from "@/components/ui/Feedback";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { StatCard } from "@/components/patterns/StatCard";
import { RestrictedPage } from "@/components/patterns/PermissionGate";
import { EmployeeFormDialog } from "./EmployeeFormDialog";
import { useCurrentEmployee } from "@/hooks/useCurrentEmployee";
import { messageFrom } from "@/features/dashboard/CheckInWidget";
import {
  ROLES,
  ROLE_LABELS,
  type Capability,
  type Role,
} from "@convex/lib/permissions";

export function AdminView() {
  const router = useRouter();
  const params = useSearchParams();
  const tab = params.get("tab") ?? "employees";

  function setTab(value: string) {
    const next = new URLSearchParams(params.toString());
    if (value === "employees") next.delete("tab");
    else next.set("tab", value);
    router.replace(`/admin?${next.toString()}`, { scroll: false });
  }

  return (
    <RestrictedPage
      anyOf={["role.manage", "employee.write", "audit.read"]}
      title="Administration is restricted"
      description="Only administrators and HR can manage employees, roles and the audit log."
    >
      <div className="space-y-5">
        <PageHeader
          title="Administration"
          description="Employees, roles and permissions, departments, the audit trail and everything the system has emailed."
        />

        <SystemStats />

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="employees">Employees</TabsTrigger>
            <TabsTrigger value="permissions">Roles & permissions</TabsTrigger>
            <TabsTrigger value="departments">Departments</TabsTrigger>
            <TabsTrigger value="audit">Audit log</TabsTrigger>
            <TabsTrigger value="mail">Outbox</TabsTrigger>
          </TabsList>

          <TabsContent value="employees" className="pt-4">
            <EmployeesTab />
          </TabsContent>
          <TabsContent value="permissions" className="pt-4">
            <PermissionsTab />
          </TabsContent>
          <TabsContent value="departments" className="pt-4">
            <DepartmentsTab />
          </TabsContent>
          <TabsContent value="audit" className="pt-4">
            <AuditTab />
          </TabsContent>
          <TabsContent value="mail" className="pt-4">
            <OutboxTab />
          </TabsContent>
        </Tabs>
      </div>
    </RestrictedPage>
  );
}

function SystemStats() {
  const stats = useQuery(api.admin.systemStats);

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="Active employees"
        value={stats?.activeEmployees ?? 0}
        sublabel={`${stats?.totalEmployees ?? 0} total on record`}
        icon={<Users />}
        tone="brand"
      />
      <StatCard
        label="Departments"
        value={stats?.departments ?? 0}
        icon={<Building2 />}
        tone="idle"
      />
      <StatCard
        label="Suspended"
        value={stats?.suspended ?? 0}
        sublabel="Accounts unable to sign in"
        icon={<AlertTriangle />}
        tone={(stats?.suspended ?? 0) > 0 ? "bad" : "good"}
      />
      <StatCard
        label="Critical audit events"
        value={stats?.criticalAuditEvents ?? 0}
        sublabel="In the last 100 entries"
        icon={<ScrollText />}
        tone={(stats?.criticalAuditEvents ?? 0) > 0 ? "wait" : "idle"}
      />
    </div>
  );
}

type EmployeeRow = {
  _id: Id<"employees">;
  employeeCode: string;
  name: string;
  email: string;
  jobTitle: string;
  role: string;
  status: string;
  employmentType: string;
  hireDate: number;
  extraCapabilities: string[];
  departmentName: string | null;
  departmentId?: Id<"departments">;
  managerName: string | null;
};

function EmployeesTab() {
  const employees = useQuery(api.admin.employees);
  const changeRole = useMutation(api.admin.changeRole);
  const setStatus = useMutation(api.admin.setEmployeeStatus);
  const { employee: me } = useCurrentEmployee();

  const [search, setSearch] = React.useState("");
  const [createOpen, setCreateOpen] = React.useState(false);
  const [pendingRole, setPendingRole] = React.useState<{
    employeeId: Id<"employees">;
    name: string;
    role: Role;
  } | null>(null);

  const filtered = React.useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return employees ?? [];
    return (employees ?? []).filter(
      (employee) =>
        employee.name.toLowerCase().includes(term) ||
        employee.email.toLowerCase().includes(term) ||
        employee.employeeCode.toLowerCase().includes(term) ||
        employee.jobTitle.toLowerCase().includes(term),
    );
  }, [employees, search]);

  const columns: Column<EmployeeRow>[] = [
    {
      id: "name",
      header: "Employee",
      primary: true,
      sortable: true,
      sortValue: (employee) => employee.name.toLowerCase(),
      cell: (employee) => (
        <div className="flex items-center gap-2.5">
          <Avatar name={employee.name} size="xs" />
          <div className="min-w-0">
            <p className="truncate font-medium text-fg">{employee.name}</p>
            <p className="truncate text-eyebrow text-fg-subtle">
              <span className="font-mono">{employee.employeeCode}</span> ·{" "}
              {employee.email}
            </p>
          </div>
        </div>
      ),
    },
    {
      id: "jobTitle",
      header: "Position",
      hideBelow: "lg",
      cell: (employee) => (
        <div className="min-w-0">
          <p className="truncate text-meta text-fg-muted">{employee.jobTitle}</p>
          <p className="truncate text-eyebrow text-fg-subtle">
            {employee.departmentName ?? "—"}
          </p>
        </div>
      ),
    },
    {
      id: "manager",
      header: "Reports to",
      hideBelow: "xl",
      cell: (employee) => (
        <span className="text-meta text-fg-subtle">
          {employee.managerName ?? "—"}
        </span>
      ),
    },
    {
      id: "role",
      header: "Role",
      sortable: true,
      sortValue: (employee) => employee.role,
      cell: (employee) => (
        <SimpleSelect<Role>
          size="sm"
          className="w-auto min-w-[9rem]"
          aria-label={`Role for ${employee.name}`}
          value={employee.role as Role}
          onValueChange={(role) =>
            setPendingRole({
              employeeId: employee._id,
              name: employee.name,
              role,
            })
          }
          options={ROLES.map((role) => ({ value: role, label: ROLE_LABELS[role] }))}
        />
      ),
    },
    {
      id: "status",
      header: "Status",
      align: "right",
      cell: (employee) => (
        <SimpleSelect<"active" | "suspended" | "offboarded">
          size="sm"
          className="w-auto min-w-[8.5rem]"
          aria-label={`Status for ${employee.name}`}
          value={employee.status as "active" | "suspended" | "offboarded"}
          disabled={employee._id === me?._id}
          onValueChange={async (status) => {
            try {
              await setStatus({ employeeId: employee._id, status });
              toast.success(`${employee.name} is now ${status}`);
            } catch (error) {
              toast.error(messageFrom(error, "Could not change status."));
            }
          }}
          options={[
            { value: "active", label: "Active" },
            { value: "suspended", label: "Suspended" },
            { value: "offboarded", label: "Offboarded" },
          ]}
        />
      ),
    },
  ];

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-line-subtle p-3">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search employees…"
          className="h-8 w-full text-meta sm:w-64"
          aria-label="Search employees"
        />
        <Button
          variant="primary"
          size="sm"
          icon={<UserPlus />}
          className="ml-auto"
          onClick={() => setCreateOpen(true)}
        >
          Add employee
        </Button>
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        getRowId={(employee) => employee._id}
        loading={employees === undefined}
        responsive="cards"
        density="compact"
        caption="Employee directory"
        empty={
          <EmptyState
            icon={<Users />}
            title="No employees match that search"
            size="sm"
          />
        }
      />

      <EmployeeFormDialog open={createOpen} onOpenChange={setCreateOpen} />

      <ConfirmDialog
        open={pendingRole !== null}
        onOpenChange={(open) => !open && setPendingRole(null)}
        title="Change this person's role?"
        description={
          pendingRole
            ? `${pendingRole.name} will become ${ROLE_LABELS[pendingRole.role]}. This changes what they can see and do across the entire system, and is recorded in the audit log.`
            : ""
        }
        confirmLabel="Change role"
        confirmText="CONFIRM"
        onConfirm={async () => {
          if (!pendingRole) return;
          try {
            await changeRole({
              employeeId: pendingRole.employeeId,
              role: pendingRole.role,
            });
            toast.success(`${pendingRole.name} is now ${ROLE_LABELS[pendingRole.role]}`);
            setPendingRole(null);
          } catch (error) {
            toast.error(messageFrom(error, "Could not change the role."));
          }
        }}
      />
    </Card>
  );
}

/**
 * The role/capability grid.
 *
 * Rendering the whole matrix rather than a summary is deliberate — "what can a
 * manager actually do" is otherwise a question that needs someone to read the
 * source code.
 */
function PermissionsTab() {
  const matrix = useQuery(api.admin.permissionMatrix);

  if (matrix === undefined) return <Skeleton className="h-96" />;

  const grouped = matrix.capabilities.reduce<Record<string, Capability[]>>(
    (acc, capability) => {
      const group = capability.split(".")[0];
      (acc[group] ??= []).push(capability);
      return acc;
    },
    {},
  );

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Roles and permissions</CardTitle>
          <p className="mt-0.5 text-meta text-fg-subtle">
            What each role is allowed to do. Individual employees can be granted
            extra permissions on top of their role.
          </p>
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-body">
            <thead>
              <tr className="border-b border-line-subtle">
                <th
                  scope="col"
                  className="px-3 pb-2.5 pt-3 text-left text-eyebrow font-medium uppercase text-fg-subtle"
                >
                  Capability
                </th>
                {matrix.roles.map((role) => (
                  <th
                    key={role.role}
                    scope="col"
                    className="px-3 pb-2.5 pt-3 text-center text-eyebrow font-medium uppercase text-fg-subtle"
                  >
                    <div>{ROLE_LABELS[role.role as Role]}</div>
                    <div className="mt-0.5 font-normal normal-case tabular text-fg-subtle/70">
                      {role.employeeCount} staff
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Object.entries(grouped).map(([group, capabilities]) => (
                <React.Fragment key={group}>
                  <tr>
                    <td
                      colSpan={matrix.roles.length + 1}
                      className="bg-inset px-3 py-1.5 text-eyebrow uppercase text-fg-subtle"
                    >
                      {group}
                    </td>
                  </tr>
                  {capabilities.map((capability) => (
                    <tr
                      key={capability}
                      className="border-b border-line-subtle last:border-0"
                    >
                      <td className="px-3 py-2">
                        <span className="font-mono text-meta text-fg-muted">
                          {capability}
                        </span>
                      </td>
                      {matrix.roles.map((role) => {
                        const granted = role.capabilities.includes(capability);
                        return (
                          <td key={role.role} className="px-3 py-2 text-center">
                            {granted ? (
                              <Check
                                className="mx-auto size-3.5 text-good"
                                aria-label="Granted"
                              />
                            ) : (
                              <Minus
                                className="mx-auto size-3.5 text-fg-subtle/40"
                                aria-label="Not granted"
                              />
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

function DepartmentsTab() {
  const departments = useQuery(api.employees.departments);

  if (departments === undefined) return <Skeleton className="h-64" />;

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {departments.map((department) => (
        <Card key={department._id}>
          <CardContent className="pt-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-card text-fg">{department.name}</h3>
                <Badge tone="idle" size="sm" className="mt-1.5">
                  <span className="font-mono">{department.code}</span>
                </Badge>
              </div>
              <div className="text-right">
                <span className="block text-section tabular text-fg">
                  {department.headCount}
                </span>
                <span className="text-eyebrow uppercase text-fg-subtle">
                  staff
                </span>
              </div>
            </div>
            {department.description && (
              <p className="mt-3 text-meta leading-relaxed text-fg-subtle">
                {department.description}
              </p>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function AuditTab() {
  const [severity, setSeverity] = React.useState<
    "info" | "warning" | "critical" | "all"
  >("all");

  const entries = useQuery(api.admin.auditLog, {
    severity: severity === "all" ? undefined : severity,
    limit: 200,
  });

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-line-subtle p-3">
        <SimpleSelect
          size="sm"
          className="w-auto min-w-[9.5rem]"
          aria-label="Filter by severity"
          value={severity}
          onValueChange={setSeverity}
          options={[
            { value: "all", label: "All severities" },
            { value: "critical", label: "Critical" },
            { value: "warning", label: "Warning" },
            { value: "info", label: "Info" },
          ]}
        />
        <p className="ml-auto text-meta text-fg-subtle">
          Newest first · 200 most recent
        </p>
      </div>

      {entries === undefined ? (
        <div className="space-y-1 p-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-10" />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <EmptyState
          icon={<ScrollText />}
          title="No audit entries"
          description="Sensitive actions are recorded here as they happen."
        />
      ) : (
        <ul className="divide-y divide-line-subtle">
          {entries.map((entry) => (
            <li key={entry._id} className="flex items-start gap-3 px-4 py-3">
              <span
                className={cn(
                  "mt-1 size-1.5 shrink-0 rounded-full",
                  entry.severity === "critical"
                    ? "bg-bad"
                    : entry.severity === "warning"
                      ? "bg-brand-500"
                      : "bg-idle",
                )}
                aria-hidden
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="font-mono text-meta text-fg">
                    {entry.action}
                  </span>
                  {entry.actor && (
                    <span className="text-meta text-fg-muted">
                      by {entry.actor.name}
                    </span>
                  )}
                  <span className="text-eyebrow text-fg-subtle">
                    {formatAgo(entry._creationTime)}
                  </span>
                </div>
                {entry.meta && (
                  <p className="mt-1 truncate font-mono text-eyebrow text-fg-subtle">
                    {Object.entries(entry.meta)
                      .map(([key, value]) => `${key}=${String(value)}`)
                      .join("  ")}
                  </p>
                )}
              </div>
              <time
                className="shrink-0 text-eyebrow tabular text-fg-subtle"
                dateTime={new Date(entry._creationTime).toISOString()}
              >
                {formatDateTime(entry._creationTime)}
              </time>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/**
 * Outbox.
 *
 * Every message the system handed to Dime Mail, with what became of it. Mail is
 * the one part of the system whose success is invisible from the inside — the
 * only way to know an invitation arrived is to look at the delivery record, so
 * the record is a page rather than a log line.
 */
function OutboxTab() {
  const [status, setStatus] = React.useState<
    "all" | "queued" | "sent" | "failed" | "dropped"
  >("all");

  const summary = useQuery(api.email.outboxSummary);
  const messages = useQuery(api.email.outbox, {
    status: status === "all" ? undefined : status,
    limit: 150,
  });
  const resend = useMutation(api.email.resend);

  const tone = (value: string) =>
    value === "sent"
      ? "good"
      : value === "failed"
        ? "bad"
        : value === "dropped"
          ? "wait"
          : "active";

  return (
    <div className="space-y-4">
      {summary && !summary.configured && (
        <Card className="border-brand-500/30 bg-brand-500/[0.05]">
          <CardContent className="flex items-start gap-3 py-4">
            <MailWarning className="mt-0.5 size-4 shrink-0 text-brand-400" />
            <div className="min-w-0 text-meta text-fg-muted">
              <p className="font-medium text-fg">Dime Mail is not configured.</p>
              <p className="mt-1 leading-relaxed">
                Set <span className="font-mono">DIME_MAIL_API_URL</span> and{" "}
                <span className="font-mono">DIME_MAIL_API_KEY</span> on the Convex
                deployment. Until then the system still records every message it
                would send, marked <span className="font-mono">dropped</span>, and
                each one can be resent once the credentials are in place.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {summary && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Sent" value={summary.sent} icon={<Send />} />
          <StatCard label="Queued" value={summary.queued} />
          <StatCard label="Failed" value={summary.failed} tone="bad" />
          <StatCard label="Not sent" value={summary.dropped} tone="wait" />
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line-subtle p-3">
          <SimpleSelect
            size="sm"
            className="w-auto min-w-[9.5rem]"
            aria-label="Filter by delivery status"
            value={status}
            onValueChange={setStatus}
            options={[
              { value: "all", label: "All messages" },
              { value: "sent", label: "Sent" },
              { value: "queued", label: "Queued" },
              { value: "failed", label: "Failed" },
              { value: "dropped", label: "Not sent" },
            ]}
          />
          <p className="ml-auto text-meta text-fg-subtle">
            Newest first · 150 most recent
          </p>
        </div>

        {messages === undefined ? (
          <div className="space-y-1 p-3">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : messages.length === 0 ? (
          <EmptyState
            icon={<Send />}
            title="Nothing sent yet"
            description="Meeting invitations, welcome messages and the mail relay all appear here."
          />
        ) : (
          <ul className="divide-y divide-line-subtle">
            {messages.map((message) => (
              <li key={message._id} className="flex items-start gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <Badge tone={tone(message.status)} size="sm" dot>
                      {message.status === "dropped" ? "not sent" : message.status}
                    </Badge>
                    <span className="truncate text-meta text-fg">
                      {message.subject}
                    </span>
                    <span className="font-mono text-eyebrow text-fg-subtle">
                      {message.kind}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-eyebrow text-fg-subtle">
                    To {message.to.join(", ")}
                    {message.from ? ` · from ${message.from}` : ""}
                    {message.attempts > 1 ? ` · ${message.attempts} attempts` : ""}
                  </p>
                  {message.error && (
                    <p className="mt-1 line-clamp-2 text-eyebrow text-bad">
                      {message.error}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <time
                    className="text-eyebrow tabular text-fg-subtle"
                    dateTime={new Date(
                      message.sentAt ?? message._creationTime,
                    ).toISOString()}
                  >
                    {formatAgo(message.sentAt ?? message._creationTime)}
                  </time>
                  {message.status !== "sent" && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Try sending again"
                      onClick={async () => {
                        await resend({ emailId: message._id });
                        toast.success("Queued for another attempt");
                      }}
                    >
                      <RefreshCw />
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
