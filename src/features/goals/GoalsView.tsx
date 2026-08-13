"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { toast } from "sonner";
import { Target, Plus, ChevronDown, ChevronRight, Building2 } from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Doc, Id } from "@convex/_generated/dataModel";
import { cn } from "@/lib/cn";
import { formatDate, formatNumber, formatCurrency } from "@/lib/format";
import { toneText } from "@/lib/tone";
import { PageHeader } from "@/components/shell/Topbar";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { SimpleSelect } from "@/components/ui/Select";
import { Input } from "@/components/ui/Input";
import { Avatar } from "@/components/ui/Avatar";
import { ProgressBar, ProgressRing } from "@/components/ui/Progress";
import { Skeleton, EmptyState } from "@/components/ui/Feedback";
import { StatCard } from "@/components/patterns/StatCard";
import { GoalStatusBadge } from "@/components/patterns/StatusBadge";
import { PermissionGate } from "@/components/patterns/PermissionGate";
import { GoalFormDialog } from "./GoalFormDialog";
import { useNow } from "@/hooks/useNow";
import { messageFrom } from "@/features/dashboard/CheckInWidget";
import {
  GOAL_LEVELS,
  GOAL_LEVEL_LABELS,
  GOAL_STATUS_META,
  type GoalLevel,
  type GoalStatus,
} from "@convex/lib/domain";

type GoalRow = Doc<"goals"> & {
  owner: { name: string; avatarUrl: string | null } | null;
  departmentName: string | null;
  keyResultCount: number;
  canEdit: boolean;
};

