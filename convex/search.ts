import { v } from "convex/values";
import { query } from "./_generated/server";
import { requireEmployee, can, scopeFor } from "./lib/guards";

/**
 * Command-palette search across tasks, customers and tickets.
 *
 * Each slice is scoped to what the caller may actually see, so search can never
 * become a way to discover records the corresponding list view would hide — a
 * common leak when search is bolted on as a separate index.
 */
export const global = query({
  args: { term: v.string() },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const term = args.term.trim();

    if (term.length < 2) {
      return { tasks: [], customers: [], tickets: [] };
    }

    const taskScope = scopeFor(me, "task.read.own", "task.read.team", "task.read.all");

    const taskMatches = await ctx.db
      .query("tasks")
      .withSearchIndex("search_title", (q) => q.search("title", term))
      .take(20);

    const tasks = [];
    for (const task of taskMatches) {
      if (taskScope === "all") {
        tasks.push(task);
      } else if (task.assigneeId === me._id || task.creatorId === me._id) {
        tasks.push(task);
      } else if (taskScope === "team" && task.assigneeId) {
        const assignee = await ctx.db.get(task.assigneeId);
        if (assignee?.managerId === me._id) tasks.push(task);
      }
      if (tasks.length >= 5) break;
    }

    const customers = can(me, "customer.read")
      ? await ctx.db
          .query("customers")
          .withSearchIndex("search_name", (q) => q.search("name", term))
          .take(5)
      : [];

    const ticketMatches = await ctx.db
      .query("tickets")
      .withSearchIndex("search_subject", (q) => q.search("subject", term))
      .take(20);

    const tickets = ticketMatches
      .filter(
        (ticket) =>
          can(me, "ticket.assign") ||
          ticket.requesterId === me._id ||
          ticket.assigneeId === me._id,
      )
      .slice(0, 5);

    return {
      tasks: tasks.map((t) => ({
        _id: t._id,
        title: t.title,
        status: t.status,
      })),
      customers: customers.map((c) => ({
        _id: c._id,
        name: c.name,
        type: c.type,
      })),
      tickets: tickets.map((t) => ({
        _id: t._id,
        subject: t.subject,
        ticketNumber: t.ticketNumber,
      })),
    };
  },
});
