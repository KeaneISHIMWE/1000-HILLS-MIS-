"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  useDroppable,
  useDraggable,
  closestCorners,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { Paperclip, MessageSquare, GripVertical } from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { cn } from "@/lib/cn";
import { dueState } from "@/lib/format";
import { toneBg } from "@/lib/tone";
import { Avatar } from "@/components/ui/Avatar";
import { Skeleton } from "@/components/ui/Feedback";
import { ProgressBar } from "@/components/ui/Progress";
import { PriorityBadge, DueBadge } from "@/components/patterns/StatusBadge";
import { messageFrom } from "@/features/dashboard/CheckInWidget";
import { TASK_STATUSES, TASK_STATUS_META, type TaskStatus } from "@convex/lib/domain";
import type { TaskListItem } from "./types";

/**
 * Kanban board.
 *
 * Drag is dnd-kit with both pointer and keyboard sensors, so a column can be
 * changed without a mouse — a board that only works by dragging excludes anyone
 * using a keyboard, and a status field is exactly the kind of thing people
 * change dozens of times a day.
 *
 * The move is applied optimistically: the card lands in the new column
 * immediately and only reverts if the server refuses.
 */
export function TaskKanban({ tasks }: { tasks: TaskListItem[] | undefined }) {
  const setStatus = useMutation(api.tasks.setStatus);
  const [dragging, setDragging] = React.useState<TaskListItem | null>(null);
  const [optimistic, setOptimistic] = React.useState<
    Record<string, TaskStatus>
  >({});

  const sensors = useSensors(
    // A small activation distance keeps a click on the card from being read as
    // a drag, so cards stay clickable links.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const withOptimistic = React.useMemo(
    () =>
      tasks?.map((task) =>
        optimistic[task._id] ? { ...task, status: optimistic[task._id] } : task,
      ),
    [tasks, optimistic],
  );

  const columns = React.useMemo(() => {
    const grouped: Record<TaskStatus, TaskListItem[]> = {
      todo: [],
      in_progress: [],
      review: [],
      completed: [],
    };
    for (const task of withOptimistic ?? []) grouped[task.status].push(task);
    return grouped;
  }, [withOptimistic]);

  function handleDragStart(event: DragStartEvent) {
    const task = withOptimistic?.find((t) => t._id === event.active.id);
    setDragging(task ?? null);
  }

  async function handleDragEnd(event: DragEndEvent) {
    setDragging(null);
    const { active, over } = event;
    if (!over) return;

    const taskId = active.id as Id<"tasks">;
    const target = over.id as TaskStatus;
    const task = withOptimistic?.find((t) => t._id === taskId);
    if (!task || task.status === target) return;

    setOptimistic((current) => ({ ...current, [taskId]: target }));

    try {
      await setStatus({ taskId, status: target });
      // The server result arrives through the live query; drop the local
      // override so the two never disagree.
      setOptimistic((current) => {
        const next = { ...current };
        delete next[taskId];
        return next;
      });
    } catch (error) {
      setOptimistic((current) => {
        const next = { ...current };
        delete next[taskId];
        return next;
      });
      toast.error(messageFrom(error, "Could not move that task."));
    }
  }

  if (tasks === undefined) {
    return (
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {TASK_STATUSES.map((status) => (
          <Skeleton key={status} className="h-72" />
        ))}
      </div>
    );
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setDragging(null)}
    >
      {/* Horizontal scroll-snap below xl so the board stays usable on a phone
          rather than crushing four columns into the width. */}
      <div
        className={cn(
          "flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2",
          "xl:grid xl:grid-cols-4 xl:overflow-visible",
        )}
      >
        {TASK_STATUSES.map((status) => (
          <KanbanColumn
            key={status}
            status={status}
            tasks={columns[status]}
            isDragging={dragging !== null}
          />
        ))}
      </div>

      <DragOverlay dropAnimation={{ duration: 160, easing: "cubic-bezier(.2,.8,.2,1)" }}>
        {dragging && <KanbanCard task={dragging} overlay />}
      </DragOverlay>
    </DndContext>
  );
}

