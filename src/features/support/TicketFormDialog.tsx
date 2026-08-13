"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { api } from "@convex/_generated/api";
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
import { messageFrom } from "@/features/dashboard/CheckInWidget";
import {
  TICKET_CATEGORIES,
  TICKET_CATEGORY_LABELS,
  TASK_PRIORITIES,
  TASK_PRIORITY_META,
  TICKET_SLA_HOURS,
  type TicketCategory,
  type TaskPriority,
} from "@convex/lib/domain";

export function TicketFormDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const createTicket = useMutation(api.tickets.create);

  const [subject, setSubject] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [category, setCategory] = React.useState<TicketCategory>("technical");
  const [priority, setPriority] = React.useState<TaskPriority>("medium");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    // Resetting on close belongs in the event, not an effect.
    if (!next) {
      setSubject("");
      setDescription("");
      setCategory("technical");
      setPriority("medium");
      setError(null);
    }
    onOpenChange(next);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!subject.trim() || !description.trim()) {
      setError("Give the enquiry a subject and describe the issue.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const ticketId = await createTicket({
        subject,
        description,
        category,
        priority,
      });
      toast.success("Enquiry raised");
      handleOpenChange(false);
      router.push(`/support/${ticketId}`);
    } catch (caught) {
      setError(messageFrom(caught, "Could not raise the enquiry."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent size="md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Raise an enquiry</DialogTitle>
            <DialogDescription>
              This is routed to the team that handles the category you choose.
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

            <Field label="Subject" htmlFor="ticket-subject" required>
              <Input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="A short summary of the issue"
                autoFocus
                required
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Category" htmlFor="ticket-category" required>
                <SimpleSelect<TicketCategory>
                  value={category}
                  onValueChange={setCategory}
                  aria-label="Category"
                  options={TICKET_CATEGORIES.map((c) => ({
                    value: c,
                    label: TICKET_CATEGORY_LABELS[c],
                  }))}
                />
              </Field>

              <Field
                label="Priority"
                htmlFor="ticket-priority"
                required
                // Stating the target sets expectations and discourages marking
                // everything urgent.
                hint={`Target first response: ${TICKET_SLA_HOURS[priority]} hours`}
              >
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
            </div>

            <Field
              label="Description"
              htmlFor="ticket-description"
              required
              hint="What happened, when it started, and anything you have already tried."
            >
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={6}
                placeholder="Describe the issue…"
                required
              />
            </Field>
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
              Raise enquiry
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
