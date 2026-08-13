import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import {
  requireEmployee,
  requireCapability,
  can,
  forbidden,
  notFound,
  invalid,
} from "./lib/guards";
import { notify, broadcast } from "./lib/notify";
import { loadEmployeeMap } from "./employees";
import { TICKET_SLA_HOURS, type TaskPriority } from "./lib/domain";

const ticketStatus = v.union(
  v.literal("open"),
  v.literal("in_progress"),
  v.literal("waiting"),
  v.literal("resolved"),
  v.literal("closed"),
);

const ticketCategory = v.union(
  v.literal("technical"),
  v.literal("hr"),
  v.literal("administrative"),
  v.literal("operational"),
  v.literal("finance"),
  v.literal("facilities"),
);

const priority = v.union(
  v.literal("low"),
  v.literal("medium"),
  v.literal("high"),
  v.literal("urgent"),
);

/**
 * Sequential human-facing reference, e.g. THT-1042.
 *
 * Derived from the current row count plus a base, so numbers stay short and
 * readable rather than exposing a database id in support conversations.
 */
async function nextTicketNumber(ctx: MutationCtx): Promise<string> {
  const existing = await ctx.db.query("tickets").collect();
  return `THT-${1000 + existing.length + 1}`;
}

export const list = query({
  args: {
    status: v.optional(ticketStatus),
    category: v.optional(ticketCategory),
    priority: v.optional(priority),
    assignedToMe: v.optional(v.boolean()),
    mineOnly: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const handlesTickets = can(me, "ticket.assign");

    const all = await ctx.db.query("tickets").order("desc").collect();

    const filtered = all.filter((ticket) => {
      // An employee sees their own tickets and any assigned to them; support
      // staff see the whole queue.
      const visible =
        handlesTickets ||
        ticket.requesterId === me._id ||
        ticket.assigneeId === me._id;
      if (!visible) return false;

      if (args.status && ticket.status !== args.status) return false;
      if (args.category && ticket.category !== args.category) return false;
      if (args.priority && ticket.priority !== args.priority) return false;
      if (args.assignedToMe && ticket.assigneeId !== me._id) return false;
      if (args.mineOnly && ticket.requesterId !== me._id) return false;
      return true;
    });

    const employees = await loadEmployeeMap(ctx, [
      ...filtered.map((t) => t.requesterId),
      ...filtered.map((t) => t.assigneeId),
    ]);

    const messages = await ctx.db.query("ticketMessages").collect();
    const replyCounts = new Map<string, number>();
    for (const message of messages) {
      replyCounts.set(message.ticketId, (replyCounts.get(message.ticketId) ?? 0) + 1);
    }

    return filtered.map((ticket) => ({
      ...ticket,
      requester: employees.get(ticket.requesterId) ?? null,
      assignee: ticket.assigneeId ? (employees.get(ticket.assigneeId) ?? null) : null,
      replyCount: replyCounts.get(ticket._id) ?? 0,
      isOwn: ticket.requesterId === me._id,
      canAssign: handlesTickets,
    }));
  },
});

export const get = query({
  args: { ticketId: v.id("tickets") },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const ticket = await ctx.db.get(args.ticketId);
    if (!ticket) return null;

    const handlesTickets = can(me, "ticket.assign");
    const isParticipant =
      ticket.requesterId === me._id || ticket.assigneeId === me._id;
    if (!handlesTickets && !isParticipant) {
      forbidden("You do not have access to this ticket.");
    }

    const messages = await ctx.db
      .query("ticketMessages")
      .withIndex("by_ticket", (q) => q.eq("ticketId", args.ticketId))
      .order("asc")
      .collect();

    // Internal notes are for the support side only — the requester must never
    // receive them, so they are filtered server-side rather than hidden in CSS.
    const visibleMessages = handlesTickets
      ? messages
      : messages.filter((message) => !message.internal);

    const employees = await loadEmployeeMap(ctx, [
      ticket.requesterId,
      ticket.assigneeId,
      ...visibleMessages.map((m) => m.authorId),
    ]);

    const attachments = await Promise.all(
      (ticket.attachments ?? []).map(async (attachment) => ({
        ...attachment,
        url: await ctx.storage.getUrl(attachment.storageId),
      })),
    );

    return {
      ...ticket,
      attachments,
      requester: employees.get(ticket.requesterId) ?? null,
      assignee: ticket.assigneeId ? (employees.get(ticket.assigneeId) ?? null) : null,
      messages: visibleMessages.map((message) => ({
        ...message,
        author: employees.get(message.authorId) ?? null,
      })),
      isOwn: ticket.requesterId === me._id,
      canAssign: handlesTickets,
      canResolve: can(me, "ticket.resolve") || ticket.assigneeId === me._id,
      canPostInternal: handlesTickets,
    };
  },
});

