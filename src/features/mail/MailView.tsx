"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import {
  Archive,
  ArrowLeft,
  Inbox,
  Mail as MailIcon,
  Paperclip,
  PenLine,
  Reply,
  Star,
  Trash2,
} from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { cn } from "@/lib/cn";
import { formatAgo, formatDateTime, formatFileSize } from "@/lib/format";
import { PageHeader } from "@/components/shell/Topbar";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Avatar } from "@/components/ui/Avatar";
import { SegmentedControl } from "@/components/ui/Tabs";
import { Skeleton, EmptyState } from "@/components/ui/Feedback";
import { MailComposeDialog } from "./MailComposeDialog";

type Folder = "inbox" | "sent" | "archive" | "trash";

const FOLDERS: { value: Folder; label: string }[] = [
  { value: "inbox", label: "Inbox" },
  { value: "sent", label: "Sent" },
  { value: "archive", label: "Archive" },
  { value: "trash", label: "Trash" },
];

/**
 * Mail.
 *
 * A list of threads beside the open thread on desktop; on a phone the list is
 * the page until a thread is opened, and the thread replaces it. The open thread
 * is held in the URL rather than in state so a link to a conversation works —
 * which is what the notification and the Dime Mail relay both point at.
 */
export function MailView() {
  const router = useRouter();
  const params = useSearchParams();

  const folder = (params.get("folder") as Folder | null) ?? "inbox";
  const openThreadId = params.get("thread");

  const threads = useQuery(api.mail.threads, { folder });
  const thread = useQuery(
    api.mail.thread,
    openThreadId ? { threadId: openThreadId } : "skip",
  );

  const markThreadRead = useMutation(api.mail.markThreadRead);
  const setThreadFolder = useMutation(api.mail.setThreadFolder);
  const toggleStar = useMutation(api.mail.toggleStar);

  const [composeOpen, setComposeOpen] = React.useState(false);
  const [replying, setReplying] = React.useState(false);

  function setParam(key: string, value: string | undefined) {
    const next = new URLSearchParams(params.toString());
    if (!value) next.delete(key);
    else next.set(key, value);
    router.replace(`/mail?${next.toString()}`, { scroll: false });
  }

  function openThread(threadId: string, unread: boolean) {
    setParam("thread", threadId);
    // Opening a thread is what marks it read — the same gesture, so it belongs
    // in the handler rather than in an effect keyed on the selection.
    if (unread) void markThreadRead({ threadId });
  }

  const unreadInFolder = (threads ?? []).filter((row) => row.unreadCount > 0).length;

  const replyTarget = React.useMemo(() => {
    if (!thread || thread.messages.length === 0) return undefined;
    const last = thread.messages[thread.messages.length - 1];

    // Reply to whoever wrote last. If that was the reader, reply to the same
    // people they wrote to, which is what "reply" means on your own message.
    const toEmployeeIds = last.mine
      ? last.toEmployeeIds
      : last.fromEmployeeId
        ? [last.fromEmployeeId]
        : [];

    // Colleagues are addressed by record, so their address is not duplicated
    // into the external field as well.
    const internalAddresses = new Set(
      thread.messages.flatMap((message) =>
        message.fromEmployeeId ? [message.fromAddress] : [],
      ),
    );
    const toAddresses = (last.mine ? last.toAddresses : [last.fromAddress]).filter(
      (address) => !internalAddresses.has(address),
    );

    return {
      messageId: last._id as Id<"mailMessages">,
      subject: last.subject.startsWith("Re:") ? last.subject : `Re: ${last.subject}`,
      toEmployeeIds: toEmployeeIds as Id<"employees">[],
      toAddresses,
    };
  }, [thread]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Mail"
        description="Company mail, in the app and on your business email. Everything sent here goes out through Dime Mail."
        actions={
          <Button
            variant="primary"
            icon={<PenLine />}
            onClick={() => {
              setReplying(false);
              setComposeOpen(true);
            }}
          >
            New message
          </Button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          value={folder}
          onValueChange={(value) => {
            setParam("thread", undefined);
            setParam("folder", value === "inbox" ? undefined : value);
          }}
          options={FOLDERS}
          aria-label="Mail folder"
        />
        {unreadInFolder > 0 && (
          <span className="text-meta tabular text-fg-subtle">
            {unreadInFolder} unread
          </span>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
        {/* Thread list — hidden on small screens while a thread is open. */}
        <Card
          className={cn(
            "overflow-hidden",
            openThreadId && "hidden lg:block",
          )}
        >
          {threads === undefined ? (
            <div className="space-y-2 p-3">
              {Array.from({ length: 6 }).map((_, index) => (
                <Skeleton key={index} className="h-16" />
              ))}
            </div>
          ) : threads.length === 0 ? (
            <EmptyState
              icon={<Inbox />}
              size="sm"
              title={folder === "inbox" ? "No mail" : `Nothing in ${folder}`}
              description={
                folder === "inbox"
                  ? "Messages from colleagues, and replies from outside the company, arrive here."
                  : undefined
              }
            />
          ) : (
            <ul className="divide-y divide-line-subtle">
              {threads.map((row) => {
                const unread = row.unreadCount > 0;
                const active = row.threadId === openThreadId;

                return (
                  <li key={row.threadId}>
                    <button
                      type="button"
                      onClick={() => openThread(row.threadId, unread)}
                      className={cn(
                        "flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors",
                        active ? "bg-brand-500/[0.08]" : "hover:bg-white/[0.03]",
                        unread && !active && "bg-brand-500/[0.03]",
                      )}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className={cn(
                            "min-w-0 flex-1 truncate text-meta",
                            unread ? "font-medium text-fg" : "text-fg-muted",
                          )}
                        >
                          {row.lastFrom}
                        </span>
                        {row.messageCount > 1 && (
                          <span className="shrink-0 text-eyebrow tabular text-fg-subtle">
                            {row.messageCount}
                          </span>
                        )}
                        {row.direction === "inbound" && (
                          <Badge tone="active" size="sm">
                            External
                          </Badge>
                        )}
                        {unread && (
                          <span
                            className="size-1.5 shrink-0 rounded-full bg-brand-500"
                            aria-label="Unread"
                          />
                        )}
                      </span>
                      <span
                        className={cn(
                          "truncate text-body",
                          unread ? "text-fg" : "text-fg-muted",
                        )}
                      >
                        {row.subject}
                      </span>
                      <span className="truncate text-meta text-fg-subtle">
                        {row.lastPreview}
                      </span>
                      <time className="text-eyebrow text-fg-subtle">
                        {formatAgo(row.lastAt)}
                      </time>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* Open thread */}
        <Card className={cn("overflow-hidden", !openThreadId && "hidden lg:block")}>
          {!openThreadId ? (
            <EmptyState
              icon={<MailIcon />}
              title="Nothing open"
              description="Pick a conversation to read it here."
            />
          ) : thread === undefined ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-32" />
            </div>
          ) : thread === null ? (
            <EmptyState
              icon={<MailIcon />}
              title="Conversation not found"
              description="It may have been deleted, or it was never addressed to you."
            />
          ) : (
            <div className="flex h-full flex-col">
              <div className="flex items-start justify-between gap-3 border-b border-line-subtle px-4 py-3 sm:px-5">
                <div className="flex min-w-0 items-start gap-2">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="lg:hidden"
                    aria-label="Back to list"
                    onClick={() => setParam("thread", undefined)}
                  >
                    <ArrowLeft />
                  </Button>
                  <div className="min-w-0">
                    <h2 className="truncate text-card font-medium text-fg">
                      {thread.subject}
                    </h2>
                    <p className="mt-0.5 text-eyebrow text-fg-subtle">
                      {thread.messages.length} message
                      {thread.messages.length === 1 ? "" : "s"}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Star conversation"
                    onClick={() => void toggleStar({ threadId: thread.threadId })}
                  >
                    <Star />
                  </Button>
                  {folder !== "archive" && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Archive conversation"
                      onClick={async () => {
                        await setThreadFolder({
                          threadId: thread.threadId,
                          folder: "archive",
                        });
                        setParam("thread", undefined);
                      }}
                    >
                      <Archive />
                    </Button>
                  )}
                  {folder !== "trash" && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Move to trash"
                      onClick={async () => {
                        await setThreadFolder({
                          threadId: thread.threadId,
                          folder: "trash",
                        });
                        setParam("thread", undefined);
                      }}
                    >
                      <Trash2 />
                    </Button>
                  )}
                </div>
              </div>

              <ol className="flex-1 divide-y divide-line-subtle overflow-y-auto">
                {thread.messages.map((message) => (
                  <li key={message._id} className="px-4 py-4 sm:px-5">
                    <div className="flex items-start gap-3">
                      <Avatar
                        name={message.fromName || message.fromAddress}
                        src={message.fromAvatarUrl}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className="text-meta font-medium text-fg">
                            {message.fromName || message.fromAddress}
                          </span>
                          <span className="text-eyebrow text-fg-subtle">
                            {message.fromAddress}
                          </span>
                          {message.direction === "inbound" && (
                            <Badge tone="active" size="sm">
                              From outside
                            </Badge>
                          )}
                        </div>
                        <p className="mt-0.5 text-eyebrow text-fg-subtle">
                          To{" "}
                          {[...message.toNames, ...message.toAddresses]
                            .slice(0, 4)
                            .join(", ")}
                          {message.toAddresses.length + message.toNames.length > 4
                            ? " and others"
                            : ""}
                        </p>
                        <time
                          className="mt-1 block text-eyebrow text-fg-subtle"
                          dateTime={new Date(message._creationTime).toISOString()}
                        >
                          {formatDateTime(message._creationTime)}
                        </time>

                        <div className="mt-3 whitespace-pre-wrap text-body text-fg-muted">
                          {message.body}
                        </div>

                        {message.attachments.length > 0 && (
                          <ul className="mt-3 space-y-1">
                            {message.attachments.map((attachment) => (
                              <li key={attachment.storageId}>
                                <a
                                  href={attachment.url ?? "#"}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 text-meta text-fg-muted transition-colors hover:text-fg"
                                >
                                  <Paperclip className="size-3.5" aria-hidden />
                                  {attachment.name}
                                  <span className="text-eyebrow text-fg-subtle">
                                    {formatFileSize(attachment.size)}
                                  </span>
                                </a>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>

              <div className="flex items-center justify-between gap-3 border-t border-line-subtle px-4 py-3 sm:px-5">
                <p className="text-eyebrow text-fg-subtle">
                  Replies go out through Dime Mail as well as into the app.
                </p>
                <Button
                  variant="secondary"
                  icon={<Reply />}
                  onClick={() => {
                    setReplying(true);
                    setComposeOpen(true);
                  }}
                >
                  Reply
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>

      <MailComposeDialog
        open={composeOpen}
        onOpenChange={(next) => {
          setComposeOpen(next);
          if (!next) setReplying(false);
        }}
        replyTo={replying ? replyTarget : undefined}
      />
    </div>
  );
}
