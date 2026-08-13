"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { List, Columns3, Calendar as CalendarIcon, Plus, Filter } from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { PageHeader } from "@/components/shell/Topbar";
import { Button } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/Tabs";
import { SimpleSelect } from "@/components/ui/Select";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/patterns/StatCard";
import { PermissionGate } from "@/components/patterns/PermissionGate";
import { useNow } from "@/hooks/useNow";
import { TaskListView } from "./TaskListView";
import { TaskKanban } from "./TaskKanban";
import { TaskCalendar } from "./TaskCalendar";
import { TaskFormDialog } from "./TaskFormDialog";
import {
  TASK_STATUSES,
  TASK_STATUS_META,
  TASK_PRIORITIES,
  TASK_PRIORITY_META,
  type TaskStatus,
  type TaskPriority,
} from "@convex/lib/domain";

type ViewMode = "list" | "board" | "calendar";

/**
 * Tasks, in three views over one dataset.
 *
 * The view and every filter live in the query string rather than component
 * state, so a filtered board is a shareable link and the browser back button
 * behaves — which matters when someone sends "look at the overdue ICT tasks"
 * to a colleague.
 */
export function TasksView() {
  const router = useRouter();
  const params = useSearchParams();

  const view = (params.get("view") as ViewMode) ?? "list";
  const status = (params.get("status") as TaskStatus | null) ?? undefined;
  const priority = (params.get("priority") as TaskPriority | null) ?? undefined;
  const departmentId =
    (params.get("department") as Id<"departments"> | null) ?? undefined;
  const mineOnly = params.get("scope") !== "all";
  const overdueOnly = params.get("filter") === "overdue";
  const [search, setSearch] = React.useState("");
  const [createOpen, setCreateOpen] = React.useState(params.get("new") === "1");
  const now = useNow();

  const tasks = useQuery(api.tasks.list, {
    status,
    priority,
    departmentId,
    mineOnly,
  });
  const counts = useQuery(api.tasks.statusCounts, { mineOnly });
  const departments = useQuery(api.employees.departments);

  function setParam(key: string, value: string | undefined) {
    const next = new URLSearchParams(params.toString());
    if (value === undefined || value === "") next.delete(key);
    else next.set(key, value);
    next.delete("new");
    router.replace(`/tasks?${next.toString()}`, { scroll: false });
  }

  const filtered = React.useMemo(() => {
    if (!tasks) return undefined;
    const term = search.trim().toLowerCase();
    return tasks.filter((task) => {
      if (overdueOnly) {
        if (task.status === "completed") return false;
        if (!task.dueDate || task.dueDate >= now) return false;
      }
      if (!term) return true;
      return (
        task.title.toLowerCase().includes(term) ||
        task.description?.toLowerCase().includes(term) ||
        task.assignee?.name.toLowerCase().includes(term)
      );
    });
  }, [tasks, search, overdueOnly, now]);

  const hasFilters =
    Boolean(status || priority || departmentId || overdueOnly || search) ||
    !mineOnly;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tasks"
        description="Plan, assign and track work across the business."
        actions={
          <PermissionGate capability="task.write">
            <Button
              variant="primary"
              icon={<Plus />}
              onClick={() => setCreateOpen(true)}
            >
              New task
            </Button>
          </PermissionGate>
        }
      />

      {/* Status summary doubles as a filter row. */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          label="Total"
          value={counts?.total ?? 0}
          sublabel={mineOnly ? "Assigned to you" : "Across your scope"}
          tone="idle"
        />
        {TASK_STATUSES.map((s) => (
          <StatCard
            key={s}
            label={TASK_STATUS_META[s].label}
            value={counts?.[s] ?? 0}
            sublabel={
              s === "todo" && counts?.overdue
                ? `${counts.overdue} overdue`
                : TASK_STATUS_META[s].description
            }
            tone={TASK_STATUS_META[s].tone}
            href={`/tasks?status=${s}${mineOnly ? "" : "&scope=all"}`}
          />
        ))}
      </div>

      {/* Filters */}
      <Card>
        <div className="flex flex-wrap items-center gap-2 p-3">
          <SegmentedControl<ViewMode>
            value={view}
            onValueChange={(value) => setParam("view", value === "list" ? undefined : value)}
            aria-label="Task view"
            options={[
              { value: "list", label: "List", icon: <List /> },
              { value: "board", label: "Board", icon: <Columns3 /> },
              { value: "calendar", label: "Calendar", icon: <CalendarIcon /> },
            ]}
          />

          <div className="h-5 w-px bg-line-subtle" aria-hidden />

          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search tasks…"
            className="h-8 w-full text-meta sm:w-52"
            icon={<Filter />}
            aria-label="Search tasks"
          />

          <SimpleSelect
            size="sm"
            className="w-auto min-w-[8.5rem]"
            aria-label="Filter by status"
            value={status ?? "all"}
            onValueChange={(value) =>
              setParam("status", value === "all" ? undefined : value)
            }
            options={[
              { value: "all", label: "All statuses" },
              ...TASK_STATUSES.map((s) => ({
                value: s,
                label: TASK_STATUS_META[s].label,
              })),
            ]}
          />

          <SimpleSelect
            size="sm"
            className="w-auto min-w-[8.5rem]"
            aria-label="Filter by priority"
            value={priority ?? "all"}
            onValueChange={(value) =>
              setParam("priority", value === "all" ? undefined : value)
            }
            options={[
              { value: "all", label: "All priorities" },
              ...TASK_PRIORITIES.map((p) => ({
                value: p,
                label: TASK_PRIORITY_META[p].label,
              })),
            ]}
          />

          <PermissionGate anyOf={["task.read.team", "task.read.all"]}>
            <SimpleSelect
              size="sm"
              className="w-auto min-w-[9rem]"
              aria-label="Filter by department"
              value={departmentId ?? "all"}
              onValueChange={(value) =>
                setParam("department", value === "all" ? undefined : value)
              }
              options={[
                { value: "all", label: "All departments" },
                ...(departments ?? []).map((department) => ({
                  value: department._id as string,
                  label: department.name,
                })),
              ]}
            />

            <SimpleSelect
              size="sm"
              className="w-auto min-w-[7.5rem]"
              aria-label="Filter by scope"
              value={mineOnly ? "mine" : "all"}
              onValueChange={(value) =>
                setParam("scope", value === "mine" ? undefined : "all")
              }
              options={[
                { value: "mine", label: "My tasks" },
                { value: "all", label: "Team tasks" },
              ]}
            />
          </PermissionGate>

          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto"
              onClick={() => {
                setSearch("");
                router.replace("/tasks", { scroll: false });
              }}
            >
              Clear filters
            </Button>
          )}
        </div>
      </Card>

      {view === "list" && <TaskListView tasks={filtered} />}
      {view === "board" && <TaskKanban tasks={filtered} />}
      {view === "calendar" && <TaskCalendar tasks={filtered} />}

      <TaskFormDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}
