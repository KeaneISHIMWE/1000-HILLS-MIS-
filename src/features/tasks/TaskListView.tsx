"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckSquare, Paperclip, MessageSquare } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/Feedback";
import { ProgressBar } from "@/components/ui/Progress";
import {
  TaskStatusBadge,
  PriorityBadge,
  DueBadge,
} from "@/components/patterns/StatusBadge";
import { dueState, formatDate } from "@/lib/format";
import { TASK_PRIORITY_META } from "@convex/lib/domain";
import type { TaskListItem } from "./types";

export function TaskListView({ tasks }: { tasks: TaskListItem[] | undefined }) {
  const router = useRouter();

  const columns = React.useMemo<Column<TaskListItem>[]>(
    () => [
      {
        id: "title",
        header: "Task",
        primary: true,
        sortable: true,
        sortValue: (task) => task.title.toLowerCase(),
        cell: (task) => (
          <div className="min-w-0">
            <p className="truncate font-medium text-fg">{task.title}</p>
            <div className="mt-1 flex items-center gap-2.5 text-eyebrow text-fg-subtle">
              {task.departmentName && <span>{task.departmentName}</span>}
              {task.attachmentCount > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Paperclip className="size-3" />
                  {task.attachmentCount}
                </span>
              )}
              {task.commentCount > 0 && (
                <span className="inline-flex items-center gap-1">
                  <MessageSquare className="size-3" />
                  {task.commentCount}
                </span>
              )}
            </div>
          </div>
        ),
      },
      {
        id: "assignee",
        header: "Assignee",
        hideBelow: "lg",
        sortable: true,
        sortValue: (task) => task.assignee?.name.toLowerCase() ?? "zzz",
        cell: (task) =>
          task.assignee ? (
            <div className="flex items-center gap-2">
              <Avatar
                name={task.assignee.name}
                src={task.assignee.avatarUrl}
                size="xs"
              />
              <span className="truncate text-meta text-fg-muted">
                {task.assignee.name}
              </span>
            </div>
          ) : (
            <span className="text-meta text-fg-subtle">Unassigned</span>
          ),
      },
      {
        id: "status",
        header: "Status",
        sortable: true,
        sortValue: (task) => task.status,
        cell: (task) => <TaskStatusBadge status={task.status} />,
      },
      {
        id: "priority",
        header: "Priority",
        hideBelow: "sm",
        sortable: true,
        // Sort by weight, not alphabetically — "urgent" before "low" is the
        // only ordering anyone means when they sort by priority.
        sortValue: (task) => -TASK_PRIORITY_META[task.priority].weight,
        cell: (task) => <PriorityBadge priority={task.priority} />,
      },
      {
        id: "progress",
        header: "Progress",
        hideBelow: "xl",
        width: "9rem",
        sortable: true,
        sortValue: (task) => task.progress,
        cell: (task) => (
          <ProgressBar
            value={task.progress}
            tone={task.status === "completed" ? "good" : "brand"}
            size="sm"
          />
        ),
      },
      {
        id: "due",
        header: "Due",
        align: "right",
        sortable: true,
        sortValue: (task) => task.dueDate ?? Number.MAX_SAFE_INTEGER,
        cell: (task) =>
          task.dueDate ? (
            <DueBadge state={dueState(task.dueDate, task.status === "completed")} />
          ) : (
            <span className="text-meta text-fg-subtle">—</span>
          ),
      },
      {
        id: "created",
        header: "Created",
        align: "right",
        hideBelow: "xl",
        hideInCards: true,
        sortable: true,
        sortValue: (task) => task._creationTime,
        cell: (task) => (
          <span className="text-meta text-fg-subtle">
            {formatDate(task._creationTime)}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <Card className="overflow-hidden">
      <DataTable
        data={tasks ?? []}
        columns={columns}
        getRowId={(task) => task._id}
        onRowClick={(task) => router.push(`/tasks/${task._id}`)}
        loading={tasks === undefined}
        responsive="cards"
        caption="Tasks"
        empty={
          <EmptyState
            icon={<CheckSquare />}
            title="No tasks match these filters"
            description="Adjust the filters above, or create a task to get started."
          />
        }
      />
    </Card>
  );
}
