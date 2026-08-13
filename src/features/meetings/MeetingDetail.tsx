"use client";

import * as React from "react";
import { useQuery, useMutation } from "convex/react";
import { toast } from "sonner";
import {
  Users,
  MapPin,
  Plus,
  X,
  ListChecks,
  UserX,
  FileText,
  ArrowUpRight,
  Ban,
} from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { cn } from "@/lib/cn";
import { formatDateTime, formatDate, formatTime } from "@/lib/format";
import { PageHeader } from "@/components/shell/Topbar";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Textarea, Field } from "@/components/ui/Input";
import { SimpleSelect } from "@/components/ui/Select";
import { Checkbox } from "@/components/ui/Toggle";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Skeleton, EmptyState, Separator } from "@/components/ui/Feedback";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { StatItem } from "@/components/patterns/StatCard";
import { MeetingStatusBadge } from "@/components/patterns/StatusBadge";
import { messageFrom } from "@/features/dashboard/CheckInWidget";
import { ACTION_ITEM_STATUSES, type ActionItemStatus } from "@convex/lib/domain";

const ACTION_STATUS_LABELS: Record<ActionItemStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  done: "Done",
};

type DraftAction = {
  id: string;
  description: string;
  assigneeId: string;
  dueDate: string;
};

export function MeetingDetail({ meetingId }: { meetingId: string }) {
  const meeting = useQuery(api.meetings.get, {
    meetingId: meetingId as Id<"meetings">,
  });
  const recordMinutes = useMutation(api.meetings.recordMinutes);
  const setActionStatus = useMutation(api.meetings.setActionItemStatus);
  const convertToTask = useMutation(api.meetings.convertActionItemToTask);
  const cancelMeeting = useMutation(api.meetings.cancel);

  const [editing, setEditing] = React.useState(false);
  const [notes, setNotes] = React.useState("");
  const [decisions, setDecisions] = React.useState<string[]>([""]);
  const [attendees, setAttendees] = React.useState<Set<string>>(new Set());
  const [actions, setActions] = React.useState<DraftAction[]>([]);
  const [saving, setSaving] = React.useState(false);
  const [cancelOpen, setCancelOpen] = React.useState(false);

  /**
   * Seeds the editor from whatever has already been recorded.
   *
   * Called from the button that opens the editor rather than from an effect
   * watching `editing` — an effect would also re-seed (and so discard what the
   * user had typed) every time the live meeting query pushed an update.
   */
  function startEditing() {
    if (!meeting) return;
    setNotes(meeting.notes ?? "");
    setDecisions(meeting.decisions?.length ? meeting.decisions : [""]);
    setAttendees(
      new Set(
        meeting.attendeeIds?.map(String) ?? meeting.participantIds.map(String),
      ),
    );
    setEditing(true);
  }

  if (meeting === undefined) {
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

  if (meeting === null) {
    return (
      <EmptyState
        icon={<Users />}
        title="Meeting not found"
        description="It may have been removed."
        action={{ label: "Back to meetings", href: "/meetings" }}
      />
    );
  }

  async function save() {
    setSaving(true);
    try {
      await recordMinutes({
        meetingId: meeting!._id,
        notes,
        decisions: decisions.filter((d) => d.trim()),
        attendeeIds: Array.from(attendees) as Id<"employees">[],
        actionItems: actions
          .filter((action) => action.description.trim())
          .map((action) => ({
            description: action.description,
            assigneeId: action.assigneeId
              ? (action.assigneeId as Id<"employees">)
              : undefined,
            dueDate: action.dueDate
              ? new Date(`${action.dueDate}T17:00:00`).getTime()
              : undefined,
          })),
        markCompleted: true,
      });
      toast.success("Minutes published — everyone invited has been notified");
      setEditing(false);
      setActions([]);
    } catch (error) {
      toast.error(messageFrom(error, "Could not save the minutes."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={meeting.title}
        breadcrumb={[{ label: "Meetings", href: "/meetings" }, { label: "Detail" }]}
        actions={
          <>
            <MeetingStatusBadge status={meeting.status} size="md" />
            {meeting.canEdit && meeting.status === "scheduled" && (
              <Button
                variant="ghost"
                icon={<Ban />}
                onClick={() => setCancelOpen(true)}
              >
                Cancel
              </Button>
            )}
            {meeting.canEdit && meeting.status !== "cancelled" && !editing && (
              <Button
                variant="primary"
                icon={<FileText />}
                onClick={startEditing}
              >
                {meeting.notes ? "Edit minutes" : "Record minutes"}
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {meeting.agenda && meeting.agenda.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Agenda</CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <ol className="space-y-2">
                  {meeting.agenda.map((item, index) => (
                    <li key={index} className="flex gap-3">
                      <span className="w-4 shrink-0 text-meta tabular text-fg-subtle">
                        {index + 1}.
                      </span>
                      <span className="text-body text-fg-muted">{item}</span>
                    </li>
                  ))}
                </ol>
              </CardContent>
            </Card>
          )}

          {editing ? (
            <Card className="border-brand-500/25">
              <CardHeader>
                <CardTitle>Record minutes</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pt-0">
                <Field label="Minutes" htmlFor="meeting-notes" required>
                  <Textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={9}
                    placeholder="What was discussed?"
                  />
                </Field>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-label font-medium text-fg-muted">
                      Decisions
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      icon={<Plus />}
                      onClick={() => setDecisions((c) => [...c, ""])}
                    >
                      Add
                    </Button>
                  </div>
                  <div className="space-y-2">
                    {decisions.map((decision, index) => (
                      <div key={index} className="flex gap-2">
                        <Input
                          value={decision}
                          onChange={(e) =>
                            setDecisions((c) =>
                              c.map((d, i) => (i === index ? e.target.value : d)),
                            )
                          }
                          placeholder="A decision that was made"
                          aria-label={`Decision ${index + 1}`}
                        />
                        {decisions.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() =>
                              setDecisions((c) => c.filter((_, i) => i !== index))
                            }
                            aria-label="Remove decision"
                          >
                            <X />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-label font-medium text-fg-muted">
                      New action items
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      icon={<Plus />}
                      onClick={() =>
                        setActions((c) => [
                          ...c,
                          {
                            id: `a${c.length}-${Date.now()}`,
                            description: "",
                            assigneeId: "",
                            dueDate: "",
                          },
                        ])
                      }
                    >
                      Add
                    </Button>
                  </div>
                  {actions.length === 0 ? (
                    <p className="rounded-[var(--radius-sm)] border border-dashed border-line-subtle px-3 py-3 text-center text-meta text-fg-subtle">
                      No new action items.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {actions.map((action) => (
                        <div
                          key={action.id}
                          className="space-y-2 rounded-[var(--radius-sm)] border border-line-subtle bg-inset p-3"
                        >
                          <div className="flex gap-2">
                            <Input
                              value={action.description}
                              onChange={(e) =>
                                setActions((c) =>
                                  c.map((a) =>
                                    a.id === action.id
                                      ? { ...a, description: e.target.value }
                                      : a,
                                  ),
                                )
                              }
                              placeholder="What needs to happen?"
                              aria-label="Action item"
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                setActions((c) =>
                                  c.filter((a) => a.id !== action.id),
                                )
                              }
                              aria-label="Remove action item"
                            >
                              <X />
                            </Button>
                          </div>
                          <div className="grid gap-2 sm:grid-cols-2">
                            <SimpleSelect
                              size="sm"
                              value={action.assigneeId}
                              onValueChange={(value) =>
                                setActions((c) =>
                                  c.map((a) =>
                                    a.id === action.id
                                      ? { ...a, assigneeId: value }
                                      : a,
                                  ),
                                )
                              }
                              aria-label="Assignee"
                              placeholder="Assign to…"
                              options={meeting.participants.map((person) => ({
                                value: person._id as string,
                                label: person.name,
                              }))}
                            />
                            <Input
                              type="date"
                              value={action.dueDate}
                              onChange={(e) =>
                                setActions((c) =>
                                  c.map((a) =>
                                    a.id === action.id
                                      ? { ...a, dueDate: e.target.value }
                                      : a,
                                  ),
                                )
                              }
                              className="h-8 text-meta"
                              aria-label="Due date"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <p className="mb-2 text-label font-medium text-fg-muted">
                    Who attended
                  </p>
                  <div className="space-y-1 rounded-[var(--radius-sm)] border border-line-subtle bg-inset p-2">
                    {meeting.participants.map((person) => (
                      <label
                        key={person._id}
                        className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-2 py-1.5 transition-colors hover:bg-white/[0.04]"
                      >
                        <Checkbox
                          checked={attendees.has(String(person._id))}
                          onCheckedChange={() =>
                            setAttendees((current) => {
                              const next = new Set(current);
                              const key = String(person._id);
                              if (next.has(key)) next.delete(key);
                              else next.add(key);
                              return next;
                            })
                          }
                        />
                        <Avatar name={person.name} src={person.avatarUrl} size="xs" />
                        <span className="text-meta text-fg-muted">{person.name}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end gap-2 border-t border-line-subtle pt-3">
                  <Button
                    variant="ghost"
                    onClick={() => setEditing(false)}
                    disabled={saving}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    loading={saving}
                    onClick={() => void save()}
                    disabled={!notes.trim()}
                  >
                    Publish minutes
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <>
              <Card>
                <CardHeader>
                  <CardTitle>Minutes</CardTitle>
                  {meeting.minutesRecordedByName && (
                    <span className="text-eyebrow text-fg-subtle">
                      Recorded by {meeting.minutesRecordedByName}
                      {meeting.minutesRecordedAt
                        ? ` · ${formatDate(meeting.minutesRecordedAt)}`
                        : ""}
                    </span>
                  )}
                </CardHeader>
                <CardContent className="pt-0">
                  {meeting.notes ? (
                    <p className="whitespace-pre-wrap text-body leading-relaxed text-fg-muted">
                      {meeting.notes}
                    </p>
                  ) : (
                    <p className="py-4 text-center text-meta text-fg-subtle">
                      No minutes have been recorded yet.
                    </p>
                  )}

                  {meeting.decisions && meeting.decisions.length > 0 && (
                    <>
                      <Separator className="my-4" />
                      <h3 className="mb-2 text-eyebrow uppercase text-fg-subtle">
                        Decisions
                      </h3>
                      <ul className="space-y-2">
                        {meeting.decisions.map((decision, index) => (
                          <li key={index} className="flex gap-2.5">
                            <span
                              className="mt-1.5 size-1.5 shrink-0 rounded-full bg-good"
                              aria-hidden
                            />
                            <span className="text-body text-fg-muted">
                              {decision}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </CardContent>
              </Card>

              {meeting.actionItems.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <ListChecks className="size-4 text-fg-subtle" />
                      Action items ({meeting.actionItems.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <ul className="divide-y divide-line-subtle">
                      {meeting.actionItems.map((item) => (
                        <li key={item._id} className="flex flex-wrap items-start gap-3 py-3">
                          <div className="min-w-0 flex-1">
                            <p
                              className={cn(
                                "text-meta",
                                item.status === "done"
                                  ? "text-fg-subtle line-through"
                                  : "text-fg",
                              )}
                            >
                              {item.description}
                            </p>
                            <p className="mt-0.5 text-eyebrow text-fg-subtle">
                              {item.assignee?.name ?? "Unassigned"}
                              {item.dueDate ? ` · due ${formatDate(item.dueDate)}` : ""}
                              {item.linkedTaskId ? " · tracked as a task" : ""}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            {!item.linkedTaskId && item.status !== "done" && (
                              <Button
                                variant="ghost"
                                size="sm"
                                icon={<ArrowUpRight />}
                                onClick={async () => {
                                  try {
                                    await convertToTask({ actionItemId: item._id });
                                    toast.success("Converted to a task");
                                  } catch (error) {
                                    toast.error(
                                      messageFrom(error, "Could not convert."),
                                    );
                                  }
                                }}
                              >
                                To task
                              </Button>
                            )}
                            <SimpleSelect<ActionItemStatus>
                              size="sm"
                              className="w-auto min-w-[8rem]"
                              aria-label="Action item status"
                              value={item.status}
                              onValueChange={async (status) => {
                                try {
                                  await setActionStatus({
                                    actionItemId: item._id,
                                    status,
                                  });
                                } catch (error) {
                                  toast.error(
                                    messageFrom(error, "Could not update."),
                                  );
                                }
                              }}
                              options={ACTION_ITEM_STATUSES.map((status) => ({
                                value: status,
                                label: ACTION_STATUS_LABELS[status],
                              }))}
                            />
                          </div>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <dl className="space-y-4">
                <StatItem label="When" value={formatDateTime(meeting.startAt)} />
                <StatItem
                  label="Duration"
                  value={`${formatTime(meeting.startAt)} – ${formatTime(meeting.endAt)}`}
                />
                {meeting.location && (
                  <StatItem
                    label="Location"
                    value={
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="size-3.5 text-fg-subtle" />
                        {meeting.location}
                      </span>
                    }
                  />
                )}
                <StatItem
                  label="Organiser"
                  value={meeting.organizer?.name ?? "—"}
                />
                {meeting.departmentName && (
                  <StatItem label="Department" value={meeting.departmentName} />
                )}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                Participants ({meeting.participants.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <ul className="space-y-2">
                {meeting.participants.map((person) => {
                  const attended =
                    meeting.attendeeIds?.some((id) => id === person._id) ?? null;
                  return (
                    <li key={person._id} className="flex items-center gap-2.5">
                      <Avatar name={person.name} src={person.avatarUrl} size="xs" />
                      <span className="min-w-0 flex-1 truncate text-meta text-fg-muted">
                        {person.name}
                      </span>
                      {attended === false && (
                        <Badge tone="idle" size="sm">
                          Absent
                        </Badge>
                      )}
                    </li>
                  );
                })}
              </ul>

              {meeting.absentees.length > 0 && (
                <p className="mt-3 flex items-start gap-2 border-t border-line-subtle pt-3 text-eyebrow leading-relaxed text-fg-subtle">
                  <UserX className="mt-0.5 size-3 shrink-0" />
                  {meeting.absentees.length} invited{" "}
                  {meeting.absentees.length === 1 ? "person" : "people"} did not
                  attend — the minutes above are their record of what was decided.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="Cancel this meeting?"
        description="Everyone invited will be notified that it is cancelled."
        confirmLabel="Cancel meeting"
        onConfirm={async () => {
          try {
            await cancelMeeting({ meetingId: meeting._id });
            toast.success("Meeting cancelled");
            setCancelOpen(false);
          } catch (error) {
            toast.error(messageFrom(error, "Could not cancel the meeting."));
          }
        }}
      />
    </div>
  );
}
