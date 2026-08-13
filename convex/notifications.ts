import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import { getCurrentEmployee, requireEmployee, forbidden } from "./lib/guards";

/**
 * Unread badge count.
 *
 * Reads the `by_employee_read` index with `readAt` undefined rather than
 * collecting the employee's history and filtering, so the cost stays flat as
 * the notification table grows.
 */
export const unreadCount = query({
  args: {},
  handler: async (ctx) => {
    const me = await getCurrentEmployee(ctx);
    if (!me) return 0;
    const unread = await ctx.db
      .query("notifications")
      .withIndex("by_employee_read", (q) =>
        q.eq("employeeId", me._id).eq("readAt", undefined),
      )
      .collect();
    return unread.length;
  },
});

/** Newest notifications for the tray. */
export const recent = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    return ctx.db
      .query("notifications")
      .withIndex("by_employee", (q) => q.eq("employeeId", me._id))
      .order("desc")
      .take(args.limit ?? 10);
  },
});

/** Full list for the notification centre, optionally unread-only. */
export const list = query({
  args: {
    unreadOnly: v.optional(v.boolean()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);

    if (args.unreadOnly) {
      return ctx.db
        .query("notifications")
        .withIndex("by_employee_read", (q) =>
          q.eq("employeeId", me._id).eq("readAt", undefined),
        )
        .order("desc")
        .take(args.limit ?? 100);
    }

    return ctx.db
      .query("notifications")
      .withIndex("by_employee", (q) => q.eq("employeeId", me._id))
      .order("desc")
      .take(args.limit ?? 100);
  },
});

export const markRead = mutation({
  args: { notificationId: v.id("notifications") },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const notification = await ctx.db.get(args.notificationId);

    if (!notification) return { ok: true };
    // Notification ids are guessable in principle; ownership is checked so one
    // employee cannot mark (or probe) another person's tray.
    if (notification.employeeId !== me._id) forbidden();

    if (!notification.readAt) {
      await ctx.db.patch(args.notificationId, { readAt: Date.now() });
    }
    return { ok: true };
  },
});

export const markAllRead = mutation({
  args: {},
  handler: async (ctx) => {
    const me = await requireEmployee(ctx);
    const unread = await ctx.db
      .query("notifications")
      .withIndex("by_employee_read", (q) =>
        q.eq("employeeId", me._id).eq("readAt", undefined),
      )
      .collect();

    const now = Date.now();
    await Promise.all(
      unread.map((notification) =>
        ctx.db.patch(notification._id, { readAt: now }),
      ),
    );

    return { count: unread.length };
  },
});

export const remove = mutation({
  args: { notificationId: v.id("notifications") },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const notification = await ctx.db.get(args.notificationId);
    if (!notification) return { ok: true };
    if (notification.employeeId !== me._id) forbidden();

    await ctx.db.delete(args.notificationId);
    return { ok: true };
  },
});
