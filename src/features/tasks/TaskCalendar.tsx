"use client";

import * as React from "react";
import Link from "next/link";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import { cn } from "@/lib/cn";
import { toneBg, toneText } from "@/lib/tone";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Skeleton, EmptyState } from "@/components/ui/Feedback";
import { Tooltip } from "@/components/ui/Menu";
import { TASK_PRIORITY_META, TASK_STATUS_META } from "@convex/lib/domain";
import type { TaskListItem } from "./types";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/**
 * Month grid of tasks by due date.
 *
 * Only tasks that have a due date can appear, so the count of what is hidden is
 * stated rather than left as a silent discrepancy against the list view.
 */
export function TaskCalendar({ tasks }: { tasks: TaskListItem[] | undefined }) {
  const [month, setMonth] = React.useState(() => new Date());

  const days = React.useMemo(() => {
    const start = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [month]);

  const scheduled = React.useMemo(
    () => (tasks ?? []).filter((task) => task.dueDate),
    [tasks],
  );
  const undated = (tasks?.length ?? 0) - scheduled.length;

  const byDay = React.useMemo(() => {
    const map = new Map<string, TaskListItem[]>();
    for (const task of scheduled) {
      const key = format(new Date(task.dueDate!), "yyyy-MM-dd");
      const list = map.get(key) ?? [];
      list.push(task);
      map.set(key, list);
    }
    return map;
  }, [scheduled]);

  if (tasks === undefined) return <Skeleton className="h-[32rem]" />;

  return (
    <Card>
      <header className="flex flex-wrap items-center gap-3 border-b border-line-subtle px-4 py-3">
        <h3 className="text-section text-fg">{format(month, "MMMM yyyy")}</h3>
        <div className="ml-auto flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setMonth((m) => subMonths(m, 1))}
            aria-label="Previous month"
          >
            <ChevronLeft />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setMonth(new Date())}>
            Today
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setMonth((m) => addMonths(m, 1))}
            aria-label="Next month"
          >
            <ChevronRight />
          </Button>
        </div>
      </header>

      {scheduled.length === 0 ? (
        <EmptyState
          icon={<CalendarDays />}
          title="No tasks with due dates"
          description="Tasks appear on the calendar once they have a due date set."
        />
      ) : (
        <div className="p-3">
          <div className="grid grid-cols-7 gap-px">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="pb-2 text-center text-eyebrow uppercase text-fg-subtle"
              >
                {day}
              </div>
            ))}

            {days.map((day) => {
              const key = format(day, "yyyy-MM-dd");
              const dayTasks = byDay.get(key) ?? [];
              const outside = !isSameMonth(day, month);
              const today = isToday(day);

              return (
                <div
                  key={key}
                  className={cn(
                    "min-h-[6.5rem] rounded-[var(--radius-sm)] border p-1.5",
                    "transition-colors",
                    outside
                      ? "border-transparent bg-transparent"
                      : "border-line-subtle bg-inset/40",
                    today && "border-brand-500/40 bg-brand-500/[0.05]",
                  )}
                >
                  <div className="mb-1 flex items-center justify-between">
                    <span
                      className={cn(
                        "text-meta tabular",
                        outside
                          ? "text-fg-subtle/50"
                          : today
                            ? "font-semibold text-brand-400"
                            : "text-fg-muted",
                      )}
                    >
                      {format(day, "d")}
                    </span>
                    {dayTasks.length > 2 && (
                      <span className="text-eyebrow tabular text-fg-subtle">
                        {dayTasks.length}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1">
                    {dayTasks.slice(0, 2).map((task) => {
                      const overdue =
                        task.status !== "completed" &&
                        task.dueDate! < Date.now() &&
                        !isSameDay(day, new Date());

                      return (
                        <Tooltip
                          key={task._id}
                          side="top"
                          content={
                            <span className="block max-w-56">
                              <span className="block text-fg">{task.title}</span>
                              <span className="mt-0.5 block text-fg-subtle">
                                {TASK_STATUS_META[task.status].label} ·{" "}
                                {TASK_PRIORITY_META[task.priority].label}
                                {task.assignee ? ` · ${task.assignee.name}` : ""}
                              </span>
                            </span>
                          }
                        >
                          <Link
                            href={`/tasks/${task._id}`}
                            className={cn(
                              "flex items-center gap-1 rounded-[4px] px-1 py-0.5",
                              "text-eyebrow leading-tight",
                              "transition-colors hover:bg-white/[0.06]",
                              overdue ? "text-bad" : "text-fg-muted",
                            )}
                          >
                            <span
                              className={cn(
                                "size-1 shrink-0 rounded-full",
                                toneBg[TASK_PRIORITY_META[task.priority].tone],
                              )}
                              aria-hidden
                            />
                            <span className="truncate">{task.title}</span>
                          </Link>
                        </Tooltip>
                      );
                    })}

                    {dayTasks.length > 2 && (
                      <Link
                        href={`/tasks?view=list`}
                        className={cn(
                          "block px-1 text-eyebrow",
                          toneText.brand,
                          "hover:underline",
                        )}
                      >
                        +{dayTasks.length - 2} more
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {undated > 0 && (
            <p className="mt-3 border-t border-line-subtle pt-3 text-meta text-fg-subtle">
              {undated} task{undated === 1 ? "" : "s"} without a due date{" "}
              {undated === 1 ? "is" : "are"} not shown here — switch to the list
              view to see {undated === 1 ? "it" : "them"}.
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
