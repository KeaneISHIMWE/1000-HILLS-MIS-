"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { toast } from "sonner";
import {
  ArrowLeft,
  MessagesSquare,
  Plus,
  Search,
  Send,
  Users,
} from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { cn } from "@/lib/cn";
import { formatAgo, formatTime } from "@/lib/format";
import { PageHeader } from "@/components/shell/Topbar";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Textarea, Field } from "@/components/ui/Input";
import { Avatar } from "@/components/ui/Avatar";
import { Badge, CountBadge } from "@/components/ui/Badge";
import { Checkbox } from "@/components/ui/Toggle";
import { Skeleton, EmptyState } from "@/components/ui/Feedback";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
} from "@/components/ui/Dialog";
import { messageFrom } from "@/features/dashboard/CheckInWidget";

/**
 * Chat.
 *
 * Conversations on the left, the open one on the right — and on a phone, one at
 * a time. The open channel lives in the URL so the notification and the Dime Mail
 * relay can both link straight to it.
 *
 * There is no polling and no socket to manage: `useQuery` re-runs when a message
 * lands, which is what makes this real-time.
 */
export function ChatView() {
  const router = useRouter();
  const params = useSearchParams();

  const openChannelId = params.get("channel");

  const channels = useQuery(api.chat.channels);
  const conversation = useQuery(
    api.chat.messages,
    openChannelId ? { channelId: openChannelId as Id<"chatChannels"> } : "skip",
  );

  const send = useMutation(api.chat.send);
  const markRead = useMutation(api.chat.markRead);
  const startDirect = useMutation(api.chat.startDirect);

  const [draft, setDraft] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [newOpen, setNewOpen] = React.useState(false);
  const [groupOpen, setGroupOpen] = React.useState(false);

  const totalUnread = (channels ?? []).reduce((sum, row) => sum + row.unread, 0);

  function openChannel(channelId: string, unread: number) {
    const next = new URLSearchParams(params.toString());
    next.set("channel", channelId);
    router.replace(`/chat?${next.toString()}`, { scroll: false });
    if (unread > 0) {
      void markRead({ channelId: channelId as Id<"chatChannels"> });
    }
  }

  function closeChannel() {
    const next = new URLSearchParams(params.toString());
    next.delete("channel");
    router.replace(`/chat?${next.toString()}`, { scroll: false });
  }

  async function handleSend(event: React.FormEvent) {
    event.preventDefault();
    if (!openChannelId || !draft.trim()) return;

    setSending(true);
    try {
      const result = await send({
        channelId: openChannelId as Id<"chatChannels">,
        body: draft,
      });
      setDraft("");
      if (result.relayed > 0) {
        toast.success(
          `Sent — emailed to ${result.relayed} ${
            result.relayed === 1 ? "person who is" : "people who are"
          } away`,
        );
      }
    } catch (caught) {
      toast.error(messageFrom(caught, "Could not send the message."));
    } finally {
      setSending(false);
    }
  }

  async function openDirect(employeeId: Id<"employees">) {
    try {
      const { channelId } = await startDirect({ employeeId });
      setNewOpen(false);
      openChannel(channelId, 0);
    } catch (caught) {
      toast.error(messageFrom(caught, "Could not open the conversation."));
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Chat"
        description="Talk to colleagues in real time. A message left unread for ten minutes is emailed to their business address through Dime Mail, so nothing waits unseen."
        actions={
          <div className="flex gap-2">
            <Button variant="secondary" icon={<Users />} onClick={() => setGroupOpen(true)}>
              New group
            </Button>
            <Button variant="primary" icon={<Plus />} onClick={() => setNewOpen(true)}>
              New chat
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[20rem_1fr]">
        {/* Conversations */}
        <Card className={cn("overflow-hidden", openChannelId && "hidden lg:block")}>
          <div className="flex items-center justify-between border-b border-line-subtle px-4 py-3">
            <span className="text-label font-medium text-fg-muted">
              Conversations
            </span>
            {totalUnread > 0 && <CountBadge count={totalUnread} />}
          </div>

          {channels === undefined ? (
            <div className="space-y-2 p-3">
              {Array.from({ length: 5 }).map((_, index) => (
                <Skeleton key={index} className="h-14" />
              ))}
            </div>
          ) : channels.length === 0 ? (
            <EmptyState
              icon={<MessagesSquare />}
              size="sm"
              title="No conversations yet"
              description="Start one with a colleague, or create a group."
              action={{ label: "New chat", onClick: () => setNewOpen(true) }}
            />
          ) : (
            <ul className="divide-y divide-line-subtle">
              {channels.map((row) => {
                const active = row._id === openChannelId;
                return (
                  <li key={row._id}>
                    <button
                      type="button"
                      onClick={() => openChannel(row._id, row.unread)}
                      className={cn(
                        "flex w-full items-center gap-3 px-4 py-3 text-left transition-colors",
                        active ? "bg-brand-500/[0.08]" : "hover:bg-white/[0.03]",
                      )}
                    >
                      {row.kind === "direct" ? (
                        <Avatar name={row.label} src={row.avatarUrl} size="sm" />
                      ) : (
                        <span
                          className="flex size-7 shrink-0 items-center justify-center rounded-full border border-line-subtle bg-white/[0.04] text-fg-subtle"
                          aria-hidden
                        >
                          <Users className="size-3.5" />
                        </span>
                      )}

                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span
                            className={cn(
                              "min-w-0 flex-1 truncate text-meta",
                              row.unread > 0
                                ? "font-medium text-fg"
                                : "text-fg-muted",
                            )}
                          >
                            {row.label}
                          </span>
                          {row.kind === "group" && (
                            <Badge tone="idle" size="sm">
                              {row.memberCount}
                            </Badge>
                          )}
                        </span>
                        <span className="mt-0.5 flex items-center gap-1.5">
                          <span className="min-w-0 flex-1 truncate text-eyebrow text-fg-subtle">
                            {row.lastMessagePreview
                              ? `${row.lastMessageFrom ? `${row.lastMessageFrom}: ` : ""}${row.lastMessagePreview}`
                              : "No messages yet"}
                          </span>
                          {row.lastMessagePreview && (
                            <time className="shrink-0 text-eyebrow text-fg-subtle">
                              {formatAgo(row.lastMessageAt)}
                            </time>
                          )}
                        </span>
                      </span>

                      {row.unread > 0 && <CountBadge count={row.unread} />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* Open conversation */}
        <Card className={cn("overflow-hidden", !openChannelId && "hidden lg:block")}>
          {!openChannelId ? (
            <EmptyState
              icon={<MessagesSquare />}
              title="Nothing open"
              description="Pick a conversation on the left, or start a new one."
            />
          ) : conversation === undefined ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-6 w-1/3" />
              <Skeleton className="h-40" />
            </div>
          ) : (
            <div className="flex h-[32rem] flex-col lg:h-[38rem]">
              <div className="flex items-center gap-2 border-b border-line-subtle px-4 py-3">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="lg:hidden"
                  aria-label="Back to conversations"
                  onClick={closeChannel}
                >
                  <ArrowLeft />
                </Button>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-card font-medium text-fg">
                    {conversation.channel.label}
                  </h2>
                  <p className="truncate text-eyebrow text-fg-subtle">
                    {conversation.channel.kind === "group"
                      ? conversation.channel.members
                          .map((member) => member.firstName)
                          .join(", ")
                      : (channels?.find((row) => row._id === openChannelId)
                          ?.jobTitle ??
                        conversation.channel.topic ??
                        "Direct conversation")}
                  </p>
                </div>
              </div>

              <ol className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
                {conversation.messages.length === 0 ? (
                  <li>
                    <EmptyState
                      icon={<MessagesSquare />}
                      size="sm"
                      title="No messages yet"
                      description="Say something to start the conversation."
                    />
                  </li>
                ) : (
                  conversation.messages.map((message) => (
                    <li
                      key={message._id}
                      className={cn(
                        "flex items-end gap-2",
                        message.mine ? "justify-end" : "justify-start",
                      )}
                    >
                      {!message.mine && (
                        <Avatar
                          name={message.authorName}
                          src={message.authorAvatarUrl}
                          size="xs"
                        />
                      )}
                      <div
                        className={cn(
                          "max-w-[min(28rem,80%)] rounded-[var(--radius-md)] px-3 py-2",
                          message.mine
                            ? "bg-brand-500/[0.14] text-fg"
                            : "border border-line-subtle bg-inset text-fg-muted",
                        )}
                      >
                        {!message.mine &&
                          conversation.channel.kind === "group" && (
                            <p className="mb-0.5 text-eyebrow font-medium text-fg-subtle">
                              {message.authorName}
                            </p>
                          )}
                        <p className="whitespace-pre-wrap text-body">
                          {message.body}
                        </p>
                        <span className="mt-1 flex items-center gap-1.5">
                          <time
                            className="text-eyebrow text-fg-subtle"
                            dateTime={new Date(message._creationTime).toISOString()}
                          >
                            {formatTime(message._creationTime)}
                          </time>
                          {message.relayedByEmail && message.mine && (
                            <span className="text-eyebrow text-fg-subtle">
                              · emailed
                            </span>
                          )}
                        </span>
                      </div>
                    </li>
                  ))
                )}
              </ol>

              <form
                onSubmit={handleSend}
                className="flex items-end gap-2 border-t border-line-subtle px-4 py-3"
              >
                <Textarea
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    // Enter sends; Shift+Enter is a new line — the convention
                    // everyone already has in their fingers.
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void handleSend(event);
                    }
                  }}
                  rows={2}
                  placeholder={`Message ${conversation.channel.label}…`}
                  aria-label="Message"
                  className="min-h-0 resize-none"
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="icon"
                  aria-label="Send message"
                  loading={sending}
                  disabled={!draft.trim()}
                >
                  <Send />
                </Button>
              </form>
            </div>
          )}
        </Card>
      </div>

      <NewChatDialog open={newOpen} onOpenChange={setNewOpen} onPick={openDirect} />
      <NewGroupDialog
        open={groupOpen}
        onOpenChange={setGroupOpen}
        onCreated={(channelId) => openChannel(channelId, 0)}
      />
    </div>
  );
}

/** Directory picker for starting a one-to-one conversation. */
function NewChatDialog({
  open,
  onOpenChange,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (employeeId: Id<"employees">) => void;
}) {
  const directory = useQuery(api.employees.list, {});
  const me = useQuery(api.employees.current);
  const [search, setSearch] = React.useState("");

  const term = search.trim().toLowerCase();
  const people = (directory ?? [])
    .filter((person) => person._id !== me?._id)
    .filter(
      (person) =>
        !term ||
        person.name.toLowerCase().includes(term) ||
        person.jobTitle.toLowerCase().includes(term),
    );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setSearch("");
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New chat</DialogTitle>
          <DialogDescription>
            Pick a colleague. If you have talked before, this reopens the same
            conversation.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search the directory…"
            aria-label="Search colleagues"
            icon={<Search />}
          />
          <ul className="max-h-72 space-y-1 overflow-y-auto">
            {people.length === 0 ? (
              <li className="px-2 py-3 text-meta text-fg-subtle">
                Nobody matches that search.
              </li>
            ) : (
              people.map((person) => (
                <li key={person._id}>
                  <button
                    type="button"
                    onClick={() => onPick(person._id)}
                    className="flex w-full items-center gap-3 rounded-[var(--radius-sm)] px-2 py-2 text-left transition-colors hover:bg-white/[0.04]"
                  >
                    <Avatar name={person.name} src={person.avatarUrl} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-meta text-fg">
                        {person.name}
                      </span>
                      <span className="block truncate text-eyebrow text-fg-subtle">
                        {person.jobTitle}
                      </span>
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

function NewGroupDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (channelId: string) => void;
}) {
  const createGroup = useMutation(api.chat.createGroup);
  const directory = useQuery(api.employees.list, {});
  const me = useQuery(api.employees.current);

  const [name, setName] = React.useState("");
  const [topic, setTopic] = React.useState("");
  const [members, setMembers] = React.useState<Set<string>>(new Set());
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    if (!next) {
      setName("");
      setTopic("");
      setMembers(new Set());
      setError(null);
    }
    onOpenChange(next);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();

    if (!name.trim()) {
      setError("Give the group a name.");
      return;
    }
    if (members.size === 0) {
      setError("Add at least one colleague.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const { channelId } = await createGroup({
        name,
        topic: topic.trim() || undefined,
        memberIds: Array.from(members) as Id<"employees">[],
      });
      handleOpenChange(false);
      onCreated(channelId);
    } catch (caught) {
      setError(messageFrom(caught, "Could not create the group."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>New group</DialogTitle>
            <DialogDescription>
              Everyone added is told, and can post from the moment they join.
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

            <Field label="Group name" htmlFor="group-name" required>
              <Input
                id="group-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Site visit — Kicukiro"
                autoFocus
                required
              />
            </Field>

            <Field label="Topic" htmlFor="group-topic">
              <Input
                id="group-topic"
                value={topic}
                onChange={(event) => setTopic(event.target.value)}
                placeholder="What is this group for?"
              />
            </Field>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-label font-medium text-fg-muted">Members</span>
                <span className="text-meta tabular text-fg-subtle">
                  {members.size} selected
                </span>
              </div>
              <div className="max-h-52 space-y-1 overflow-y-auto rounded-[var(--radius-sm)] border border-line-subtle bg-inset p-2">
                {(directory ?? [])
                  .filter((person) => person._id !== me?._id)
                  .map((person) => (
                    <label
                      key={person._id}
                      className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-2 py-1.5 transition-colors hover:bg-white/[0.04]"
                    >
                      <Checkbox
                        checked={members.has(person._id)}
                        onCheckedChange={() =>
                          setMembers((current) => {
                            const next = new Set(current);
                            if (next.has(person._id)) next.delete(person._id);
                            else next.add(person._id);
                            return next;
                          })
                        }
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
              Create group
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
