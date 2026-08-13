import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { broadcast } from "./lib/notify";
import {
  requireCapability,
  can,
  forbidden,
  notFound,
  invalid,
} from "./lib/guards";
import { loadEmployeeMap } from "./employees";
import { DEAL_STAGE_META, CURRENCY, type DealStage } from "./lib/domain";

const customerType = v.union(v.literal("lead"), v.literal("customer"));

const dealStage = v.union(
  v.literal("qualification"),
  v.literal("proposal"),
  v.literal("negotiation"),
  v.literal("won"),
  v.literal("lost"),
);

const noteKind = v.union(
  v.literal("note"),
  v.literal("call"),
  v.literal("meeting"),
  v.literal("site_visit"),
);

export const list = query({
  args: {
    type: v.optional(customerType),
    ownerId: v.optional(v.id("employees")),
    mineOnly: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const me = await requireCapability(ctx, "customer.read");

    const all = await ctx.db.query("customers").order("desc").collect();
    const filtered = all.filter((customer) => {
      if (customer.archivedAt) return false;
      if (args.type && customer.type !== args.type) return false;
      if (args.ownerId && customer.ownerId !== args.ownerId) return false;
      if (args.mineOnly && customer.ownerId !== me._id) return false;
      return true;
    });

    const employees = await loadEmployeeMap(ctx, filtered.map((c) => c.ownerId));
    const deals = await ctx.db.query("deals").collect();

    // Open pipeline value per customer, for the list column.
    const dealSummary = new Map<string, { open: number; value: number; won: number }>();
    for (const deal of deals) {
      const entry = dealSummary.get(deal.customerId) ?? { open: 0, value: 0, won: 0 };
      if (deal.stage === "won") {
        entry.won += deal.value;
      } else if (deal.stage !== "lost") {
        entry.open += 1;
        entry.value += deal.value;
      }
      dealSummary.set(deal.customerId, entry);
    }

    return filtered.map((customer) => ({
      ...customer,
      owner: customer.ownerId ? (employees.get(customer.ownerId) ?? null) : null,
      openDeals: dealSummary.get(customer._id)?.open ?? 0,
      pipelineValue: dealSummary.get(customer._id)?.value ?? 0,
      wonValue: dealSummary.get(customer._id)?.won ?? 0,
      canEdit: can(me, "customer.write"),
    }));
  },
});

export const get = query({
  args: { customerId: v.id("customers") },
  handler: async (ctx, args) => {
    const me = await requireCapability(ctx, "customer.read");
    const customer = await ctx.db.get(args.customerId);
    if (!customer) return null;

    const [deals, notes, followUps] = await Promise.all([
      ctx.db
        .query("deals")
        .withIndex("by_customer", (q) => q.eq("customerId", args.customerId))
        .collect(),
      ctx.db
        .query("customerNotes")
        .withIndex("by_customer", (q) => q.eq("customerId", args.customerId))
        .order("desc")
        .collect(),
      ctx.db
        .query("followUps")
        .withIndex("by_customer", (q) => q.eq("customerId", args.customerId))
        .collect(),
    ]);

    const employees = await loadEmployeeMap(ctx, [
      customer.ownerId,
      ...deals.map((d) => d.ownerId),
      ...notes.map((n) => n.authorId),
      ...followUps.map((f) => f.assigneeId),
    ]);

    return {
      ...customer,
      owner: customer.ownerId ? (employees.get(customer.ownerId) ?? null) : null,
      deals: deals
        .map((deal) => ({
          ...deal,
          owner: deal.ownerId ? (employees.get(deal.ownerId) ?? null) : null,
        }))
        .sort((a, b) => b._creationTime - a._creationTime),
      notes: notes.map((note) => ({
        ...note,
        author: employees.get(note.authorId) ?? null,
      })),
      followUps: followUps
        .map((followUp) => ({
          ...followUp,
          assignee: employees.get(followUp.assigneeId) ?? null,
        }))
        .sort((a, b) => a.dueDate - b.dueDate),
      canEdit: can(me, "customer.write"),
    };
  },
});