export const create = mutation({
  args: {
    subject: v.string(),
    description: v.string(),
    category: ticketCategory,
    priority,
    attachments: v.optional(
      v.array(
        v.object({
          storageId: v.id("_storage"),
          name: v.string(),
          size: v.number(),
          contentType: v.optional(v.string()),
        }),
      ),
    ),
  },
  handler: async (ctx, args) => {
    const me = await requireCapability(ctx, "ticket.create");

    if (!args.subject.trim()) invalid("Give the enquiry a subject.");
    if (!args.description.trim()) invalid("Describe the issue.");

    const now = Date.now();
    const ticketNumber = await nextTicketNumber(ctx);
    const ticketId = await ctx.db.insert("tickets", {
      ticketNumber,
      subject: args.subject.trim(),
      description: args.description.trim(),
      category: args.category,
      priority: args.priority,
      status: "open",
      requesterId: me._id,
      departmentId: me.departmentId,
      attachments: args.attachments?.map((attachment) => ({
        ...attachment,
        uploadedBy: me._id,
        uploadedAt: now,
      })),
      slaDueAt: now + TICKET_SLA_HOURS[args.priority as TaskPriority] * 3600_000,
      slaBreached: false,
    });

    // Route to whoever handles this category rather than a generic queue.
    const staff = await ctx.db.query("employees").collect();
    const handlers = staff.filter((employee) => {
      if (employee.status !== "active") return false;
      if (employee.role === "admin") return true;
      if (args.category === "hr") return employee.role === "hr";
      if (args.category === "finance") return employee.role === "accounting";
      return false;
    });

    if (handlers.length > 0) {
      await notify(ctx, {
        to: handlers.map((h) => h._id),
        type: "ticket_created",
        title: `New ${args.priority} priority enquiry`,
        body: args.subject.trim(),
        href: `/support/${ticketId}`,
        entityType: "tickets",
        entityId: ticketId,
        actorId: me._id,
      });
    }

    // Reference and category only: an enquiry subject is often personal, and the
    // people who need it already have it in their own notification.
    await broadcast(ctx, {
      title: "A support enquiry was raised",
      body: `${ticketNumber} — ${args.category} enquiry, ${args.priority} priority.`,
      href: `/support/${ticketId}`,
      entityType: "tickets",
      entityId: ticketId,
      actorId: me._id,
    });

    return ticketId;
  },
});

export const reply = mutation({
  args: {
    ticketId: v.id("tickets"),
    body: v.string(),
    internal: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const ticket = await ctx.db.get(args.ticketId);
    if (!ticket) notFound("Ticket");

    const handlesTickets = can(me, "ticket.assign");
    const isParticipant =
      ticket.requesterId === me._id || ticket.assigneeId === me._id;
    if (!handlesTickets && !isParticipant) forbidden();

    if (args.internal && !handlesTickets) {
      forbidden("You cannot post internal notes.");
    }
    if (!args.body.trim()) invalid("The reply is empty.");

    await ctx.db.insert("ticketMessages", {
      ticketId: args.ticketId,
      authorId: me._id,
      body: args.body.trim(),
      internal: args.internal ?? false,
    });

    // First response from the support side stops the SLA clock.
    const patch: Record<string, unknown> = {};
    if (!ticket.firstResponseAt && me._id !== ticket.requesterId && !args.internal) {
      patch.firstResponseAt = Date.now();
    }
    if (ticket.status === "open" && me._id !== ticket.requesterId) {
      patch.status = "in_progress";
    }
    // A reply from the requester on a waiting ticket puts it back in the queue.
    if (ticket.status === "waiting" && me._id === ticket.requesterId) {
      patch.status = "in_progress";
    }
    if (Object.keys(patch).length > 0) {
      await ctx.db.patch(args.ticketId, patch);
    }

    if (!args.internal) {
      const recipients = [ticket.requesterId, ticket.assigneeId].filter(
        (id): id is NonNullable<typeof id> => Boolean(id),
      );
      await notify(ctx, {
        to: recipients,
        type: "ticket_replied",
        title: `Reply on ${ticket.ticketNumber}`,
        body: ticket.subject,
        href: `/support/${args.ticketId}`,
        entityType: "tickets",
        entityId: args.ticketId,
        actorId: me._id,
      });
    }

    return { ok: true };
  },
});

