"use client";

import * as React from "react";
import { useMutation } from "convex/react";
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
import { Textarea, Field } from "@/components/ui/Input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/Toggle";
import { messageFrom } from "@/features/dashboard/CheckInWidget";

type Decision = "approved" | "rejected" | "changes_requested";

const DECISIONS: { value: Decision; label: string; description: string }[] = [
  {
    value: "approved",
    label: "Approve",
    description: "The request is granted and recorded on their attendance.",
  },
  {
    value: "changes_requested",
    label: "Request changes",
    description: "Ask the requester to adjust the dates or add detail.",
  },
  {
    value: "rejected",
    label: "Reject",
    description: "The request is declined.",
  },
];

export function ReviewDialog({
  target,
  onClose,
}: {
  target: {
    kind: "leave" | "remote";
    id: string;
    title: string;
    employee: string;
  } | null;
  onClose: () => void;
}) {
  const reviewLeave = useMutation(api.leave.reviewLeave);
  const reviewRemote = useMutation(api.leave.reviewRemote);

  const [decision, setDecision] = React.useState<Decision | null>(null);
  const [note, setNote] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Which button opened the dialog pre-selects the decision, derived from the
  // target rather than pushed into state by an effect.
  const suggested: Decision = target?.title.startsWith("Approve")
    ? "approved"
    : target?.title.startsWith("Reject")
      ? "rejected"
      : "changes_requested";
  const effectiveDecision = decision ?? suggested;

  function handleClose() {
    setDecision(null);
    setNote("");
    setError(null);
    onClose();
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();

    if (effectiveDecision !== "approved" && !note.trim()) {
      setError("Give a reason so the requester knows why.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      if (target!.kind === "leave") {
        await reviewLeave({
          requestId: target!.id as Id<"leaveRequests">,
          decision: effectiveDecision,
          note: note.trim() || undefined,
        });
      } else {
        await reviewRemote({
          requestId: target!.id as Id<"remoteWorkRequests">,
          decision: effectiveDecision,
          note: note.trim() || undefined,
        });
      }

      toast.success(
        effectiveDecision === "approved"
          ? "Request approved"
          : effectiveDecision === "rejected"
            ? "Request rejected"
            : "Changes requested",
      );
      handleClose();
    } catch (caught) {
      setError(messageFrom(caught, "Could not submit the decision."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent size="md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Review request</DialogTitle>
            <DialogDescription>
              {target?.employee}&rsquo;s{" "}
              {target?.kind === "leave" ? "leave" : "remote work"} request.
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

            <RadioGroup
              value={effectiveDecision}
              onValueChange={(value) => setDecision(value as Decision)}
              className="space-y-2"
            >
              {DECISIONS.map((option) => (
                <label
                  key={option.value}
                  className="flex cursor-pointer items-start gap-3 rounded-[var(--radius-sm)] border border-line-subtle bg-inset p-3 transition-colors hover:border-line"
                >
                  <RadioGroupItem value={option.value} className="mt-0.5" />
                  <span>
                    <span className="block text-body text-fg">{option.label}</span>
                    <span className="mt-0.5 block text-meta text-fg-subtle">
                      {option.description}
                    </span>
                  </span>
                </label>
              ))}
            </RadioGroup>

            <Field
              label="Note"
              htmlFor="decision-note"
              required={effectiveDecision !== "approved"}
              hint={
                effectiveDecision === "approved"
                  ? "Optional."
                  : "Required — the requester sees this."
              }
            >
              <Textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                placeholder="Add a note…"
              />
            </Field>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={handleClose}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant={effectiveDecision === "rejected" ? "danger" : "primary"}
              loading={submitting}
            >
              Submit decision
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