/** Deals grouped by stage, for the CRM pipeline board. */
export const pipeline = query({
  args: { ownerId: v.optional(v.id("employees")) },
  handler: async (ctx, args) => {
    await requireCapability(ctx, "customer.read");

    const deals = await ctx.db.query("deals").collect();
    const filtered = args.ownerId
      ? deals.filter((d) => d.ownerId === args.ownerId)
      : deals;

    const customerIds = Array.from(new Set(filtered.map((d) => d.customerId)));
    const customers = await Promise.all(customerIds.map((id) => ctx.db.get(id)));
    const customerMap = new Map(
      customers
        .filter((c): c is Doc<"customers"> => Boolean(c))
        .map((c) => [c._id, c]),
    );

    const employees = await loadEmployeeMap(ctx, filtered.map((d) => d.ownerId));

    const stages = Object.keys(DEAL_STAGE_META) as DealStage[];

    return stages.map((stage) => {
      const inStage = filtered
        .filter((deal) => deal.stage === stage)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        .map((deal) => ({
          ...deal,
          customerName: customerMap.get(deal.customerId)?.name ?? "Unknown",
          owner: deal.ownerId ? (employees.get(deal.ownerId) ?? null) : null,
        }));

      return {
        stage,
        label: DEAL_STAGE_META[stage].label,
        deals: inStage,
        count: inStage.length,
        value: inStage.reduce((sum, deal) => sum + deal.value, 0),
      };
    });
  },
});

export const createCustomer = mutation({
  args: {
    name: v.string(),
    type: customerType,
    industry: v.optional(v.string()),
    email: v.optional(v.string()),
    phone: v.optional(v.string()),
    website: v.optional(v.string()),
    address: v.optional(v.string()),
    contactPerson: v.optional(v.string()),
    contactRole: v.optional(v.string()),
    ownerId: v.optional(v.id("employees")),
    source: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const me = await requireCapability(ctx, "customer.write");
    if (!args.name.trim()) invalid("A customer needs a name.");

    if (args.ownerId && args.ownerId !== me._id && !can(me, "customer.assign")) {
      forbidden("You may only assign customers to yourself.");
    }

    const customerId = await ctx.db.insert("customers", {
      name: args.name.trim(),
      type: args.type,
      industry: args.industry?.trim(),
      email: args.email?.trim().toLowerCase(),
      phone: args.phone?.trim(),
      website: args.website?.trim(),
      address: args.address?.trim(),
      contactPerson: args.contactPerson?.trim(),
      contactRole: args.contactRole?.trim(),
      ownerId: args.ownerId ?? me._id,
      source: args.source?.trim(),
      healthScore: 70,
    });

    // Announced to the portal that holds the module, and to nobody else — a
    // notification body is readable by whoever receives it, so broadcasting a
    // customer name company-wide would undo the restriction on the page itself.
    await broadcast(ctx, {
      title: args.type === "lead" ? "A lead was added" : "A customer was added",
      body: args.name.trim(),
      href: `/customers/${customerId}`,
      entityType: "customers",
      entityId: customerId,
      actorId: me._id,
      requires: "customer.read",
    });

    return customerId;
  },
});

export const updateCustomer = mutation({
  args: {
    customerId: v.id("customers"),
    name: v.optional(v.string()),
    type: v.optional(customerType),
    industry: v.optional(v.string()),
    email: v.optional(v.string()),
    phone: v.optional(v.string()),
    website: v.optional(v.string()),
    address: v.optional(v.string()),
    contactPerson: v.optional(v.string()),
    contactRole: v.optional(v.string()),
    ownerId: v.optional(v.id("employees")),
    healthScore: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const me = await requireCapability(ctx, "customer.write");
    const { customerId, ...updates } = args;

    const customer = await ctx.db.get(customerId);
    if (!customer) notFound("Customer");

    if (
      updates.ownerId &&
      updates.ownerId !== customer.ownerId &&
      !can(me, "customer.assign")
    ) {
      forbidden("You do not have permission to reassign customers.");
    }

    await ctx.db.patch(
      customerId,
      Object.fromEntries(
        Object.entries(updates).filter(([, value]) => value !== undefined),
      ),
    );

    return { ok: true };
  },
});

