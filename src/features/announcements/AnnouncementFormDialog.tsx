"use client";

import * as React from "react";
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
import { Checkbox, ToggleField } from "@/components/ui/Toggle";
import { messageFrom } from "@/features/dashboard/CheckInWidget";
import {
  ANNOUNCEMENT_CATEGORIES,
  ANNOUNCEMENT_CATEGORY_META,
  type AnnouncementCategory,
} from "@convex/lib/domain";
import { ROLES, ROLE_LABELS, type Role } from "@convex/lib/permissions";

export function AnnouncementFormDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const publish = useMutation(api.announcements.publish);
  const departments = useQuery(api.employees.departments);

  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [category, setCategory] = React.useState<AnnouncementCategory>("general");
  const [pinned, setPinned] = React.useState(false);
  const [eventAt, setEventAt] = React.useState("");
  const [expiresAt, setExpiresAt] = React.useState("");
  const [audienceDepartments, setAudienceDepartments] = React.useState<Set<string>>(
    new Set(),
  );
  const [audienceRoles, setAudienceRoles] = React.useState<Set<Role>>(new Set());
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    // Resetting on close belongs in the event, not an effect.
    if (!next) {
      setTitle("");
      setBody("");
      setCategory("general");
      setPinned(false);
      setEventAt("");
      setExpiresAt("");
      setAudienceDepartments(new Set());
      setAudienceRoles(new Set());
      setError(null);
    }
    onOpenChange(next);
  }

  function toggleSet<T>(set: Set<T>, value: T, setter: (next: Set<T>) => void) {
    const next = new Set(set);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    setter(next);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim() || !body.trim()) {
      setError("An announcement needs both a title and a body.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await publish({
        title,
        body,
        category,
        pinned,
        audienceDepartments:
          audienceDepartments.size > 0
            ? (Array.from(audienceDepartments) as Id<"departments">[])
            : undefined,
        audienceRoles:
          audienceRoles.size > 0 ? Array.from(audienceRoles) : undefined,
        eventAt: eventAt ? new Date(`${eventAt}T09:00:00`).getTime() : undefined,
        expiresAt: expiresAt
          ? new Date(`${expiresAt}T23:59:59`).getTime()
          : undefined,
      });

      toast.success("Announcement published");
      handleOpenChange(false);
    } catch (caught) {
      setError(messageFrom(caught, "Could not publish the announcement."));
    } finally {
      setSubmitting(false);
    }
  }

  const targetsEveryone =
    audienceDepartments.size === 0 && audienceRoles.size === 0;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent size="lg">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Publish an announcement</DialogTitle>
            <DialogDescription>
              Everyone in the audience is notified immediately.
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

            <Field label="Title" htmlFor="ann-title" required>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="What is this about?"
                autoFocus
                required
              />
            </Field>

            <Field label="Message" htmlFor="ann-body" required>
              <Textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={7}
                placeholder="Write the announcement…"
                required
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Category" htmlFor="ann-category">
                <SimpleSelect<AnnouncementCategory>
                  value={category}
                  onValueChange={setCategory}
                  aria-label="Category"
                  options={ANNOUNCEMENT_CATEGORIES.map((c) => ({
                    value: c,
                    label: ANNOUNCEMENT_CATEGORY_META[c].label,
                  }))}
                />
              </Field>
              <Field
                label="Event date"
                htmlFor="ann-event"
                hint="Optional"
              >
                <Input
                  type="date"
                  value={eventAt}
                  onChange={(e) => setEventAt(e.target.value)}
                />
              </Field>
              <Field label="Expires" htmlFor="ann-expires" hint="Optional">
                <Input
                  type="date"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                />
              </Field>
            </div>

            <div className="space-y-3 border-t border-line-subtle pt-4">
              <div>
                <span className="text-label font-medium text-fg-muted">
                  Audience
                </span>
                <p className="mt-0.5 text-meta text-fg-subtle">
                  {targetsEveryone
                    ? "Everyone in the company will see this."
                    : "Only people matching a selected department or role will see this."}
                </p>
              </div>

              <div>
                <p className="mb-1.5 text-eyebrow uppercase text-fg-subtle">
                  Departments
                </p>
                <div className="flex flex-wrap gap-2">
                  {(departments ?? []).map((department) => (
                    <label
                      key={department._id}
                      className="flex cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] border border-line-subtle bg-inset px-2.5 py-1.5"
                    >
                      <Checkbox
                        checked={audienceDepartments.has(department._id)}
                        onCheckedChange={() =>
                          toggleSet(
                            audienceDepartments,
                            department._id as string,
                            setAudienceDepartments,
                          )
                        }
                      />
                      <span className="text-meta text-fg-muted">
                        {department.name}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-eyebrow uppercase text-fg-subtle">Roles</p>
                <div className="flex flex-wrap gap-2">
                  {ROLES.map((role) => (
                    <label
                      key={role}
                      className="flex cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] border border-line-subtle bg-inset px-2.5 py-1.5"
                    >
                      <Checkbox
                        checked={audienceRoles.has(role)}
                        onCheckedChange={() =>
                          toggleSet(audienceRoles, role, setAudienceRoles)
                        }
                      />
                      <span className="text-meta text-fg-muted">
                        {ROLE_LABELS[role]}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <ToggleField
                id="ann-pinned"
                label="Pin to the top"
                description="Pinned announcements stay above the rest until unpinned."
                checked={pinned}
                onCheckedChange={setPinned}
              />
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
              Publish
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
