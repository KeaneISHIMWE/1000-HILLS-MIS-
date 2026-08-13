"use client";

import * as React from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { Send, X } from "lucide-react";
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
import { Avatar } from "@/components/ui/Avatar";
import { Checkbox } from "@/components/ui/Toggle";
import { messageFrom } from "@/features/dashboard/CheckInWidget";
import { isEmailAddress, parseAddressList } from "@convex/lib/email";

/**
 * Compose.
 *
 * Two kinds of recipient in one form, because from the writer's point of view
 * there is only one question — who is this for. Colleagues are picked from the
 * directory so their business address is never mistyped; anyone else is typed in
 * as an address. Both leave through Dime Mail.
 */
export function MailComposeDialog({
  open,
  onOpenChange,
  replyTo,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Set when replying, which keeps the message on its thread. */
  replyTo?: {
    messageId: Id<"mailMessages">;
    subject: string;
    toEmployeeIds: Id<"employees">[];
    toAddresses: string[];
  };
}) {
  const send = useMutation(api.mail.send);
  const directory = useQuery(api.employees.list, {});
  const me = useQuery(api.employees.current);

  const [recipients, setRecipients] = React.useState<Set<string>>(new Set());
  const [external, setExternal] = React.useState("");
  const [subject, setSubject] = React.useState("");
  const [body, setBody] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  /*
   * The reply's recipients and subject are known the moment the dialog opens, so
   * the form is seeded from the props during render — the documented way to reset
   * state when a prop changes. An effect would paint the previous reply's
   * recipients for a frame first.
   */
  const [seeded, setSeeded] = React.useState<string | null>(null);
  const seedKey = open ? (replyTo?.messageId ?? "new") : null;
  if (seedKey !== seeded) {
    setSeeded(seedKey);
    if (seedKey !== null) {
      setRecipients(new Set(replyTo?.toEmployeeIds ?? []));
      setExternal((replyTo?.toAddresses ?? []).join(", "));
      setSubject(replyTo ? replyTo.subject : "");
      setBody("");
      setError(null);
    }
  }

  function handleOpenChange(next: boolean) {
    if (!next) {
      setRecipients(new Set());
      setExternal("");
      setSubject("");
      setBody("");
      setSearch("");
      setError(null);
    }
    onOpenChange(next);
  }

  function toggle(id: string) {
    setRecipients((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const colleagues = (directory ?? []).filter(
    (person) => person._id !== me?._id,
  );
  const term = search.trim().toLowerCase();
  const visible = term
    ? colleagues.filter(
        (person) =>
          person.name.toLowerCase().includes(term) ||
          person.email.toLowerCase().includes(term) ||
          person.jobTitle.toLowerCase().includes(term),
      )
    : colleagues;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();

    const addresses = parseAddressList(external);
    const invalidAddress = addresses.find((address) => !isEmailAddress(address));
    if (invalidAddress) {
      setError(`${invalidAddress} is not a valid email address.`);
      return;
    }
    if (recipients.size === 0 && addresses.length === 0) {
      setError("Choose a colleague or type an email address.");
      return;
    }
    if (!body.trim()) {
      setError("Write your message.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const result = await send({
        toEmployeeIds: Array.from(recipients) as Id<"employees">[],
        toAddresses: addresses,
        subject: subject.trim(),
        body,
        inReplyTo: replyTo?.messageId,
      });
      toast.success(
        result.relayed
          ? "Sent — delivered in the app and through Dime Mail"
          : "Sent",
      );
      handleOpenChange(false);
    } catch (caught) {
      setError(messageFrom(caught, "Could not send the message."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent size="lg">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>{replyTo ? "Reply" : "New message"}</DialogTitle>
            <DialogDescription>
              Delivered in the app and to the recipient&apos;s business email
              through Dime Mail.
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

            <div>
              <div className="mb-2 flex items-center justify-between gap-3">
                <span className="text-label font-medium text-fg-muted">
                  Colleagues
                </span>
                <span className="text-meta tabular text-fg-subtle">
                  {recipients.size} selected
                </span>
              </div>
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search the directory…"
                aria-label="Search colleagues"
                className="mb-2"
              />
              <div className="max-h-48 space-y-1 overflow-y-auto rounded-[var(--radius-sm)] border border-line-subtle bg-inset p-2">
                {visible.length === 0 ? (
                  <p className="px-2 py-3 text-meta text-fg-subtle">
                    Nobody matches that search.
                  </p>
                ) : (
                  visible.map((person) => (
                    <label
                      key={person._id}
                      className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-2 py-1.5 transition-colors hover:bg-white/[0.04]"
                    >
                      <Checkbox
                        checked={recipients.has(person._id)}
                        onCheckedChange={() => toggle(person._id)}
                      />
                      <Avatar name={person.name} src={person.avatarUrl} size="xs" />
                      <span className="min-w-0 flex-1 truncate text-meta text-fg-muted">
                        {person.name}
                      </span>
                      <span className="truncate text-eyebrow text-fg-subtle">
                        {person.email}
                      </span>
                    </label>
                  ))
                )}
              </div>
            </div>

            <Field
              label="Other recipients"
              htmlFor="mail-external"
              hint="Comma separated — customers, suppliers, anyone outside the company."
            >
              <Input
                id="mail-external"
                value={external}
                onChange={(event) => setExternal(event.target.value)}
                placeholder="name@example.com, another@example.com"
              />
            </Field>

            <Field label="Subject" htmlFor="mail-subject">
              <Input
                id="mail-subject"
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                placeholder="What is this about?"
              />
            </Field>

            <Field label="Message" htmlFor="mail-body" required>
              <Textarea
                id="mail-body"
                value={body}
                onChange={(event) => setBody(event.target.value)}
                rows={9}
                placeholder="Write your message…"
                required
              />
            </Field>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              icon={<X />}
              onClick={() => handleOpenChange(false)}
              disabled={submitting}
            >
              Discard
            </Button>
            <Button type="submit" variant="primary" icon={<Send />} loading={submitting}>
              Send
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