export const createDeal = mutation({
  args: {
    customerId: v.id("customers"),
    title: v.string(),
    value: v.number(),
    stage: dealStage,
    expectedCloseDate: v.optional(v.number()),
    ownerId: v.optional(v.id("employees")),
  },
  handler: async (ctx, args) => {
    const me = await requireCapability(ctx, "customer.write");
    if (!args.title.trim()) invalid("A deal needs a title.");
    if (args.value < 0) invalid("Deal value cannot be negative.");

    return ctx.db.insert("deals", {
      customerId: args.customerId,
      title: args.title.trim(),
      value: args.value,
      currency: CURRENCY,
      stage: args.stage,
      probability: DEAL_STAGE_META[args.stage].probability,
      expectedCloseDate: args.expectedCloseDate,
      ownerId: args.ownerId ?? me._id,
      order: Date.now(),
    });
  },
});

/** Pipeline drag-and-drop. Probability follows the stage automatically. */
export const setDealStage = mutation({
  args: {
    dealId: v.id("deals"),
    stage: dealStage,
    lostReason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const me = await requireCapability(ctx, "customer.write");
    const deal = await ctx.db.get(args.dealId);
    if (!deal) notFound("Deal");

    if (args.stage === "lost" && !args.lostReason?.trim() && !deal.lostReason) {
      invalid("Record why the deal was lost.");
    }

    await ctx.db.patch(args.dealId, {
      stage: args.stage,
      probability: DEAL_STAGE_META[args.stage].probability,
      closedAt:
        args.stage === "won" || args.stage === "lost" ? Date.now() : undefined,
      ...(args.lostReason ? { lostReason: args.lostReason.trim() } : {}),
      order: Date.now(),
    });

    if (args.stage === "won" || args.stage === "lost") {
      await broadcast(ctx, {
        title: `A deal was ${args.stage}`,
        body: deal.title,
        href: `/customers/${deal.customerId}`,
        entityType: "deals",
        entityId: args.dealId,
        actorId: me._id,
        requires: "customer.read",
      });
    }

    return { ok: true };
  },
});

export const addNote = mutation({
  args: {
    customerId: v.id("customers"),
    kind: noteKind,
    body: v.string(),
    dealId: v.optional(v.id("deals")),
    occurredAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const me = await requireCapability(ctx, "customer.write");
    if (!args.body.trim()) invalid("The note is empty.");

    return ctx.db.insert("customerNotes", {
      customerId: args.customerId,
      dealId: args.dealId,
      authorId: me._id,
      kind: args.kind,
      body: args.body.trim(),
      occurredAt: args.occurredAt ?? Date.now(),
    });
  },
});

export const addFollowUp = mutation({
  args: {
    customerId: v.id("customers"),
    dealId: v.optional(v.id("deals")),
    assigneeId: v.optional(v.id("employees")),
    dueDate: v.number(),
    note: v.string(),
  },
  handler: async (ctx, args) => {
    const me = await requireCapability(ctx, "customer.write");
    if (!args.note.trim()) invalid("Describe the follow-up.");

    return ctx.db.insert("followUps", {
      customerId: args.customerId,
      dealId: args.dealId,
      assigneeId: args.assigneeId ?? me._id,
      dueDate: args.dueDate,
      note: args.note.trim(),
    });
  },
});

export const completeFollowUp = mutation({
  args: { followUpId: v.id("followUps") },
  handler: async (ctx, args) => {
    await requireCapability(ctx, "customer.write");
    await ctx.db.patch(args.followUpId, { completedAt: Date.now() });
    return { ok: true };
  },
});

/** Headline CRM numbers for the customers page. */
export const summary = query({
  args: {},
  handler: async (ctx) => {
    await requireCapability(ctx, "customer.read");

    const [customers, deals] = await Promise.all([
      ctx.db.query("customers").collect(),
      ctx.db.query("deals").collect(),
    ]);

    const active = customers.filter((c) => !c.archivedAt);
    const open = deals.filter((d) => d.stage !== "won" && d.stage !== "lost");
    const won = deals.filter((d) => d.stage === "won");
    const closed = deals.filter((d) => d.stage === "won" || d.stage === "lost");

    return {
      customers: active.filter((c) => c.type === "customer").length,
      leads: active.filter((c) => c.type === "lead").length,
      openDeals: open.length,
      pipelineValue: open.reduce((sum, d) => sum + d.value, 0),
      // Probability-adjusted, which is the number worth planning against.
      weightedValue: Math.round(
        open.reduce((sum, d) => sum + d.value * (d.probability / 100), 0),
      ),
      wonValue: won.reduce((sum, d) => sum + d.value, 0),
      winRate:
        closed.length > 0 ? Math.round((won.length / closed.length) * 100) : 0,
    };
  },
});
