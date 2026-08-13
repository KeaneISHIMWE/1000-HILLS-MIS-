"use client";

import * as React from "react";
import { useQuery, useMutation } from "convex/react";
import { toast } from "sonner";
import { LifeBuoy, Send, Lock, AlertTriangle, Paperclip } from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { cn } from "@/lib/cn";
import { formatDateTime, formatAgo, formatFileSize } from "@/lib/format";
import { PageHeader } from "@/components/shell/Topbar";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Input";
import { SimpleSelect } from "@/components/ui/Select";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { ToggleField } from "@/components/ui/Toggle";
import { Skeleton, EmptyState, Separator } from "@/components/ui/Feedback";
import { StatItem } from "@/components/patterns/StatCard";
import { TicketStatusBadge, PriorityBadge } from "@/components/patterns/StatusBadge";
import { messageFrom } from "@/features/dashboard/CheckInWidget";
import {
  TICKET_STATUSES,
  TICKET_STATUS_META,
  TICKET_CATEGORY_LABELS,
  type TicketStatus,
  type TicketCategory,
} from "@convex/lib/domain";

export function TicketDetail({ ticketId }: { ticketId: string }) {
  const ticket = useQuery(api.tickets.get, {
    ticketId: ticketId as Id<"tickets">,
  });
  const employees = useQuery(api.employees.list, {});
  const reply = useMutation(api.tickets.reply);
  const assign = useMutation(api.tickets.assign);
  const setStatus = useMutation(api.tickets.setStatus);

  const [body, setBody] = React.useState("");
  const [internal, setInternal] = React.useState(false);
  const [posting, setPosting] = React.useState(false);

  if (ticket === undefined) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-9 w-80" />
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-96 lg:col-span-2" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  if (ticket === null) {
    return (
      <EmptyState
        icon={<LifeBuoy />}
        title="Enquiry not found"
        description="It may have been closed, or you may not have access to it."
        action={{ label: "Back to support", href: "/support" }}
      />
    );
  }

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!body.trim()) return;
    setPosting(true);
    try {
      await reply({ ticketId: ticket!._id, body, internal });
      setBody("");
      setInternal(false);
    } catch (error) {
      toast.error(messageFrom(error, "Could not post the reply."));
    } finally {
      setPosting(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={ticket.subject}
        breadcrumb={[
          { label: "Support", href: "/support" },
          { label: ticket.ticketNumber },
        ]}
        actions={
          <>
            <TicketStatusBadge status={ticket.status} size="md" />
            {ticket.canResolve && (
              <SimpleSelect<TicketStatus>
                value={ticket.status}
                onValueChange={async (status) => {
                  try {
                    await setStatus({ ticketId: ticket._id, status });
                    toast.success("Status updated");
                  } catch (error) {
                    toast.error(messageFrom(error, "Could not update status."));
                  }
                }}
                aria-label="Ticket status"
                className="w-40"
                options={TICKET_STATUSES.map((s) => ({
                  value: s,
                  label: TICKET_STATUS_META[s].label,
                }))}
              />
            )}
          </>
        }
      />

      {ticket.slaBreached && ticket.status !== "resolved" && ticket.status !== "closed" && (
        <Card className="border-bad/25 bg-bad/[0.05]">
          <CardContent className="flex items-center gap-3 py-3">
            <AlertTriangle className="size-4 shrink-0 text-bad" aria-hidden />
            <p className="text-meta text-fg">
              This enquiry is past its target first-response time.
            </p>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardContent className="pt-5">
              <div className="flex gap-3">
                <Avatar
                  name={ticket.requester?.name ?? "Unknown"}
                  src={ticket.requester?.avatarUrl}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="text-meta font-medium text-fg">
                      {ticket.requester?.name}
                    </span>
                    <time className="text-eyebrow text-fg-subtle">
                      {formatDateTime(ticket._creationTime)}
                    </time>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-body leading-relaxed text-fg-muted">
                    {ticket.description}
                  </p>

                  {ticket.attachments.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {ticket.attachments.map((attachment) => (
                        <a
                          key={attachment.storageId}
                          href={attachment.url ?? "#"}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-line-subtle bg-inset px-2.5 py-1.5 text-meta text-fg-muted transition-colors hover:border-line"
                        >
                          <Paperclip className="size-3.5" />
                          {attachment.name}
                          <span className="text-eyebrow text-fg-subtle">
                            {formatFileSize(attachment.size)}
                          </span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Conversation ({ticket.messages.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-0">
              {ticket.messages.length === 0 ? (
                <p className="py-4 text-center text-meta text-fg-subtle">
                  No replies yet.
                </p>
              ) : (
                <ul className="space-y-4">
                  {ticket.messages.map((message) => (
                    <li
                      key={message._id}
                      className={cn(
                        "flex gap-3 rounded-[var(--radius-sm)]",
                        // Internal notes are visually separated so nobody
                        // mistakes one for something the requester has read.
                        message.internal &&
                          "border border-wait/25 bg-wait/[0.05] p-3",
                      )}
                    >
                      <Avatar
                        name={message.author?.name ?? "Unknown"}
                        src={message.author?.avatarUrl}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="text-meta font-medium text-fg">
                            {message.author?.name ?? "Unknown"}
                          </span>
                          {message.internal && (
                            <Badge tone="wait" size="sm">
                              <Lock className="size-2.5" />
                              Internal note
                            </Badge>
                          )}
                          <time className="text-eyebrow text-fg-subtle">
                            {formatAgo(message._creationTime)}
                          </time>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-meta leading-relaxed text-fg-muted">
                          {message.body}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              <Separator />

              <form onSubmit={send} className="space-y-2.5">
                <Textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={4}
                  placeholder={
                    internal
                      ? "Internal note — the requester will not see this…"
                      : "Write a reply…"
                  }
                  aria-label="Reply"
                  className={cn(internal && "border-wait/40")}
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {ticket.canPostInternal ? (
                    <ToggleField
                      id="internal-note"
                      label="Internal note"
                      description="Visible only to the support team."
                      checked={internal}
                      onCheckedChange={setInternal}
                    />
                  ) : (
                    <span />
                  )}
                  <Button
                    type="submit"
                    variant="primary"
                    icon={<Send />}
                    loading={posting}
                    disabled={!body.trim()}
                  >
                    {internal ? "Add note" : "Send reply"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <dl className="space-y-4">
                <StatItem
                  label="Reference"
                  value={
                    <span className="font-mono">{ticket.ticketNumber}</span>
                  }
                />
                <StatItem
                  label="Category"
                  value={TICKET_CATEGORY_LABELS[ticket.category as TicketCategory]}
                />
                <div>
                  <dt className="text-eyebrow uppercase text-fg-subtle">
                    Priority
                  </dt>
                  <dd className="mt-1.5">
                    <PriorityBadge priority={ticket.priority} />
                  </dd>
                </div>
                <StatItem
                  label="Raised by"
                  value={ticket.requester?.name ?? "—"}
                />
                <div>
                  <dt className="text-eyebrow uppercase text-fg-subtle">
                    Assigned to
                  </dt>
                  <dd className="mt-1.5">
                    {ticket.canAssign ? (
                      <SimpleSelect
                        size="sm"
                        value={ticket.assigneeId ?? ""}
                        onValueChange={async (value) => {
                          try {
                            await assign({
                              ticketId: ticket._id,
                              assigneeId: value as Id<"employees">,
                            });
                            toast.success("Assigned");
                          } catch (error) {
                            toast.error(messageFrom(error, "Could not assign."));
                          }
                        }}
                        aria-label="Assignee"
                        placeholder="Unassigned"
                        options={(employees ?? []).map((person) => ({
                          value: person._id as string,
                          label: person.name,
                        }))}
                      />
                    ) : (
                      <span className="text-body text-fg">
                        {ticket.assignee?.name ?? "Unassigned"}
                      </span>
                    )}
                  </dd>
                </div>
                <StatItem
                  label="Raised"
                  value={formatDateTime(ticket._creationTime)}
                />
                {ticket.firstResponseAt && (
                  <StatItem
                    label="First response"
                    value={formatDateTime(ticket.firstResponseAt)}
                    tone="good"
                  />
                )}
                {ticket.resolvedAt && (
                  <StatItem
                    label="Resolved"
                    value={formatDateTime(ticket.resolvedAt)}
                    tone="good"
                  />
                )}
              </dl>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
