"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { toast } from "sonner";
import {
  Paperclip,
  Send,
  Archive,
  Download,
  History,
  CheckSquare,
} from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { cn } from "@/lib/cn";
import {
  formatDate,
  formatDateTime,
  formatAgo,
  formatFileSize,
  dueState,
} from "@/lib/format";
import { toneText } from "@/lib/tone";
import { PageHeader } from "@/components/shell/Topbar";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Input";
import { SimpleSelect } from "@/components/ui/Select";
import { Avatar } from "@/components/ui/Avatar";
import { ProgressBar } from "@/components/ui/Progress";
import { Skeleton, EmptyState, Separator } from "@/components/ui/Feedback";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { StatItem } from "@/components/patterns/StatCard";
import {
  TaskStatusBadge,
  PriorityBadge,
  DueBadge,
} from "@/components/patterns/StatusBadge";
import { messageFrom } from "@/features/dashboard/CheckInWidget";
import {
  TASK_STATUSES,
  TASK_STATUS_META,
  TASK_PRIORITIES,
  TASK_PRIORITY_META,
  type TaskStatus,
  type TaskPriority,
} from "@convex/lib/domain";

export function TaskDetail({ taskId }: { taskId: string }) {
  const router = useRouter();
  const task = useQuery(api.tasks.get, { taskId: taskId as Id<"tasks"> });
  const employees = useQuery(api.employees.list, {});
  const updateTask = useMutation(api.tasks.update);
  const addComment = useMutation(api.tasks.addComment);
  const archiveTask = useMutation(api.tasks.archive);

  const [comment, setComment] = React.useState("");
  const [posting, setPosting] = React.useState(false);
  const [archiveOpen, setArchiveOpen] = React.useState(false);
  const [archiving, setArchiving] = React.useState(false);

  if (task === undefined) return <TaskDetailSkeleton />;

  if (task === null) {
    return (
      <EmptyState
        icon={<CheckSquare />}
        title="Task not found"
        description="It may have been archived, or you may not have access to it."
        action={{ label: "Back to tasks", href: "/tasks" }}
      />
    );
  }

  async function patch(fields: Parameters<typeof updateTask>[0]) {
    try {
      await updateTask(fields);
    } catch (error) {
      toast.error(messageFrom(error, "Could not update the task."));
    }
  }

  async function handleComment(event: React.FormEvent) {
    event.preventDefault();
    if (!comment.trim()) return;
    setPosting(true);
    try {
      await addComment({ taskId: task!._id, body: comment });
      setComment("");
    } catch (error) {
      toast.error(messageFrom(error, "Could not post the comment."));
    } finally {
      setPosting(false);
    }
  }

  async function handleArchive() {
    setArchiving(true);
    try {
      await archiveTask({ taskId: task!._id });
      toast.success("Task archived");
      router.push("/tasks");
    } catch (error) {
      toast.error(messageFrom(error, "Could not archive the task."));
      setArchiving(false);
    }
  }

  const due = task.dueDate
    ? dueState(task.dueDate, task.status === "completed")
    : null;

  return (
    <div className="space-y-5">
      <PageHeader
        title={task.title}
        breadcrumb={[{ label: "Tasks", href: "/tasks" }, { label: "Detail" }]}
        actions={
          task.canEdit ? (
            <>
              <Button
                variant="ghost"
                icon={<Archive />}
                onClick={() => setArchiveOpen(true)}
              >
                Archive
              </Button>
              <SimpleSelect<TaskStatus>
                value={task.status}
                onValueChange={(status) => void patch({ taskId: task._id, status })}
                aria-label="Task status"
                className="w-40"
                options={TASK_STATUSES.map((s) => ({
                  value: s,
                  label: TASK_STATUS_META[s].label,
                }))}
              />
            </>
          ) : null
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardContent className="space-y-4 pt-5">
              <div className="flex flex-wrap items-center gap-2">
                <TaskStatusBadge status={task.status} size="md" />
                <PriorityBadge priority={task.priority} size="md" />
                {due && <DueBadge state={due} size="md" />}
              </div>

              {task.description ? (
                <p className="whitespace-pre-wrap text-body leading-relaxed text-fg-muted">
                  {task.description}
                </p>
              ) : (
                <p className="text-body italic text-fg-subtle">
                  No description was added.
                </p>
              )}

              {task.canEdit && (
                <div className="space-y-2 border-t border-line-subtle pt-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-label text-fg-muted">Progress</span>
                    <span className="text-meta font-medium tabular text-fg">
                      {task.progress}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={task.progress}
                    onChange={(e) =>
                      void patch({
                        taskId: task._id,
                        progress: Number(e.target.value),
                      })
                    }
                    className={cn(
                      "h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/[0.08]",
                      "accent-[var(--color-brand-500)]",
                    )}
                    aria-label="Task progress"
                  />
                </div>
              )}
              {!task.canEdit && (
                <ProgressBar value={task.progress} label="Progress" showValue />
              )}
            </CardContent>
          </Card>

          {task.attachments.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Attachments</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 pt-0">
                {task.attachments.map((attachment) => (
                  <a
                    key={attachment.storageId}
                    href={attachment.url ?? "#"}
                    target="_blank"
                    rel="noreferrer"
                    className={cn(
                      "flex items-center gap-3 rounded-[var(--radius-sm)]",
                      "border border-line-subtle bg-inset px-3 py-2.5",
                      "transition-colors hover:border-line",
                    )}
                  >
                    <Paperclip className="size-4 shrink-0 text-fg-subtle" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-meta text-fg">{attachment.name}</p>
                      <p className="text-eyebrow text-fg-subtle">
                        {formatFileSize(attachment.size)}
                      </p>
                    </div>
                    <Download className="size-3.5 shrink-0 text-fg-subtle" />
                  </a>
                ))}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>
                Comments{" "}
                {task.comments.length > 0 && (
                  <span className="text-fg-subtle">({task.comments.length})</span>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-0">
              {task.comments.length === 0 ? (
                <p className="py-4 text-center text-meta text-fg-subtle">
                  No comments yet. Start the conversation below.
                </p>
              ) : (
                <ul className="space-y-4">
                  {task.comments.map((entry) => (
                    <li key={entry._id} className="flex gap-3">
                      <Avatar
                        name={entry.author?.name ?? "Unknown"}
                        src={entry.author?.avatarUrl}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2">
                          <span className="text-meta font-medium text-fg">
                            {entry.author?.name ?? "Unknown"}
                          </span>
                          <time
                            className="text-eyebrow text-fg-subtle"
                            dateTime={new Date(entry._creationTime).toISOString()}
                          >
                            {formatAgo(entry._creationTime)}
                          </time>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-meta leading-relaxed text-fg-muted">
                          {entry.body}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              <Separator />

              <form onSubmit={handleComment} className="space-y-2">
                <Textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Add a comment…"
                  rows={3}
                  aria-label="Add a comment"
                />
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    icon={<Send />}
                    loading={posting}
                    disabled={!comment.trim()}
                  >
                    Comment
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Side panel */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <dl className="space-y-4">
                <div>
                  <dt className="text-eyebrow uppercase text-fg-subtle">Assignee</dt>
                  <dd className="mt-1.5">
                    {task.canEdit ? (
                      <SimpleSelect
                        value={task.assigneeId ?? ""}
                        onValueChange={(value) =>
                          void patch({
                            taskId: task._id,
                            assigneeId: value as Id<"employees">,
                          })
                        }
                        size="sm"
                        aria-label="Assignee"
                        placeholder="Unassigned"
                        options={(employees ?? []).map((person) => ({
                          value: person._id as string,
                          label: person.name,
                        }))}
                      />
                    ) : task.assignee ? (
                      <div className="flex items-center gap-2">
                        <Avatar
                          name={task.assignee.name}
                          src={task.assignee.avatarUrl}
                          size="xs"
                        />
                        <span className="text-body text-fg">
                          {task.assignee.name}
                        </span>
                      </div>
                    ) : (
                      <span className="text-body text-fg-subtle">Unassigned</span>
                    )}
                  </dd>
                </div>

                <div>
                  <dt className="text-eyebrow uppercase text-fg-subtle">Priority</dt>
                  <dd className="mt-1.5">
                    {task.canEdit ? (
                      <SimpleSelect<TaskPriority>
                        value={task.priority}
                        onValueChange={(priority) =>
                          void patch({ taskId: task._id, priority })
                        }
                        size="sm"
                        aria-label="Priority"
                        options={TASK_PRIORITIES.map((p) => ({
                          value: p,
                          label: TASK_PRIORITY_META[p].label,
                        }))}
                      />
                    ) : (
                      <PriorityBadge priority={task.priority} />
                    )}
                  </dd>
                </div>

                <StatItem
                  label="Due date"
                  value={task.dueDate ? formatDate(task.dueDate) : "Not set"}
                  tone={due?.tone}
                />
                <StatItem
                  label="Department"
                  value={task.departmentName ?? "—"}
                />
                <StatItem
                  label="Created by"
                  value={task.creator?.name ?? "Unknown"}
                />
                <StatItem
                  label="Created"
                  value={formatDateTime(task._creationTime)}
                />
                {task.completedAt && (
                  <StatItem
                    label="Completed"
                    value={formatDateTime(task.completedAt)}
                    tone="good"
                  />
                )}
                {task.tags && task.tags.length > 0 && (
                  <div>
                    <dt className="text-eyebrow uppercase text-fg-subtle">Tags</dt>
                    <dd className="mt-1.5 flex flex-wrap gap-1.5">
                      {task.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border border-line-subtle bg-white/[0.04] px-2 py-0.5 text-eyebrow text-fg-muted"
                        >
                          {tag}
                        </span>
                      ))}
                    </dd>
                  </div>
                )}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="size-3.5 text-fg-subtle" />
                Activity
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <ol className="space-y-3">
                {task.activity.map((entry) => (
                  <li key={entry._id} className="flex gap-2.5">
                    <span
                      className="mt-1.5 size-1.5 shrink-0 rounded-full bg-line-strong"
                      aria-hidden
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-meta text-fg-muted">
                        <span className="text-fg">
                          {entry.actor?.name ?? "Someone"}
                        </span>{" "}
                        {describeActivity(entry.type)}
                        {entry.from && entry.to && (
                          <>
                            {" "}
                            from{" "}
                            <span className="text-fg-muted">{entry.from}</span> to{" "}
                            <span className={toneText.brand}>{entry.to}</span>
                          </>
                        )}
                      </p>
                      <time
                        className="text-eyebrow text-fg-subtle"
                        dateTime={new Date(entry._creationTime).toISOString()}
                      >
                        {formatAgo(entry._creationTime)}
                      </time>
                    </div>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>

          <p className="px-1 text-eyebrow text-fg-subtle">
            <Link href="/tasks" className="hover:text-fg-muted">
              ← Back to all tasks
            </Link>
          </p>
        </div>
      </div>

      <ConfirmDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        title="Archive this task?"
        description="It will be hidden from the task list but kept for reporting and the audit trail."
        confirmLabel="Archive task"
        loading={archiving}
        onConfirm={handleArchive}
      />
    </div>
  );
}

function describeActivity(type: string): string {
  switch (type) {
    case "created":
      return "created this task";
    case "status_changed":
      return "moved it";
    case "assigned":
      return "changed the assignee";
    case "priority_changed":
      return "changed priority";
    case "due_date_changed":
      return "changed the due date";
    case "progress_changed":
      return "updated progress";
    case "comment_added":
      return "commented";
    case "attachment_added":
      return "added an attachment";
    default:
      return "made a change";
  }
}

function TaskDetailSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-9 w-80" />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Skeleton className="h-52" />
          <Skeleton className="h-64" />
        </div>
        <div className="space-y-4">
          <Skeleton className="h-72" />
          <Skeleton className="h-40" />
        </div>
      </div>
    </div>
  );
}
