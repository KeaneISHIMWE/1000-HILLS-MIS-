"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { toast } from "sonner";
import { Megaphone, Plus, Pin, PinOff, Paperclip, Check } from "lucide-react";
import { api } from "@convex/_generated/api";
import { cn } from "@/lib/cn";
import { formatDate, formatAgo, formatFileSize } from "@/lib/format";
import { PageHeader } from "@/components/shell/Topbar";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { SimpleSelect } from "@/components/ui/Select";
import { Avatar } from "@/components/ui/Avatar";
import { Skeleton, EmptyState } from "@/components/ui/Feedback";
import { AnnouncementCategoryBadge } from "@/components/patterns/StatusBadge";
import { PermissionGate } from "@/components/patterns/PermissionGate";
import { AnnouncementFormDialog } from "./AnnouncementFormDialog";
import { messageFrom } from "@/features/dashboard/CheckInWidget";
import {
  ANNOUNCEMENT_CATEGORIES,
  ANNOUNCEMENT_CATEGORY_META,
  type AnnouncementCategory,
} from "@convex/lib/domain";

/**
 * Announcement centre.
 *
 * Unread items carry a brand-tinted surface and a marker rather than being
 * sorted to the top — resorting the list as someone reads makes items jump out
 * from under the cursor. Pinned first, then newest, and the visual weight does
 * the rest.
 */
export function AnnouncementsView() {
  const router = useRouter();
  const params = useSearchParams();

  const category = (params.get("category") as AnnouncementCategory | null) ?? undefined;
  const unreadOnly = params.get("filter") === "unread";
  const [createOpen, setCreateOpen] = React.useState(params.get("new") === "1");

  const announcements = useQuery(api.announcements.list, { category, unreadOnly });
  const unreadCount = useQuery(api.announcements.unreadCount) ?? 0;
  const markRead = useMutation(api.announcements.markRead);
  const togglePin = useMutation(api.announcements.togglePin);

  function setParam(key: string, value: string | undefined) {
    const next = new URLSearchParams(params.toString());
    if (!value) next.delete(key);
    else next.set(key, value);
    next.delete("new");
    router.replace(`/announcements?${next.toString()}`, { scroll: false });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Announcements"
        description={
          unreadCount > 0
            ? `${unreadCount} unread announcement${unreadCount === 1 ? "" : "s"}.`
            : "Company notices, policy updates and events."
        }
        actions={
          <PermissionGate capability="announcement.publish">
            <Button
              variant="primary"
              icon={<Plus />}
              onClick={() => setCreateOpen(true)}
            >
              Publish
            </Button>
          </PermissionGate>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center gap-2 p-3">
          <SimpleSelect
            size="sm"
            className="w-auto min-w-[10rem]"
            aria-label="Filter by category"
            value={category ?? "all"}
            onValueChange={(value) =>
              setParam("category", value === "all" ? undefined : value)
            }
            options={[
              { value: "all", label: "All categories" },
              ...ANNOUNCEMENT_CATEGORIES.map((c) => ({
                value: c,
                label: ANNOUNCEMENT_CATEGORY_META[c].label,
              })),
            ]}
          />
          <Button
            variant={unreadOnly ? "primary" : "secondary"}
            size="sm"
            onClick={() => setParam("filter", unreadOnly ? undefined : "unread")}
          >
            Unread only
            {unreadCount > 0 && !unreadOnly && (
              <span className="ml-1 tabular">({unreadCount})</span>
            )}
          </Button>
        </div>
      </Card>

      {announcements === undefined ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-40" />
          ))}
        </div>
      ) : announcements.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Megaphone />}
            title={unreadOnly ? "Nothing unread" : "No announcements"}
            description={
              unreadOnly
                ? "You are up to date with everything published for you."
                : "Company announcements will appear here when they are published."
            }
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {announcements.map((announcement) => (
            <Card
              key={announcement._id}
              className={cn(
                !announcement.isRead && "border-brand-500/25 bg-brand-500/[0.03]",
              )}
            >
              <CardContent className="pt-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {announcement.pinned && (
                        <Pin
                          className="size-3.5 shrink-0 text-brand-500"
                          aria-label="Pinned"
                        />
                      )}
                      <h2 className="text-card text-fg">{announcement.title}</h2>
                      <AnnouncementCategoryBadge category={announcement.category} />
                      {!announcement.isRead && (
                        <span className="inline-flex items-center gap-1 text-eyebrow uppercase text-brand-400">
                          <span
                            className="size-1.5 rounded-full bg-brand-500"
                            aria-hidden
                          />
                          Unread
                        </span>
                      )}
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-eyebrow text-fg-subtle">
                      {announcement.author && (
                        <span className="inline-flex items-center gap-1.5">
                          <Avatar
                            name={announcement.author.name}
                            src={announcement.author.avatarUrl}
                            size="xs"
                          />
                          {announcement.author.name}
                        </span>
                      )}
                      <span>{formatAgo(announcement.publishedAt)}</span>
                      {announcement.eventAt && (
                        <span className="text-brand-400">
                          Event {formatDate(announcement.eventAt)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <PermissionGate capability="announcement.publish">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={announcement.pinned ? "Unpin" : "Pin"}
                        onClick={() =>
                          void togglePin({ announcementId: announcement._id })
                        }
                      >
                        {announcement.pinned ? <PinOff /> : <Pin />}
                      </Button>
                    </PermissionGate>
                    {!announcement.isRead && (
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={<Check />}
                        onClick={async () => {
                          try {
                            await markRead({ announcementId: announcement._id });
                          } catch (error) {
                            toast.error(
                              messageFrom(error, "Could not mark as read."),
                            );
                          }
                        }}
                      >
                        Mark read
                      </Button>
                    )}
                  </div>
                </div>

                <p className="mt-3 whitespace-pre-wrap text-body leading-relaxed text-fg-muted">
                  {announcement.body}
                </p>

                {announcement.attachments.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {announcement.attachments.map((attachment) => (
                      <a
                        key={attachment.storageId}
                        href={attachment.url ?? "#"}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-line-subtle bg-inset px-2.5 py-1.5 text-meta text-fg-muted transition-colors hover:border-line"
                      >
                        <Paperclip className="size-3.5" />
                        {attachment.name}
                        <span className="text-eyebrow text-fg-subtle">
                          {formatFileSize(attachment.size)}
                        </span>
                      </a>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <AnnouncementFormDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}
