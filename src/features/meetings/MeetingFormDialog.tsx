"use client";

import * as React from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { format, addDays } from "date-fns";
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
import { Input, Field } from "@/components/ui/Input";
import { Checkbox } from "@/components/ui/Toggle";
import { Avatar } from "@/components/ui/Avatar";
import { messageFrom } from "@/features/dashboard/CheckInWidget";

export function MeetingFormDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const createMeeting = useMutation(api.meetings.create);
  const employees = useQuery(api.employees.list, {});

  const [title, setTitle] = React.useState("");
  const [date, setDate] = React.useState(() =>
    format(addDays(new Date(), 1), "yyyy-MM-dd"),
  );
  const [startTime, setStartTime] = React.useState("09:00");
  const [endTime, setEndTime] = React.useState("10:00");
  const [location, setLocation] = React.useState("");
  const [participants, setParticipants] = React.useState<Set<string>>(new Set());
  const [agenda, setAgenda] = React.useState<string[]>([""]);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    // Resetting on close belongs in the event, not an effect.
    if (!next) {
      setTitle("");
      setLocation("");
      setParticipants(new Set());
      setAgenda([""]);
      setError(null);
    }
    onOpenChange(next);
  }

  function toggleParticipant(id: string) {
    setParticipants((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();

    if (!title.trim()) {
      setError("Give the meeting a title.");
      return;
    }
    if (participants.size === 0) {
      setError("Invite at least one participant.");
      return;
    }

    const startAt = new Date(`${date}T${startTime}:00`).getTime();
    const endAt = new Date(`${date}T${endTime}:00`).getTime();

    if (endAt <= startAt) {
      setError("The meeting must end after it starts.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const { invitationsEmailed } = await createMeeting({
        title,
        startAt,
        endAt,
        location: location.trim() || undefined,
        participantIds: Array.from(participants) as Id<"employees">[],
        agenda: agenda.filter((item) => item.trim()),
      });
      toast.success(
        invitationsEmailed > 0
          ? `Meeting scheduled — ${invitationsEmailed} invitation${
              invitationsEmailed === 1 ? "" : "s"
            } sent to business emails`
          : "Meeting scheduled — participants have been notified",
      );
      handleOpenChange(false);
    } catch (caught) {
      setError(messageFrom(caught, "Could not schedule the meeting."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent size="lg">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Schedule a meeting</DialogTitle>
            <DialogDescription>
              Everyone selected is emailed the invitation at their business
              address, notified in the app, and reminded shortly before it starts.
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

            <Field label="Title" htmlFor="meeting-title" required>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Monthly management review"
                autoFocus
                required
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-4">
              <Field label="Date" htmlFor="meeting-date" required className="sm:col-span-2">
                <Input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </Field>
              <Field label="From" htmlFor="meeting-start" required>
                <Input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                />
              </Field>
              <Field label="To" htmlFor="meeting-end" required>
                <Input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  required
                />
              </Field>
            </div>

            <Field label="Location" htmlFor="meeting-location">
              <Input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Boardroom, Head Office"
              />
            </Field>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-label font-medium text-fg-muted">Agenda</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  icon={<Plus />}
                  onClick={() => setAgenda((current) => [...current, ""])}
                >
                  Add item
                </Button>
              </div>
              <div className="space-y-2">
                {agenda.map((item, index) => (
                  <div key={index} className="flex gap-2">
                    <span className="mt-2 w-4 shrink-0 text-meta tabular text-fg-subtle">
                      {index + 1}.
                    </span>
                    <Input
                      value={item}
                      onChange={(e) =>
                        setAgenda((current) =>
                          current.map((entry, i) =>
                            i === index ? e.target.value : entry,
                          ),
                        )
                      }
                      placeholder="Agenda item"
                      aria-label={`Agenda item ${index + 1}`}
                    />
                    {agenda.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() =>
                          setAgenda((current) =>
                            current.filter((_, i) => i !== index),
                          )
                        }
                        aria-label="Remove agenda item"
                      >
                        <X />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-label font-medium text-fg-muted">
                  Participants
                  <span className="ml-1.5 font-normal text-fg-subtle">
                    — invited by business email
                  </span>
                </span>
                <span className="text-meta tabular text-fg-subtle">
                  {participants.size} selected
                </span>
              </div>
              <div className="max-h-56 space-y-1 overflow-y-auto rounded-[var(--radius-sm)] border border-line-subtle bg-inset p-2">
                {(employees ?? []).map((person) => (
                  <label
                    key={person._id}
                    className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-2 py-1.5 transition-colors hover:bg-white/[0.04]"
                  >
                    <Checkbox
                      checked={participants.has(person._id)}
                      onCheckedChange={() => toggleParticipant(person._id)}
                    />
                    <Avatar name={person.name} src={person.avatarUrl} size="xs" />
                    <span className="min-w-0 flex-1 truncate text-meta text-fg-muted">
                      {person.name}
                    </span>
                    <span className="truncate text-eyebrow text-fg-subtle">
                      {person.jobTitle}
                    </span>
                  </label>
                ))}
              </div>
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
              Schedule
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
