"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useMutation } from "convex/react";
import { BellOff, CheckCheck, Trash2 } from "lucide-react";
import { api } from "@convex/_generated/api";
import { cn } from "@/lib/cn";
import { formatAgo, formatDate } from "@/lib/format";
import { PageHeader } from "@/components/shell/Topbar";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/Tabs";
import { Skeleton, EmptyState } from "@/components/ui/Feedback";
import { NOTIFICATION_ICONS } from "@/components/shell/notificationIcons";
import type { NotificationType } from "@convex/lib/domain";

export function NotificationsView() {
  const [tab, setTab] = React.useState("all");

  const all = useQuery(api.notifications.list, {
    unreadOnly: tab === "unread",
    limit: 200,
  });

  /*
   * Company activity is separated out rather than filtered server-side.
   *
   * Everything that happens in the system is announced to everyone onboarded, so
   * these are the bulk of the tray by volume — and they are the ones nobody has
   * to act on. Keeping them in their own tab means a task assignment is still
   * findable, and the split is a client-side partition of one query rather than
   * a second index over the same rows.
   */
  const notifications = React.useMemo(() => {
    if (all === undefined) return undefined;
    if (tab === "activity") {
      return all.filter((item) => item.type === "system_activity");
    }
    return all;
  }, [all, tab]);
  const unreadCount = useQuery(api.notifications.unreadCount) ?? 0;
  const markRead = useMutation(api.notifications.markRead);
  const markAllRead = useMutation(api.notifications.markAllRead);
  const remove = useMutation(api.notifications.remove);

  // Group by day so a long history stays scannable.
  const grouped = React.useMemo(() => {
    const map = new Map<string, NonNullable<typeof notifications>>();
    for (const notification of notifications ?? []) {
      const key = new Date(notification._creationTime).toDateString();
      const list = map.get(key) ?? [];
      list.push(notification);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [notifications]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notifications"
        description={
          unreadCount > 0
            ? `${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}.`
            : "What is addressed to you, and everything the company did — every worker on the system is told."
        }
        actions={
          unreadCount > 0 ? (
            <Button
              variant="secondary"
              icon={<CheckCheck />}
              onClick={() => void markAllRead({})}
            >
              Mark all read
            </Button>
          ) : null
        }
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="unread">
            Unread
            {unreadCount > 0 && (
              <span className="rounded-full bg-brand-500 px-1.5 text-eyebrow font-medium text-fg-inverse">
                {unreadCount}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="activity">Company activity</TabsTrigger>
        </TabsList>

        <TabsContent value={tab} className="pt-4">
          {notifications === undefined ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-16" />
              ))}
            </div>
          ) : notifications.length === 0 ? (
            <Card>
              <EmptyState
                icon={<BellOff />}
                title={
                  tab === "unread"
                    ? "Nothing unread"
                    : tab === "activity"
                      ? "Nothing has happened yet"
                      : "No notifications"
                }
                description={
                  tab === "activity"
                    ? "Everything done in the system — work created, reports reviewed, meetings scheduled, people onboarded — is announced here to everyone."
                    : "New tasks, approvals, replies and announcements will appear here."
                }
              />
            </Card>
          ) : (
            <div className="space-y-5">
              {grouped.map(([day, items]) => (
                <section key={day}>
                  <h2 className="mb-2 text-eyebrow uppercase text-fg-subtle">
                    {formatDate(new Date(day).getTime())}
                  </h2>
                  <Card className="overflow-hidden">
                    <ul className="divide-y divide-line-subtle">
                      {items.map((notification) => {
                        const Icon =
                          NOTIFICATION_ICONS[
                            notification.type as NotificationType
                          ] ?? NOTIFICATION_ICONS.default;
                        const unread = !notification.readAt;

                        return (
                          <li
                            key={notification._id}
                            className={cn(
                              "group flex items-start gap-3 px-4 py-3",
                              unread && "bg-brand-500/[0.03]",
                            )}
                          >
                            <span
                              className={cn(
                                "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full",
                                "[&_svg]:size-4",
                                unread
                                  ? "bg-brand-500/12 text-brand-400"
                                  : "bg-white/[0.05] text-fg-subtle",
                              )}
                              aria-hidden
                            >
                              <Icon />
                            </span>

                            <div className="min-w-0 flex-1">
                              {notification.href ? (
                                <Link
                                  href={notification.href}
                                  onClick={() => {
                                    if (unread) {
                                      void markRead({
                                        notificationId: notification._id,
                                      });
                                    }
                                  }}
                                  className="block"
                                >
                                  <NotificationBody
                                    title={notification.title}
                                    body={notification.body}
                                    unread={unread}
                                    at={notification._creationTime}
                                  />
                                </Link>
                              ) : (
                                <NotificationBody
                                  title={notification.title}
                                  body={notification.body}
                                  unread={unread}
                                  at={notification._creationTime}
                                />
                              )}
                            </div>

                            <div className="flex shrink-0 items-center gap-1">
                              {unread && (
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label="Mark as read"
                                  className="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                                  onClick={() =>
                                    void markRead({
                                      notificationId: notification._id,
                                    })
                                  }
                                >
                                  <CheckCheck />
                                </Button>
                              )}
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label="Delete notification"
                                className="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                                onClick={() =>
                                  void remove({ notificationId: notification._id })
                                }
                              >
                                <Trash2 />
                              </Button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </Card>
                </section>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function NotificationBody({
  title,
  body,
  unread,
  at,
}: {
  title: string;
  body?: string;
  unread: boolean;
  at: number;
}) {
  return (
    <>
      <p className={cn("text-body", unread ? "text-fg" : "text-fg-muted")}>
        {title}
      </p>
      {body && (
        <p className="mt-0.5 line-clamp-2 text-meta text-fg-subtle">{body}</p>
      )}
      <time
        className="mt-1 block text-eyebrow text-fg-subtle"
        dateTime={new Date(at).toISOString()}
      >
        {formatAgo(at)}
      </time>
    </>
  );
}