export const assign = mutation({
  args: {
    ticketId: v.id("tickets"),
    assigneeId: v.optional(v.id("employees")),
  },
  handler: async (ctx, args) => {
    const me = await requireCapability(ctx, "ticket.assign");
    const ticket = await ctx.db.get(args.ticketId);
    if (!ticket) notFound("Ticket");

    await ctx.db.patch(args.ticketId, {
      assigneeId: args.assigneeId,
      ...(ticket.status === "open" && args.assigneeId
        ? { status: "in_progress" as const }
        : {}),
    });

    if (args.assigneeId) {
      await notify(ctx, {
        to: args.assigneeId,
        type: "ticket_created",
        title: `Ticket ${ticket.ticketNumber} assigned to you`,
        body: ticket.subject,
        href: `/support/${args.ticketId}`,
        entityType: "tickets",
        entityId: args.ticketId,
        actorId: me._id,
      });
    }

    return { ok: true };
  },
});

export const setStatus = mutation({
  args: { ticketId: v.id("tickets"), status: ticketStatus },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const ticket = await ctx.db.get(args.ticketId);
    if (!ticket) notFound("Ticket");

    const mayChange =
      can(me, "ticket.resolve") ||
      ticket.assigneeId === me._id ||
      // The requester may close their own ticket, but not resolve it — that is
      // the support side's call.
      (ticket.requesterId === me._id && args.status === "closed");
    if (!mayChange) forbidden("You cannot change this ticket's status.");

    await ctx.db.patch(args.ticketId, {
      status: args.status,
      ...(args.status === "resolved" ? { resolvedAt: Date.now() } : {}),
      ...(args.status === "closed" ? { closedAt: Date.now() } : {}),
    });

    if (args.status === "resolved" && ticket.requesterId !== me._id) {
      await notify(ctx, {
        to: ticket.requesterId,
        type: "ticket_resolved",
        title: `${ticket.ticketNumber} resolved`,
        body: ticket.subject,
        href: `/support/${args.ticketId}`,
        entityType: "tickets",
        entityId: args.ticketId,
        actorId: me._id,
      });
    }

    if (args.status === "resolved" || args.status === "closed") {
      await broadcast(ctx, {
        title: `A support enquiry was ${args.status}`,
        body: `${ticket.ticketNumber} — ${ticket.category} enquiry.`,
        href: `/support/${args.ticketId}`,
        entityType: "tickets",
        entityId: args.ticketId,
        actorId: me._id,
      });
    }

    return { ok: true };
  },
});

/** Queue health for the support dashboard. */
export const summary = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireEmployee(ctx);
    const handlesTickets = can(me, "ticket.assign");

    const all = await ctx.db.query("tickets").collect();
    const scoped = all.filter(
      (ticket) =>
        handlesTickets ||
        ticket.requesterId === me._id ||
        ticket.assigneeId === me._id,
    );

    const byStatus = {
      open: 0,
      in_progress: 0,
      waiting: 0,
      resolved: 0,
      closed: 0,
    };
    for (const ticket of scoped) byStatus[ticket.status] += 1;

    const active = scoped.filter(
      (t) => t.status !== "resolved" && t.status !== "closed",
    );

    return {
      byStatus,
      total: scoped.length,
      active: active.length,
      breached: active.filter((t) => t.slaBreached).length,
      unassigned: handlesTickets
        ? active.filter((t) => !t.assigneeId).length
        : 0,
      mine: scoped.filter((t) => t.assigneeId === me._id && t.status !== "closed")
        .length,
    };
  },
});
