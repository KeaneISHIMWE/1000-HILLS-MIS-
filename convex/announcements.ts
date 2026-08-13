import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import {
  requireEmployee,
  requireCapability,
  can,
  notFound,
  invalid,
  forbidden,
} from "./lib/guards";
import { notify } from "./lib/notify";
import { loadEmployeeMap } from "./employees";

const category = v.union(
  v.literal("general"),
  v.literal("policy"),
  v.literal("event"),
  v.literal("urgent"),
);

const role = v.union(
  v.literal("employee"),
  v.literal("manager"),
  v.literal("hr"),
  v.literal("accounting"),
  v.literal("admin"),
);

/**
 * Whether an announcement targets a given employee.
 *
 * Empty audience arrays mean "everyone". When both are set the announcement
 * reaches anyone matching either, which is what people expect from "Engineering
 * and all managers".
 */
function targets(
  announcement: Doc<"announcements">,
  employee: Doc<"employees">,
): boolean {
  const departments = announcement.audienceDepartments ?? [];
  const roles = announcement.audienceRoles ?? [];
  if (departments.length === 0 && roles.length === 0) return true;

  const byDepartment =
    employee.departmentId !== undefined &&
    departments.includes(employee.departmentId);
  const byRole = roles.includes(employee.role);
  return byDepartment || byRole;
}

export const list = query({
  args: { category: v.optional(category), unreadOnly: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const now = Date.now();

    const all = await ctx.db
      .query("announcements")
      .withIndex("by_published")
      .order("desc")
      .collect();

    const visible = all.filter((announcement) => {
      if (announcement.publishedAt > now) return false;
      if (announcement.expiresAt && announcement.expiresAt < now) return false;
      if (args.category && announcement.category !== args.category) return false;
      return targets(announcement, me);
    });

    const reads = await ctx.db
      .query("announcementReads")
      .withIndex("by_employee", (q) => q.eq("employeeId", me._id))
      .collect();
    const readIds = new Set(reads.map((r) => r.announcementId));

    const authors = await loadEmployeeMap(ctx, visible.map((a) => a.authorId));

    const decorated = await Promise.all(
      visible.map(async (announcement) => ({
        ...announcement,
        author: authors.get(announcement.authorId) ?? null,
        isRead: readIds.has(announcement._id),
        attachments: await Promise.all(
          (announcement.attachments ?? []).map(async (attachment) => ({
            ...attachment,
            url: await ctx.storage.getUrl(attachment.storageId),
          })),
        ),
      })),
    );

    const filtered = args.unreadOnly ? decorated.filter((a) => !a.isRead) : decorated;

    // Pinned first, then newest — unread ordering is handled visually so the
    // list does not reshuffle under the reader as they mark things read.
    return filtered.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.publishedAt - a.publishedAt;
    });
  },
});

export const unreadCount = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireEmployee(ctx);
    const now = Date.now();

    const [all, reads] = await Promise.all([
      ctx.db.query("announcements").collect(),
      ctx.db
        .query("announcementReads")
        .withIndex("by_employee", (q) => q.eq("employeeId", me._id))
        .collect(),
    ]);

    const readIds = new Set(reads.map((r) => r.announcementId));

    return all.filter(
      (announcement) =>
        announcement.publishedAt <= now &&
        (!announcement.expiresAt || announcement.expiresAt >= now) &&
        targets(announcement, me) &&
        !readIds.has(announcement._id),
    ).length;
  },
});

export const markRead = mutation({
  args: { announcementId: v.id("announcements") },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);

    const existing = await ctx.db
      .query("announcementReads")
      .withIndex("by_announcement_employee", (q) =>
        q.eq("announcementId", args.announcementId).eq("employeeId", me._id),
      )
      .unique();

    if (!existing) {
      await ctx.db.insert("announcementReads", {
        announcementId: args.announcementId,
        employeeId: me._id,
        readAt: Date.now(),
      });
    }

    return { ok: true };
  },
});

export const publish = mutation({
  args: {
    title: v.string(),
    body: v.string(),
    category,
    audienceDepartments: v.optional(v.array(v.id("departments"))),
    audienceRoles: v.optional(v.array(role)),
    pinned: v.optional(v.boolean()),
    publishedAt: v.optional(v.number()),
    expiresAt: v.optional(v.number()),
    eventAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const me = await requireCapability(ctx, "announcement.publish");

    if (!args.title.trim()) invalid("An announcement needs a title.");
    if (!args.body.trim()) invalid("An announcement needs a body.");

    const publishedAt = args.publishedAt ?? Date.now();

    const announcementId = await ctx.db.insert("announcements", {
      title: args.title.trim(),
      body: args.body.trim(),
      category: args.category,
      authorId: me._id,
      audienceDepartments: args.audienceDepartments,
      audienceRoles: args.audienceRoles,
      pinned: args.pinned ?? false,
      publishedAt,
      expiresAt: args.expiresAt,
      eventAt: args.eventAt,
    });

    // Notify immediately only if it is live now; scheduled ones are picked up
    // by the reader when they land, not announced in advance.
    if (publishedAt <= Date.now()) {
      const announcement = await ctx.db.get(announcementId);
      const staff = await ctx.db.query("employees").collect();
      const recipients = staff
        .filter((e) => e.status === "active" && announcement && targets(announcement, e))
        .map((e) => e._id);

      if (recipients.length > 0) {
        await notify(ctx, {
          to: recipients,
          type: "announcement_published",
          title: args.category === "urgent" ? "Urgent announcement" : "New announcement",
          body: args.title.trim(),
          href: "/announcements",
          entityType: "announcements",
          entityId: announcementId,
          actorId: me._id,
        });
      }
    }

    return announcementId;
  },
});

export const togglePin = mutation({
  args: { announcementId: v.id("announcements") },
  handler: async (ctx, args) => {
    await requireCapability(ctx, "announcement.publish");
    const announcement = await ctx.db.get(args.announcementId);
    if (!announcement) notFound("Announcement");

    await ctx.db.patch(args.announcementId, { pinned: !announcement.pinned });
    return { ok: true };
  },
});

export const remove = mutation({
  args: { announcementId: v.id("announcements") },
  handler: async (ctx, args) => {
    const me = await requireCapability(ctx, "announcement.publish");
    const announcement = await ctx.db.get(args.announcementId);
    if (!announcement) notFound("Announcement");

    // An author can remove their own; removing someone else's is an admin act.
    if (announcement.authorId !== me._id && !can(me, "settings.manage")) {
      forbidden("You may only delete announcements you published.");
    }

    const reads = await ctx.db
      .query("announcementReads")
      .withIndex("by_employee")
      .collect();

    await Promise.all(
      reads
        .filter((read) => read.announcementId === args.announcementId)
        .map((read) => ctx.db.delete(read._id)),
    );

    await ctx.db.delete(args.announcementId);
    return { ok: true };
  },
});
