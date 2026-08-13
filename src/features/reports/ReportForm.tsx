"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { format, startOfWeek } from "date-fns";
import { Save, Send, CheckSquare } from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { cn } from "@/lib/cn";
import { PageHeader } from "@/components/shell/Topbar";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Textarea, Field } from "@/components/ui/Input";
import { SimpleSelect } from "@/components/ui/Select";
import { Checkbox } from "@/components/ui/Toggle";
import { messageFrom } from "@/features/dashboard/CheckInWidget";
import type { ReportPeriod } from "@convex/lib/domain";

/**
 * Report composer.
 *
 * Tasks the author actually completed in the reporting window are offered as
 * checkboxes rather than left to memory — the system already knows what was
 * finished, so asking the person to retype it is busywork that produces vaguer
 * reports.
 */
export function ReportForm() {
  const router = useRouter();
  const save = useMutation(api.reports.save);

  const [periodType, setPeriodType] = React.useState<ReportPeriod>("weekly");
  const [reportDate, setReportDate] = React.useState(() =>
    format(startOfWeek(new Date(), { weekStartsOn: 1 }), "yyyy-MM-dd"),
  );
  const [workPerformed, setWorkPerformed] = React.useState("");
  const [challenges, setChallenges] = React.useState("");
  const [achievements, setAchievements] = React.useState("");
  const [nextSteps, setNextSteps] = React.useState("");
  const [hoursWorked, setHoursWorked] = React.useState("");
  const [selectedTasks, setSelectedTasks] = React.useState<Set<string>>(new Set());
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const windowRange = React.useMemo(() => {
    const end = new Date(`${reportDate}T23:59:59`);
    const start = new Date(end);
    start.setDate(end.getDate() - (periodType === "weekly" ? 6 : 0));
    start.setHours(0, 0, 0, 0);
    return { from: start.getTime(), to: end.getTime() };
  }, [reportDate, periodType]);

  const completedTasks = useQuery(api.reports.completedTasksInRange, windowRange);

  function toggleTask(taskId: string) {
    setSelectedTasks((current) => {
      const next = new Set(current);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  }

  async function handleSave(submit: boolean) {
    if (submit && !workPerformed.trim()) {
      setError("Describe the work performed before submitting.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const reportId = await save({
        periodType,
        reportDate,
        workPerformed,
        challenges: challenges.trim() || undefined,
        achievements: achievements.trim() || undefined,
        nextSteps: nextSteps.trim() || undefined,
        hoursWorked: hoursWorked ? Number(hoursWorked) : undefined,
        tasksCompleted: Array.from(selectedTasks) as Id<"tasks">[],
        submit,
      });

      toast.success(submit ? "Report submitted for review" : "Draft saved");
      router.push(`/reports/${reportId}`);
    } catch (caught) {
      setError(messageFrom(caught, "Could not save the report."));
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Submit a work report"
        description="Record what you worked on, what got in the way, and what comes next."
        breadcrumb={[{ label: "Reports", href: "/reports" }, { label: "New" }]}
      />

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void handleSave(true);
        }}
        className="grid gap-4 lg:grid-cols-3"
      >
        <div className="space-y-4 lg:col-span-2">
          {error && (
            <p
              role="alert"
              className="rounded-[var(--radius-sm)] border border-bad/25 bg-bad/[0.07] px-3 py-2.5 text-meta text-fg"
            >
              {error}
            </p>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Reporting period</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 pt-0 sm:grid-cols-3">
              <Field label="Type" htmlFor="report-type">
                <SimpleSelect<ReportPeriod>
                  value={periodType}
                  onValueChange={setPeriodType}
                  aria-label="Report type"
                  options={[
                    { value: "weekly", label: "Weekly" },
                    { value: "daily", label: "Daily" },
                  ]}
                />
              </Field>
              <Field
                label={periodType === "weekly" ? "Week starting" : "Date"}
                htmlFor="report-date"
                required
              >
                <Input
                  type="date"
                  value={reportDate}
                  onChange={(e) => setReportDate(e.target.value)}
                  required
                />
              </Field>
              <Field label="Hours worked" htmlFor="report-hours">
                <Input
                  type="number"
                  min={0}
                  max={200}
                  value={hoursWorked}
                  onChange={(e) => setHoursWorked(e.target.value)}
                  placeholder="e.g. 40"
                />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>The report</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-0">
              <Field
                label="Work performed"
                htmlFor="report-work"
                required
                hint="What did you actually do during this period?"
              >
                <Textarea
                  value={workPerformed}
                  onChange={(e) => setWorkPerformed(e.target.value)}
                  rows={5}
                  placeholder="Describe the work you carried out…"
                  required
                />
              </Field>

              <Field
                label="Challenges"
                htmlFor="report-challenges"
                hint="Blockers, delays or anything that needs a decision."
              >
                <Textarea
                  value={challenges}
                  onChange={(e) => setChallenges(e.target.value)}
                  rows={3}
                  placeholder="What got in the way?"
                />
              </Field>

              <Field label="Achievements" htmlFor="report-achievements">
                <Textarea
                  value={achievements}
                  onChange={(e) => setAchievements(e.target.value)}
                  rows={3}
                  placeholder="What went particularly well?"
                />
              </Field>

              <Field label="Next steps" htmlFor="report-next">
                <Textarea
                  value={nextSteps}
                  onChange={(e) => setNextSteps(e.target.value)}
                  rows={3}
                  placeholder="What is planned for the coming period?"
                />
              </Field>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Tasks completed</CardTitle>
                <p className="mt-0.5 text-meta text-fg-subtle">
                  Finished in this period
                </p>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              {completedTasks === undefined ? (
                <div className="space-y-2" aria-hidden>
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="skeleton h-8" />
                  ))}
                </div>
              ) : completedTasks.length === 0 ? (
                <p className="py-3 text-meta text-fg-subtle">
                  No tasks were marked complete in this window.
                </p>
              ) : (
                <ul className="space-y-1">
                  {completedTasks.map((task) => (
                    <li key={task._id}>
                      <label
                        className={cn(
                          "flex cursor-pointer items-start gap-2.5 rounded-[var(--radius-sm)] p-2",
                          "transition-colors hover:bg-white/[0.04]",
                        )}
                      >
                        <Checkbox
                          checked={selectedTasks.has(task._id)}
                          onCheckedChange={() => toggleTask(task._id)}
                          className="mt-0.5"
                        />
                        <span className="min-w-0 flex-1 text-meta text-fg-muted">
                          {task.title}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}

              {selectedTasks.size > 0 && (
                <p className="mt-2 flex items-center gap-1.5 border-t border-line-subtle pt-2 text-eyebrow text-fg-subtle">
                  <CheckSquare className="size-3 text-good" />
                  {selectedTasks.size} task{selectedTasks.size === 1 ? "" : "s"} linked
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-2 pt-5">
              <Button
                type="submit"
                variant="primary"
                fullWidth
                icon={<Send />}
                loading={submitting}
              >
                Submit for review
              </Button>
              <Button
                type="button"
                variant="secondary"
                fullWidth
                icon={<Save />}
                disabled={submitting}
                onClick={() => void handleSave(false)}
              >
                Save as draft
              </Button>
              <p className="pt-1 text-eyebrow leading-relaxed text-fg-subtle">
                Submitting notifies your manager. A draft stays private until you
                submit it.
              </p>
            </CardContent>
          </Card>
        </div>
      </form>
    </div>
  );
}
