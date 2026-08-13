"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useMutation } from "convex/react";
import { BellOff, CheckCheck } from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { cn } from "@/lib/cn";
import { formatAgo } from "@/lib/format";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/Menu";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Feedback";
import { NOTIFICATION_ICONS } from "./notificationIcons";
import type { NotificationType } from "@convex/lib/domain";

/**
 * Notification tray.
 *
 * The list is a live Convex query, so an approval or assignment made elsewhere
 * appears here without a refresh, poll or socket of our own.
 */
export function NotificationPopover({
  children,
  unreadCount,
}: {
  children: React.ReactNode;
  unreadCount: number;
}) {
  const [open, setOpen] = React.useState(false);
  const notifications = useQuery(api.notifications.recent, { limit: 8 });
  const markRead = useMutation(api.notifications.markRead);
  const markAllRead = useMutation(api.notifications.markAllRead);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="w-[22rem] p-0">
        <div className="flex items-center justify-between border-b border-line-subtle px-4 py-2.5">
          <span className="text-label font-medium text-fg">Notifications</span>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-meta"
              onClick={() => void markAllRead({})}
              icon={<CheckCheck />}
            >
              Mark all read
            </Button>
          )}
        </div>

        <div className="max-h-[24rem] overflow-y-auto">
          {notifications === undefined ? (
            <div className="space-y-1 p-3" aria-hidden>
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="skeleton h-12" />
              ))}
            </div>
          ) : notifications.length === 0 ? (
            <EmptyState
              size="sm"
              icon={<BellOff />}
              title="You are all caught up"
              description="New tasks, approvals and announcements will appear here."
            />
          ) : (
            <ul>
              {notifications.map((notification) => {
                // `type` is a plain string in the table so new notification
                // kinds do not require a schema migration; unknown ones fall
                // back to the bell rather than crashing the tray.
                const Icon =
                  NOTIFICATION_ICONS[notification.type as NotificationType] ??
                  NOTIFICATION_ICONS.default;
                const unread = !notification.readAt;

                return (
                  <li key={notification._id}>
                    <Link
                      href={notification.href ?? "/notifications"}
                      onClick={() => {
                        setOpen(false);
                        if (unread) {
                          void markRead({
                            notificationId: notification._id as Id<"notifications">,
                          });
                        }
                      }}
                      className={cn(
                        "flex gap-3 border-b border-line-subtle px-4 py-3 last:border-0",
                        "transition-colors hover:bg-white/[0.03]",
                        unread && "bg-brand-500/[0.04]",
                      )}
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full",
                          "[&_svg]:size-3.5",
                          unread
                            ? "bg-brand-500/12 text-brand-400"
                            : "bg-white/[0.05] text-fg-subtle",
                        )}
                        aria-hidden
                      >
                        <Icon />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p
                          className={cn(
                            "text-meta leading-snug",
                            unread ? "text-fg" : "text-fg-muted",
                          )}
                        >
                          {notification.title}
                        </p>
                        {notification.body && (
                          <p className="mt-0.5 line-clamp-2 text-meta text-fg-subtle">
                            {notification.body}
                          </p>
                        )}
                        <p className="mt-1 text-eyebrow text-fg-subtle">
                          {formatAgo(notification._creationTime)}
                        </p>
                      </div>
                      {unread && (
                        <span
                          className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-500"
                          aria-label="Unread"
                        />
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="border-t border-line-subtle p-2">
          <Button
            variant="ghost"
            size="sm"
            fullWidth
            asChild
            onClick={() => setOpen(false)}
          >
            <Link href="/notifications">View all notifications</Link>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
