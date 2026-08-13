"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { toast } from "sonner";
import {
  CalendarDays,
  Home,
  Plus,
  Check,
  X,
  MessageSquareWarning,
  Inbox,
} from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { cn } from "@/lib/cn";
import { formatDate, formatAgo, pluralize } from "@/lib/format";
import { PageHeader } from "@/components/shell/Topbar";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/Tabs";
import { Avatar } from "@/components/ui/Avatar";
import { ProgressBar } from "@/components/ui/Progress";
import { Skeleton, EmptyState } from "@/components/ui/Feedback";
import { RequestStatusBadge } from "@/components/patterns/StatusBadge";
import { PermissionGate } from "@/components/patterns/PermissionGate";
import { LeaveRequestDialog } from "./LeaveRequestDialog";
import { ReviewDialog } from "./ReviewDialog";
import { messageFrom } from "@/features/dashboard/CheckInWidget";
import {
  LEAVE_TYPE_META,
  WORK_LOCATION_LABELS,
  type LeaveType,
  type WorkLocation,
} from "@convex/lib/domain";

type ReviewTarget = {
  kind: "leave" | "remote";
  id: string;
  title: string;
  employee: string;
};

export function LeaveView() {
  const router = useRouter();
  const params = useSearchParams();

  const tab = params.get("tab") ?? "mine";
  const [dialog, setDialog] = React.useState<"leave" | "remote" | null>(
    params.get("new") === "leave"
      ? "leave"
      : params.get("new") === "remote"
        ? "remote"
        : null,
  );
  const [reviewing, setReviewing] = React.useState<ReviewTarget | null>(null);

  const myLeave = useQuery(api.leave.listLeave, { mineOnly: true });
  const myRemote = useQuery(api.leave.listRemote, { mineOnly: true });
  const pendingLeave = useQuery(api.leave.listLeave, { status: "pending" });
  const pendingRemote = useQuery(api.leave.listRemote, { status: "pending" });
  const balance = useQuery(api.leave.balance, {});
  const pendingCount = useQuery(api.leave.pendingApprovalCount) ?? 0;

  const cancelLeave = useMutation(api.leave.cancelLeave);
  const cancelRemote = useMutation(api.leave.cancelRemote);

  function setTab(value: string) {
    const next = new URLSearchParams(params.toString());
    if (value === "mine") next.delete("tab");
    else next.set("tab", value);
    next.delete("new");
    router.replace(`/leave?${next.toString()}`, { scroll: false });
  }

  async function withdraw(kind: "leave" | "remote", id: string) {
    try {
      if (kind === "leave") {
        await cancelLeave({ requestId: id as Id<"leaveRequests"> });
      } else {
        await cancelRemote({ requestId: id as Id<"remoteWorkRequests"> });
      }
      toast.success("Request withdrawn");
    } catch (error) {
      toast.error(messageFrom(error, "Could not withdraw the request."));
    }
  }

  const approvals = React.useMemo(() => {
    const leave = (pendingLeave ?? [])
      .filter((request) => request.canReview)
      .map((request) => ({ kind: "leave" as const, request }));
    const remote = (pendingRemote ?? [])
      .filter((request) => request.canReview)
      .map((request) => ({ kind: "remote" as const, request }));
    return [...leave, ...remote].sort(
      (a, b) => a.request._creationTime - b.request._creationTime,
    );
  }, [pendingLeave, pendingRemote]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Leave & Remote Work"
        description="Request time off or remote days, and track where each request stands."
        actions={
          <>
            <Button
              variant="secondary"
              icon={<Home />}
              onClick={() => setDialog("remote")}
            >
              Remote work
            </Button>
            <Button
              variant="primary"
              icon={<Plus />}
              onClick={() => setDialog("leave")}
            >
              Request leave
            </Button>
          </>
        }
      />

      {/* Balances */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Leave balance</CardTitle>
            <p className="mt-0.5 text-meta text-fg-subtle">
              Entitlement for {new Date().getFullYear()}
            </p>
          </div>
        </CardHeader>
        <CardContent>
          {balance === undefined ? (
            <Skeleton className="h-24" />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {balance
                .filter((entry) => entry.entitled > 0)
                .map((entry) => {
                  const used = entry.used + entry.pending;
                  const pct = entry.entitled > 0 ? (used / entry.entitled) * 100 : 0;
                  return (
                    <div key={entry.leaveType}>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-meta text-fg-muted">
                          {entry.label}
                        </span>
                        <span className="shrink-0 text-meta tabular text-fg">
                          {entry.entitled - used}
                          <span className="text-fg-subtle">/{entry.entitled}</span>
                        </span>
                      </div>
                      <ProgressBar
                        value={pct}
                        size="sm"
                        className="mt-2"
                        tone={pct > 85 ? "bad" : pct > 60 ? "brand" : "good"}
                      />
                      {entry.pending > 0 && (
                        <p className="mt-1 text-eyebrow text-fg-subtle">
                          {entry.pending} pending approval
                        </p>
                      )}
                    </div>
                  );
                })}
            </div>
          )}
        </CardContent>
      </Card>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="mine">My leave</TabsTrigger>
          <TabsTrigger value="remote">Remote work</TabsTrigger>
          <PermissionGate anyOf={["leave.review.team", "leave.review.all"]}>
            <TabsTrigger value="approvals">
              Approvals
              {pendingCount > 0 && (
                <span className="rounded-full bg-brand-500 px-1.5 text-eyebrow font-medium text-fg-inverse">
                  {pendingCount}
                </span>
              )}
            </TabsTrigger>
          </PermissionGate>
        </TabsList>

        <TabsContent value="mine" className="pt-4">
          <RequestList
            loading={myLeave === undefined}
            emptyIcon={<CalendarDays />}
            emptyTitle="No leave requests yet"
            emptyDescription="Request time off and it will appear here with its status."
            items={(myLeave ?? []).map((request) => ({
              id: request._id,
              title: LEAVE_TYPE_META[request.leaveType as LeaveType].label,
              detail: `${formatDate(request.startDate)} – ${formatDate(request.endDate)} · ${request.days} ${pluralize(request.days, "working day")}`,
              reason: request.reason,
              status: request.status,
              reviewNote: request.reviewNote,
              reviewer: request.reviewer?.name ?? null,
              createdAt: request._creationTime,
              canWithdraw: request.status === "pending",
              onWithdraw: () => void withdraw("leave", request._id),
            }))}
          />
        </TabsContent>

        <TabsContent value="remote" className="pt-4">
          <RequestList
            loading={myRemote === undefined}
            emptyIcon={<Home />}
            emptyTitle="No remote work requests yet"
            emptyDescription="Request remote days and track approvals here."
            items={(myRemote ?? []).map((request) => ({
              id: request._id,
              title: `Remote — ${WORK_LOCATION_LABELS[request.workLocation as WorkLocation]}`,
              detail: `${formatDate(request.startDate)} – ${formatDate(request.endDate)} · ${request.days} ${pluralize(request.days, "day")}`,
              reason: request.reason,
              status: request.status,
              reviewNote: request.reviewNote,
              reviewer: request.reviewer?.name ?? null,
              createdAt: request._creationTime,
              canWithdraw: request.status === "pending",
              onWithdraw: () => void withdraw("remote", request._id),
            }))}
          />
        </TabsContent>

        <TabsContent value="approvals" className="pt-4">
          {pendingLeave === undefined || pendingRemote === undefined ? (
            <Skeleton className="h-48" />
          ) : approvals.length === 0 ? (
            <Card>
              <EmptyState
                icon={<Inbox />}
                title="Nothing waiting for your approval"
                description="Requests from your team will appear here as they are submitted."
              />
            </Card>
          ) : (
            <div className="space-y-2">
              {approvals.map(({ kind, request }) => (
                <Card key={request._id}>
                  <CardContent className="flex flex-col gap-3 py-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="flex min-w-0 gap-3">
                      <Avatar
                        name={request.employee?.name ?? "Unknown"}
                        src={request.employee?.avatarUrl}
                        size="md"
                      />
                      <div className="min-w-0">
                        <p className="text-body text-fg">
                          {request.employee?.name}{" "}
                          <span className="text-fg-muted">
                            requested{" "}
                            {kind === "leave"
                              ? LEAVE_TYPE_META[
                                  (request as { leaveType: LeaveType }).leaveType
                                ].label.toLowerCase()
                              : "remote work"}
                          </span>
                        </p>
                        <p className="mt-0.5 text-meta text-fg-muted">
                          {formatDate(request.startDate)} –{" "}
                          {formatDate(request.endDate)} · {request.days}{" "}
                          {pluralize(request.days, "day")}
                        </p>
                        <p className="mt-1.5 text-meta italic leading-relaxed text-fg-subtle">
                          &ldquo;{request.reason}&rdquo;
                        </p>
                        <p className="mt-1.5 text-eyebrow text-fg-subtle">
                          Submitted {formatAgo(request._creationTime)}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={<MessageSquareWarning />}
                        onClick={() =>
                          setReviewing({
                            kind,
                            id: request._id,
                            title: "Request changes",
                            employee: request.employee?.name ?? "",
                          })
                        }
                      >
                        Changes
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        icon={<X />}
                        onClick={() =>
                          setReviewing({
                            kind,
                            id: request._id,
                            title: "Reject request",
                            employee: request.employee?.name ?? "",
                          })
                        }
                      >
                        Reject
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        icon={<Check />}
                        onClick={() =>
                          setReviewing({
                            kind,
                            id: request._id,
                            title: "Approve request",
                            employee: request.employee?.name ?? "",
                          })
                        }
                      >
                        Approve
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <LeaveRequestDialog
        mode={dialog}
        onOpenChange={(open) => !open && setDialog(null)}
      />
      <ReviewDialog target={reviewing} onClose={() => setReviewing(null)} />
    </div>
  );
}

function RequestList({
  items,
  loading,
  emptyIcon,
  emptyTitle,
  emptyDescription,
}: {
  items: {
    id: string;
    title: string;
    detail: string;
    reason: string;
    status: string;
    reviewNote?: string;
    reviewer: string | null;
    createdAt: number;
    canWithdraw: boolean;
    onWithdraw: () => void;
  }[];
  loading: boolean;
  emptyIcon: React.ReactNode;
  emptyTitle: string;
  emptyDescription: string;
}) {
  if (loading) return <Skeleton className="h-48" />;

  if (items.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={emptyIcon}
          title={emptyTitle}
          description={emptyDescription}
        />
      </Card>
    );
  }

  return (
    <div className="space-y-2">
      {items.map((item) => (
        <Card key={item.id}>
          <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-body text-fg">{item.title}</p>
                <RequestStatusBadge
                  status={item.status as "pending" | "approved" | "rejected" | "changes_requested" | "cancelled"}
                />
              </div>
              <p className="mt-1 text-meta text-fg-muted">{item.detail}</p>
              <p className="mt-1.5 text-meta italic leading-relaxed text-fg-subtle">
                &ldquo;{item.reason}&rdquo;
              </p>
              {item.reviewNote && (
                <p
                  className={cn(
                    "mt-2 rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-meta",
                    item.status === "rejected"
                      ? "border-bad/25 bg-bad/[0.06] text-fg-muted"
                      : "border-line-subtle bg-inset text-fg-muted",
                  )}
                >
                  <span className="text-fg">{item.reviewer}:</span>{" "}
                  {item.reviewNote}
                </p>
              )}
              <p className="mt-1.5 text-eyebrow text-fg-subtle">
                Submitted {formatAgo(item.createdAt)}
              </p>
            </div>

            {item.canWithdraw && (
              <Button
                variant="ghost"
                size="sm"
                className="shrink-0"
                onClick={item.onWithdraw}
              >
                Withdraw
              </Button>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
