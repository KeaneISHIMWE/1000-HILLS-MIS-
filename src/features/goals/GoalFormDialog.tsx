"use client";

import * as React from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { format, addMonths } from "date-fns";
import { Plus, X } from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
} from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { Input, Textarea, Field } from "@/components/ui/Input";
import { SimpleSelect } from "@/components/ui/Select";
import { useCurrentEmployee } from "@/hooks/useCurrentEmployee";
import { messageFrom } from "@/features/dashboard/CheckInWidget";
import {
  GOAL_LEVELS,
  GOAL_LEVEL_LABELS,
  METRIC_TYPES,
  type GoalLevel,
  type MetricType,
} from "@convex/lib/domain";

type DraftKeyResult = {
  id: string;
  title: string;
  metricType: MetricType;
  startValue: string;
  targetValue: string;
  unit: string;
};

const METRIC_LABELS: Record<MetricType, string> = {
  number: "Number",
  percent: "Percentage",
  currency: "Currency",
  boolean: "Done / not done",
};

export function GoalFormDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const createGoal = useMutation(api.goals.create);
  const employees = useQuery(api.employees.list, {});
  const departments = useQuery(api.employees.departments);
  const { employee, can } = useCurrentEmployee();

  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [level, setLevel] = React.useState<GoalLevel | null>(null);
  const [ownerId, setOwnerId] = React.useState<string | null>(null);
  const [departmentId, setDepartmentId] = React.useState<string | null>(null);
  const [deadline, setDeadline] = React.useState(() =>
    format(addMonths(new Date(), 3), "yyyy-MM-dd"),
  );
  const [keyResults, setKeyResults] = React.useState<DraftKeyResult[]>([]);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const effectiveOwner = ownerId ?? employee?._id ?? "";
  const effectiveDepartment = departmentId ?? employee?.departmentId ?? "";

  function handleOpenChange(next: boolean) {
    if (!next) {
      setTitle("");
      setDescription("");
      setKeyResults([]);
      setOwnerId(null);
      setDepartmentId(null);
      setLevel(null);
      setError(null);
    }
    onOpenChange(next);
  }

  // Only offer levels the current role is actually allowed to create.
  const availableLevels = GOAL_LEVELS.filter((goalLevel) => {
    if (goalLevel === "company") return can("goal.write.company");
    if (goalLevel === "department" || goalLevel === "team")
      return can("goal.write.department");
    return can("goal.write.own");
  });

  // The selected level is clamped to what this role may create, derived rather
  // than corrected after the fact by an effect.
  const effectiveLevel: GoalLevel =
    level && availableLevels.includes(level)
      ? level
      : (availableLevels[availableLevels.length - 1] ?? "individual");

  function addKeyResult() {
    setKeyResults((current) => [
      ...current,
      {
        id: `kr-${current.length}-${current.length ? current[current.length - 1].id : "first"}`,
        title: "",
        metricType: "number",
        startValue: "0",
        targetValue: "100",
        unit: "",
      },
    ]);
  }

  function updateKeyResult(id: string, patch: Partial<DraftKeyResult>) {
    setKeyResults((current) =>
      current.map((kr) => (kr.id === id ? { ...kr, ...patch } : kr)),
    );
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim()) {
      setError("Give the goal a title.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await createGoal({
        title: title.trim(),
        description: description.trim() || undefined,
        level: effectiveLevel,
        ownerId: effectiveOwner ? (effectiveOwner as Id<"employees">) : undefined,
        departmentId: effectiveDepartment
          ? (effectiveDepartment as Id<"departments">)
          : undefined,
        startDate: Date.now(),
        deadline: new Date(`${deadline}T23:59:59`).getTime(),
        quarter: `Q${Math.floor(new Date().getMonth() / 3) + 1} ${new Date().getFullYear()}`,
        keyResults: keyResults
          .filter((kr) => kr.title.trim())
          .map((kr) => ({
            title: kr.title.trim(),
            metricType: kr.metricType,
            startValue: Number(kr.startValue) || 0,
            targetValue: Number(kr.targetValue) || 0,
            unit: kr.unit.trim() || undefined,
          })),
      });

      toast.success("Goal created");
      handleOpenChange(false);
    } catch (caught) {
      setError(messageFrom(caught, "Could not create the goal."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent size="lg">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>New goal</DialogTitle>
            <DialogDescription>
              Add key results to make progress measurable — the goal percentage is
              then derived from them rather than guessed.
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="space-y-4">
            {error && (
              <p
                role="alert"
                className="rounded-[var(--radius-sm)] border border-bad/25 bg-bad/[0.07] px-3 py-2 text-meta text-fg"
              >
                {error}
              </p>
            )}

            <Field label="Goal" htmlFor="goal-title" required>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="What do you want to achieve?"
                autoFocus
                required
              />
            </Field>

            <Field label="Description" htmlFor="goal-description">
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder="Why does this matter, and what does success look like?"
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Level" htmlFor="goal-level">
                <SimpleSelect<GoalLevel>
                  value={effectiveLevel}
                  onValueChange={setLevel}
                  aria-label="Goal level"
                  options={availableLevels.map((l) => ({
                    value: l,
                    label: GOAL_LEVEL_LABELS[l],
                  }))}
                />
              </Field>

              <Field label="Deadline" htmlFor="goal-deadline" required>
                <Input
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  required
                />
              </Field>

              <Field label="Owner" htmlFor="goal-owner">
                <SimpleSelect
                  value={effectiveOwner}
                  onValueChange={setOwnerId}
                  aria-label="Owner"
                  disabled={!can("goal.write.department")}
                  options={(employees ?? []).map((person) => ({
                    value: person._id as string,
                    label: person.name,
                  }))}
                />
              </Field>

              <Field label="Department" htmlFor="goal-department">
                <SimpleSelect
                  value={effectiveDepartment}
                  onValueChange={setDepartmentId}
                  aria-label="Department"
                  placeholder="None"
                  options={(departments ?? []).map((department) => ({
                    value: department._id as string,
                    label: department.name,
                  }))}
                />
              </Field>
            </div>

            <div className="space-y-2 border-t border-line-subtle pt-4">
              <div className="flex items-center justify-between">
                <span className="text-label font-medium text-fg-muted">
                  Key results
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  icon={<Plus />}
                  onClick={addKeyResult}
                >
                  Add
                </Button>
              </div>

              {keyResults.length === 0 ? (
                <p className="rounded-[var(--radius-sm)] border border-dashed border-line-subtle px-3 py-4 text-center text-meta text-fg-subtle">
                  No key results yet. Without them, progress has to be updated by
                  hand.
                </p>
              ) : (
                keyResults.map((keyResult) => (
                  <div
                    key={keyResult.id}
                    className="space-y-2 rounded-[var(--radius-sm)] border border-line-subtle bg-inset p-3"
                  >
                    <div className="flex gap-2">
                      <Input
                        value={keyResult.title}
                        onChange={(e) =>
                          updateKeyResult(keyResult.id, { title: e.target.value })
                        }
                        placeholder="What will be measured?"
                        className="flex-1"
                        aria-label="Key result title"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() =>
                          setKeyResults((current) =>
                            current.filter((kr) => kr.id !== keyResult.id),
                          )
                        }
                        aria-label="Remove key result"
                      >
                        <X />
                      </Button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <SimpleSelect<MetricType>
                        size="sm"
                        value={keyResult.metricType}
                        onValueChange={(value) =>
                          updateKeyResult(keyResult.id, { metricType: value })
                        }
                        aria-label="Metric type"
                        options={METRIC_TYPES.map((type) => ({
                          value: type,
                          label: METRIC_LABELS[type],
                        }))}
                      />
                      <Input
                        type="number"
                        value={keyResult.startValue}
                        onChange={(e) =>
                          updateKeyResult(keyResult.id, {
                            startValue: e.target.value,
                          })
                        }
                        className="h-8 text-meta"
                        placeholder="Start"
                        aria-label="Start value"
                      />
                      <Input
                        type="number"
                        value={keyResult.targetValue}
                        onChange={(e) =>
                          updateKeyResult(keyResult.id, {
                            targetValue: e.target.value,
                          })
                        }
                        className="h-8 text-meta"
                        placeholder="Target"
                        aria-label="Target value"
                      />
                      <Input
                        value={keyResult.unit}
                        onChange={(e) =>
                          updateKeyResult(keyResult.id, { unit: e.target.value })
                        }
                        className="h-8 text-meta"
                        placeholder="Unit"
                        aria-label="Unit"
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => handleOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Create goal
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