export function GoalsView() {
  const router = useRouter();
  const params = useSearchParams();

  const level = (params.get("level") as GoalLevel | null) ?? undefined;
  const status = (params.get("status") as GoalStatus | null) ?? undefined;
  const [createOpen, setCreateOpen] = React.useState(params.get("new") === "1");
  const [expanded, setExpanded] = React.useState<Set<string>>(new Set());

  const goals = useQuery(api.goals.list, { level, status });
  const summary = useQuery(api.goals.summary);

  function setParam(key: string, value: string | undefined) {
    const next = new URLSearchParams(params.toString());
    if (!value) next.delete(key);
    else next.set(key, value);
    next.delete("new");
    router.replace(`/goals?${next.toString()}`, { scroll: false });
  }

  function toggle(goalId: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(goalId)) next.delete(goalId);
      else next.add(goalId);
      return next;
    });
  }

  // Group by level so the company picture reads top-down rather than as a
  // flat list where a personal goal sits beside a company objective.
  const grouped = React.useMemo(() => {
    const map = new Map<GoalLevel, GoalRow[]>();
    for (const goalLevel of GOAL_LEVELS) map.set(goalLevel, []);
    for (const goal of goals ?? []) map.get(goal.level)?.push(goal);
    return map;
  }, [goals]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Goals"
        description="Company direction broken down to departments, teams and individuals."
        actions={
          <PermissionGate
            anyOf={["goal.write.own", "goal.write.department", "goal.write.company"]}
          >
            <Button
              variant="primary"
              icon={<Plus />}
              onClick={() => setCreateOpen(true)}
            >
              New goal
            </Button>
          </PermissionGate>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Average progress"
          value={`${summary?.averageProgress ?? 0}%`}
          sublabel="Across active goals"
          icon={<Target />}
          tone="brand"
        />
        <StatCard
          label="On track"
          value={summary?.byStatus.on_track ?? 0}
          tone="good"
          href="/goals?status=on_track"
        />
        <StatCard
          label="Needs attention"
          value={
            (summary?.byStatus.at_risk ?? 0) + (summary?.byStatus.off_track ?? 0)
          }
          sublabel={`${summary?.byStatus.off_track ?? 0} off track`}
          tone={
            (summary?.byStatus.off_track ?? 0) > 0
              ? "bad"
              : (summary?.byStatus.at_risk ?? 0) > 0
                ? "brand"
                : "good"
          }
          href="/goals?status=at_risk"
        />
        <StatCard
          label="Your goals"
          value={summary?.mine ?? 0}
          sublabel={`${summary?.mineAverageProgress ?? 0}% average progress`}
          tone="active"
        />
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-2 p-3">
          <SimpleSelect
            size="sm"
            className="w-auto min-w-[9.5rem]"
            aria-label="Filter by level"
            value={level ?? "all"}
            onValueChange={(value) =>
              setParam("level", value === "all" ? undefined : value)
            }
            options={[
              { value: "all", label: "All levels" },
              ...GOAL_LEVELS.map((l) => ({
                value: l,
                label: GOAL_LEVEL_LABELS[l],
              })),
            ]}
          />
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
              ...(Object.keys(GOAL_STATUS_META) as GoalStatus[]).map((s) => ({
                value: s,
                label: GOAL_STATUS_META[s].label,
              })),
            ]}
          />
        </div>
      </Card>

      {goals === undefined ? (
        <Skeleton className="h-96" />
      ) : goals.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Target />}
            title="No goals match these filters"
            description="Set a goal to give the work a direction people can track against."
          />
        </Card>
      ) : (
        <div className="space-y-6">
          {GOAL_LEVELS.map((goalLevel) => {
            const items = grouped.get(goalLevel) ?? [];
            if (items.length === 0) return null;

            return (
              <section key={goalLevel}>
                <h2 className="mb-2.5 flex items-center gap-2 text-eyebrow uppercase text-fg-subtle">
                  {goalLevel === "company" && <Building2 className="size-3" />}
                  {GOAL_LEVEL_LABELS[goalLevel]} goals
                  <span className="tabular">({items.length})</span>
                </h2>
                <div className="space-y-2">
                  {items.map((goal) => (
                    <GoalCard
                      key={goal._id}
                      goal={goal}
                      expanded={expanded.has(goal._id)}
                      onToggle={() => toggle(goal._id)}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <GoalFormDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}

function GoalCard({
  goal,
  expanded,
  onToggle,
}: {
  goal: GoalRow;
  expanded: boolean;
  onToggle: () => void;
}) {
  const detail = useQuery(
    api.goals.get,
    expanded ? { goalId: goal._id } : "skip",
  );
  const updateKeyResult = useMutation(api.goals.updateKeyResult);
  const [editing, setEditing] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState("");

  const now = useNow();
  const daysLeft = Math.ceil((goal.deadline - now) / 86_400_000);

  async function commit(keyResultId: Id<"keyResults">) {
    const value = Number(draft);
    if (Number.isNaN(value)) {
      setEditing(null);
      return;
    }
    try {
      await updateKeyResult({ keyResultId, currentValue: value });
      toast.success("Key result updated");
    } catch (error) {
      toast.error(messageFrom(error, "Could not update the key result."));
    } finally {
      setEditing(null);
    }
  }

  return (
    <Card>
      <CardContent className="pt-4">
        <div className="flex items-start gap-4">
          <ProgressRing
            value={goal.progress}
            size={56}
            strokeWidth={5}
            tone={GOAL_STATUS_META[goal.status].tone}
            label={goal.title}
          />

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-card text-fg">{goal.title}</h3>
                {goal.description && (
                  <p className="mt-1 line-clamp-2 text-meta leading-relaxed text-fg-muted">
                    {goal.description}
                  </p>
                )}
              </div>
              <GoalStatusBadge status={goal.status} />
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-eyebrow text-fg-subtle">
              {goal.owner && (
                <span className="inline-flex items-center gap-1.5">
                  <Avatar
                    name={goal.owner.name}
                    src={goal.owner.avatarUrl}
                    size="xs"
                  />
                  {goal.owner.name}
                </span>
              )}
              {goal.departmentName && <span>{goal.departmentName}</span>}
              <span className={cn(daysLeft < 14 && daysLeft >= 0 && toneText.brand, daysLeft < 0 && toneText.bad)}>
                {daysLeft < 0
                  ? `Overdue by ${Math.abs(daysLeft)} days`
                  : `${daysLeft} days left`}{" "}
                · due {formatDate(goal.deadline)}
              </span>
              {goal.keyResultCount > 0 && (
                <button
                  type="button"
                  onClick={onToggle}
                  className="inline-flex items-center gap-1 text-brand-400 transition-colors hover:text-brand-300"
                  aria-expanded={expanded}
                >
                  {expanded ? (
                    <ChevronDown className="size-3" />
                  ) : (
                    <ChevronRight className="size-3" />
                  )}
                  {goal.keyResultCount} key result
                  {goal.keyResultCount === 1 ? "" : "s"}
                </button>
              )}
            </div>
          </div>
        </div>

        {expanded && (
          <div className="mt-4 space-y-3 border-t border-line-subtle pt-4">
            {detail === undefined ? (
              <Skeleton className="h-20" />
            ) : (
              detail?.keyResults.map((keyResult) => {
                const span = keyResult.targetValue - keyResult.startValue;
                const pct =
                  span === 0
                    ? keyResult.currentValue >= keyResult.targetValue
                      ? 100
                      : 0
                    : Math.max(
                        0,
                        Math.min(
                          100,
                          ((keyResult.currentValue - keyResult.startValue) / span) *
                            100,
                        ),
                      );

                const display = (value: number) =>
                  keyResult.metricType === "currency"
                    ? formatCurrency(value, undefined, { compact: true })
                    : keyResult.metricType === "percent"
                      ? `${value}%`
                      : `${formatNumber(value, value > 9999)}${keyResult.unit ? ` ${keyResult.unit}` : ""}`;

                return (
                  <div key={keyResult._id}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-meta text-fg-muted">
                        {keyResult.title}
                      </span>
                      {goal.canEdit && editing === keyResult._id ? (
                        <span className="flex items-center gap-1.5">
                          <Input
                            type="number"
                            value={draft}
                            onChange={(e) => setDraft(e.target.value)}
                            className="h-7 w-28 text-meta"
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === "Enter") void commit(keyResult._id);
                              if (e.key === "Escape") setEditing(null);
                            }}
                          />
                          <Button
                            size="sm"
                            variant="primary"
                            className="h-7"
                            onClick={() => void commit(keyResult._id)}
                          >
                            Save
                          </Button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!goal.canEdit}
                          onClick={() => {
                            setEditing(keyResult._id);
                            setDraft(String(keyResult.currentValue));
                          }}
                          className={cn(
                            "text-meta tabular text-fg",
                            goal.canEdit &&
                              "rounded px-1 transition-colors hover:bg-white/[0.06]",
                          )}
                        >
                          {display(keyResult.currentValue)}
                          <span className="text-fg-subtle">
                            {" / "}
                            {display(keyResult.targetValue)}
                          </span>
                        </button>
                      )}
                    </div>
                    <ProgressBar
                      value={pct}
                      size="sm"
                      className="mt-1.5"
                      tone={pct >= 100 ? "good" : pct >= 50 ? "brand" : "idle"}
                    />
                  </div>
                );
              })
            )}

            {detail && detail.children.length > 0 && (
              <div className="pt-1">
                <p className="mb-2 text-eyebrow uppercase text-fg-subtle">
                  Contributing goals
                </p>
                <ul className="space-y-1.5">
                  {detail.children.map((child) => (
                    <li
                      key={child._id}
                      className="flex items-center gap-3 rounded-[var(--radius-sm)] bg-inset px-2.5 py-2"
                    >
                      <span className="min-w-0 flex-1 truncate text-meta text-fg-muted">
                        {child.title}
                      </span>
                      <span className="text-eyebrow tabular text-fg-subtle">
                        {child.owner?.name}
                      </span>
                      <span className="w-10 text-right text-meta tabular text-fg">
                        {child.progress}%
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
