"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { LifeBuoy, Plus, AlertTriangle, Inbox, UserCheck } from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Doc, Id } from "@convex/_generated/dataModel";
import { formatAgo } from "@/lib/format";
import { PageHeader } from "@/components/shell/Topbar";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { SimpleSelect } from "@/components/ui/Select";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/Feedback";
import { StatCard } from "@/components/patterns/StatCard";
import { TicketStatusBadge, PriorityBadge } from "@/components/patterns/StatusBadge";
import { PermissionGate } from "@/components/patterns/PermissionGate";
import { TicketFormDialog } from "./TicketFormDialog";
import {
  TICKET_STATUSES,
  TICKET_STATUS_META,
  TICKET_CATEGORIES,
  TICKET_CATEGORY_LABELS,
  TASK_PRIORITY_META,
  type TicketStatus,
  type TicketCategory,
} from "@convex/lib/domain";

type TicketRow = Doc<"tickets"> & {
  requester: { _id: Id<"employees">; name: string; avatarUrl: string | null } | null;
  assignee: { name: string; avatarUrl: string | null } | null;
  replyCount: number;
  isOwn: boolean;
  canAssign: boolean;
};

export function SupportView() {
  const router = useRouter();
  const params = useSearchParams();

  const status = (params.get("status") as TicketStatus | null) ?? undefined;
  const category = (params.get("category") as TicketCategory | null) ?? undefined;
  const scope = params.get("scope") ?? "all";
  const [createOpen, setCreateOpen] = React.useState(params.get("new") === "1");

  const tickets = useQuery(api.tickets.list, {
    status,
    category,
    mineOnly: scope === "mine",
    assignedToMe: scope === "assigned",
  });
  const summary = useQuery(api.tickets.summary);

  function setParam(key: string, value: string | undefined) {
    const next = new URLSearchParams(params.toString());
    if (!value) next.delete(key);
    else next.set(key, value);
    next.delete("new");
    router.replace(`/support?${next.toString()}`, { scroll: false });
  }

  const columns = React.useMemo<Column<TicketRow>[]>(
    () => [
      {
        id: "subject",
        header: "Enquiry",
        primary: true,
        sortable: true,
        sortValue: (ticket) => ticket.subject.toLowerCase(),
        cell: (ticket) => (
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="shrink-0 font-mono text-eyebrow text-fg-subtle">
                {ticket.ticketNumber}
              </span>
              <p className="truncate font-medium text-fg">{ticket.subject}</p>
              {ticket.slaBreached && (
                <span
                  className="inline-flex shrink-0 items-center gap-1 text-eyebrow text-bad"
                  title="Past its response target"
                >
                  <AlertTriangle className="size-3" />
                  SLA
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate text-eyebrow text-fg-subtle">
              {TICKET_CATEGORY_LABELS[ticket.category as TicketCategory]}
              {ticket.replyCount > 0 ? ` · ${ticket.replyCount} replies` : ""}
            </p>
          </div>
        ),
      },
      {
        id: "requester",
        header: "Raised by",
        hideBelow: "lg",
        cell: (ticket) =>
          ticket.requester ? (
            <div className="flex items-center gap-2">
              <Avatar
                name={ticket.requester.name}
                src={ticket.requester.avatarUrl}
                size="xs"
              />
              <span className="truncate text-meta text-fg-muted">
                {ticket.requester.name}
              </span>
            </div>
          ) : (
            "—"
          ),
      },
      {
        id: "assignee",
        header: "Assigned to",
        hideBelow: "xl",
        cell: (ticket) =>
          ticket.assignee ? (
            <span className="truncate text-meta text-fg-muted">
              {ticket.assignee.name}
            </span>
          ) : (
            <Badge tone="brand" size="sm">
              Unassigned
            </Badge>
          ),
      },
      {
        id: "priority",
        header: "Priority",
        hideBelow: "sm",
        sortable: true,
        sortValue: (ticket) => -TASK_PRIORITY_META[ticket.priority].weight,
        cell: (ticket) => <PriorityBadge priority={ticket.priority} />,
      },
      {
        id: "status",
        header: "Status",
        sortable: true,
        sortValue: (ticket) => ticket.status,
        cell: (ticket) => <TicketStatusBadge status={ticket.status} />,
      },
      {
        id: "updated",
        header: "Raised",
        align: "right",
        sortable: true,
        sortValue: (ticket) => ticket._creationTime,
        cell: (ticket) => (
          <span className="text-meta text-fg-subtle">
            {formatAgo(ticket._creationTime)}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Enquiries & Support"
        description="Raise an issue with IT, HR, finance or operations and track it to resolution."
        actions={
          <Button
            variant="primary"
            icon={<Plus />}
            onClick={() => setCreateOpen(true)}
          >
            New enquiry
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Active"
          value={summary?.active ?? 0}
          sublabel={`${summary?.byStatus.open ?? 0} not yet picked up`}
          icon={<LifeBuoy />}
          tone="active"
        />
        <StatCard
          label="Assigned to you"
          value={summary?.mine ?? 0}
          icon={<UserCheck />}
          tone={(summary?.mine ?? 0) > 0 ? "brand" : "idle"}
          href="/support?scope=assigned"
        />
        <PermissionGate capability="ticket.assign">
          <StatCard
            label="Unassigned"
            value={summary?.unassigned ?? 0}
            sublabel="Waiting to be picked up"
            icon={<Inbox />}
            tone={(summary?.unassigned ?? 0) > 0 ? "wait" : "good"}
            href="/support?status=open"
          />
        </PermissionGate>
        <StatCard
          label="Past SLA"
          value={summary?.breached ?? 0}
          sublabel="Beyond their response target"
          icon={<AlertTriangle />}
          tone={(summary?.breached ?? 0) > 0 ? "bad" : "good"}
        />
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-2 p-3">
          <SimpleSelect
            size="sm"
            className="w-auto min-w-[9.5rem]"
            aria-label="Filter by status"
            value={status ?? "all"}
            onValueChange={(value) =>
              setParam("status", value === "all" ? undefined : value)
            }
            options={[
              { value: "all", label: "All statuses" },
              ...TICKET_STATUSES.map((s) => ({
                value: s,
                label: TICKET_STATUS_META[s].label,
              })),
            ]}
          />
          <SimpleSelect
            size="sm"
            className="w-auto min-w-[10.5rem]"
            aria-label="Filter by category"
            value={category ?? "all"}
            onValueChange={(value) =>
              setParam("category", value === "all" ? undefined : value)
            }
            options={[
              { value: "all", label: "All categories" },
              ...TICKET_CATEGORIES.map((c) => ({
                value: c,
                label: TICKET_CATEGORY_LABELS[c],
              })),
            ]}
          />
          <SimpleSelect
            size="sm"
            className="w-auto min-w-[9.5rem]"
            aria-label="Filter by scope"
            value={scope}
            onValueChange={(value) =>
              setParam("scope", value === "all" ? undefined : value)
            }
            options={[
              { value: "all", label: "All I can see" },
              { value: "mine", label: "Raised by me" },
              { value: "assigned", label: "Assigned to me" },
            ]}
          />
        </div>
      </Card>

      <Card className="overflow-hidden">
        <DataTable
          data={tickets ?? []}
          columns={columns}
          getRowId={(ticket) => ticket._id}
          onRowClick={(ticket) => router.push(`/support/${ticket._id}`)}
          loading={tickets === undefined}
          responsive="cards"
          caption="Support enquiries"
          rowClassName={(ticket) =>
            ticket.slaBreached && ticket.status !== "resolved"
              ? "bg-bad/[0.03]"
              : undefined
          }
          empty={
            <EmptyState
              icon={<LifeBuoy />}
              title="No enquiries here"
              description="Raise an enquiry and it will be routed to the right team."
              action={{
                label: "New enquiry",
                onClick: () => setCreateOpen(true),
                icon: <Plus />,
              }}
            />
          }
        />
      </Card>

      <TicketFormDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}