function KanbanColumn({
  status,
  tasks,
  isDragging,
}: {
  status: TaskStatus;
  tasks: TaskListItem[];
  isDragging: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const meta = TASK_STATUS_META[status];

  return (
    <section
      ref={setNodeRef}
      aria-label={`${meta.label} — ${tasks.length} tasks`}
      className={cn(
        "flex min-w-[17rem] shrink-0 snap-start flex-col rounded-[var(--radius-lg)]",
        "border bg-surface/60 xl:min-w-0",
        isOver
          ? "border-line-brand bg-brand-500/[0.04]"
          : "border-line-subtle",
        isDragging && !isOver && "opacity-70",
        "transition-colors duration-[var(--dur-fast)]",
      )}
    >
      <header className="flex items-center gap-2 border-b border-line-subtle px-3 py-2.5">
        <span className={cn("size-1.5 rounded-full", toneBg[meta.tone])} aria-hidden />
        <h3 className="text-label font-medium text-fg">{meta.label}</h3>
        <span className="ml-auto text-meta tabular text-fg-subtle">
          {tasks.length}
        </span>
      </header>

      <div className="flex-1 space-y-2 p-2">
        {tasks.length === 0 ? (
          <p className="px-2 py-8 text-center text-meta text-fg-subtle">
            {isDragging ? "Drop here" : "Nothing here"}
          </p>
        ) : (
          tasks.map((task) => <KanbanCard key={task._id} task={task} />)
        )}
      </div>
    </section>
  );
}

function KanbanCard({
  task,
  overlay = false,
}: {
  task: TaskListItem;
  overlay?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task._id,
  });

  const due = task.dueDate ? dueState(task.dueDate, task.status === "completed") : null;

  return (
    <article
      ref={overlay ? undefined : setNodeRef}
      style={overlay ? undefined : { transform: CSS.Translate.toString(transform) }}
      className={cn(
        "lit-edge group rounded-[var(--radius-md)] border border-line-subtle",
        "bg-elevated p-3 shadow-[var(--elev-1)]",
        "transition-[border-color,box-shadow] duration-[var(--dur-fast)]",
        "hover:border-line",
        isDragging && !overlay && "opacity-40",
        overlay && "rotate-1 border-line-brand shadow-[var(--elev-3)]",
      )}
    >
      <div className="flex items-start gap-2">
        {/* The whole card is not the drag handle — that would make the title
            unclickable. The grip is, and it carries the keyboard listeners. */}
        <button
          type="button"
          ref={overlay ? undefined : undefined}
          className={cn(
            "-ml-1 mt-0.5 cursor-grab touch-none rounded p-0.5 text-fg-subtle",
            "opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100",
            "active:cursor-grabbing",
          )}
          aria-label={`Move ${task.title}`}
          {...(overlay ? {} : listeners)}
          {...(overlay ? {} : attributes)}
        >
          <GripVertical className="size-3.5" />
        </button>

        <Link
          href={`/tasks/${task._id}`}
          className="min-w-0 flex-1 text-body leading-snug text-fg hover:text-brand-400"
        >
          {task.title}
        </Link>
      </div>

      {task.status !== "todo" && task.status !== "completed" && (
        <ProgressBar
          value={task.progress}
          tone="brand"
          size="sm"
          className="mt-2.5"
        />
      )}

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <PriorityBadge priority={task.priority} size="sm" />
        {due && <DueBadge state={due} size="sm" />}
      </div>

      <footer className="mt-3 flex items-center justify-between gap-2">
        {task.assignee ? (
          <div className="flex min-w-0 items-center gap-1.5">
            <Avatar
              name={task.assignee.name}
              src={task.assignee.avatarUrl}
              size="xs"
            />
            <span className="truncate text-eyebrow text-fg-subtle">
              {task.assignee.name}
            </span>
          </div>
        ) : (
          <span className="text-eyebrow text-fg-subtle">Unassigned</span>
        )}

        <div className="flex shrink-0 items-center gap-2 text-eyebrow text-fg-subtle">
          {task.attachmentCount > 0 && (
            <span className="inline-flex items-center gap-0.5">
              <Paperclip className="size-3" />
              {task.attachmentCount}
            </span>
          )}
          {task.commentCount > 0 && (
            <span className="inline-flex items-center gap-0.5">
              <MessageSquare className="size-3" />
              {task.commentCount}
            </span>
          )}
        </div>
      </footer>
    </article>
  );
}
