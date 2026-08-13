"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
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
  TASK_PRIORITIES,
  TASK_PRIORITY_META,
  type TaskPriority,
} from "@convex/lib/domain";

export function TaskFormDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (taskId: Id<"tasks">) => void;
}) {
  const router = useRouter();
  const createTask = useMutation(api.tasks.create);
  const employees = useQuery(api.employees.list, {});
  const departments = useQuery(api.employees.departments);
  const { employee, can } = useCurrentEmployee();

  const canAssignOthers = can("task.assign");

  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [priority, setPriority] = React.useState<TaskPriority>("medium");
  const [assigneeId, setAssigneeId] = React.useState<string | null>(null);
  const [departmentId, setDepartmentId] = React.useState<string | null>(null);
  const [dueDate, setDueDate] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Defaults are derived rather than copied into state by an effect: until the
  // user picks something, the field simply reads from the current employee.
  // That keeps render pure and avoids a second render whenever the query lands.
  const effectiveAssignee = assigneeId ?? employee?._id ?? "";
  const effectiveDepartment = departmentId ?? employee?.departmentId ?? "";

  function handleOpenChange(next: boolean) {
    // Resetting on close belongs in the event, not an effect.
    if (!next) {
      setTitle("");
      setDescription("");
      setPriority("medium");
      setAssigneeId(null);
      setDepartmentId(null);
      setDueDate("");
      setError(null);
    }
    onOpenChange(next);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim()) {
      setError("Give the task a title.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const taskId = await createTask({
        title: title.trim(),
        description: description.trim() || undefined,
        priority,
        assigneeId: effectiveAssignee ? (effectiveAssignee as Id<"employees">) : undefined,
        departmentId: effectiveDepartment
          ? (effectiveDepartment as Id<"departments">)
          : undefined,
        // A date input gives a local calendar day; pin it to end of day so a
        // task due "today" is not already overdue the moment it is created.
        dueDate: dueDate ? new Date(`${dueDate}T17:00:00`).getTime() : undefined,
      });

      toast.success("Task created");
      handleOpenChange(false);
      if (onCreated) onCreated(taskId);
      else router.push(`/tasks/${taskId}`);
    } catch (caught) {
      setError(messageFrom(caught, "Could not create the task."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent size="lg">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>New task</DialogTitle>
            <DialogDescription>
              Assign work and set a due date so it appears on the calendar and in
              reminders.
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="space-y-4">
            {error && (
              <p className="rounded-[var(--radius-sm)] border border-bad/25 bg-bad/[0.07] px-3 py-2 text-meta text-fg">
                {error}
              </p>
            )}

            <Field label="Title" htmlFor="task-title" required>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="What needs to be done?"
                autoFocus
                required
              />
            </Field>

            <Field
              label="Description"
              htmlFor="task-description"
              hint="Context, scope, and anything the assignee needs to know."
            >
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={4}
                placeholder="Add detail…"
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Priority" htmlFor="task-priority">
                <SimpleSelect<TaskPriority>
                  value={priority}
                  onValueChange={setPriority}
                  aria-label="Priority"
                  options={TASK_PRIORITIES.map((p) => ({
                    value: p,
                    label: TASK_PRIORITY_META[p].label,
                  }))}
                />
              </Field>

              <Field label="Due date" htmlFor="task-due">
                <Input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </Field>

              <Field
                label="Assignee"
                htmlFor="task-assignee"
                hint={
                  canAssignOthers
                    ? undefined
                    : "You can only assign tasks to yourself."
                }
              >
                <SimpleSelect
                  value={effectiveAssignee}
                  onValueChange={setAssigneeId}
                  aria-label="Assignee"
                  disabled={!canAssignOthers}
                  options={(employees ?? []).map((person) => ({
                    value: person._id as string,
                    label: person.name,
                  }))}
                />
              </Field>

              <Field label="Department" htmlFor="task-department">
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
              Create task
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
