import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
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

const goalLevel = v.union(
  v.literal("company"),
  v.literal("department"),
  v.literal("team"),
  v.literal("individual"),
);

const goalStatus = v.union(
  v.literal("on_track"),
  v.literal("at_risk"),
  v.literal("off_track"),
  v.literal("completed"),
);

const metricType = v.union(
  v.literal("number"),
  v.literal("percent"),
  v.literal("currency"),
  v.literal("boolean"),
);

/** Which capability a given goal level requires to create or edit. */
function levelCapability(level: Doc<"goals">["level"]) {
  if (level === "company") return "goal.write.company" as const;
  if (level === "department" || level === "team") return "goal.write.department" as const;
  return "goal.write.own" as const;
}

/**
 * Recomputes a goal's progress from its key results and derives its status.
 *
 * Progress is stored rather than computed at read time so the dashboard can
 * chart it without loading every key result, and so a goal with no key results
 * can still be tracked manually.
 */
async function recalculateGoal(ctx: MutationCtx, goalId: Id<"goals">) {
  const goal = await ctx.db.get(goalId);
  if (!goal) return;

  const keyResults = await ctx.db
    .query("keyResults")
    .withIndex("by_goal", (q) => q.eq("goalId", goalId))
    .collect();

  if (keyResults.length === 0) return;

  const progress =
    keyResults.reduce((sum, kr) => {
      const span = kr.targetValue - kr.startValue;
      // A zero span means the target was already met at the start.
      if (span === 0) return sum + (kr.currentValue >= kr.targetValue ? 100 : 0);
      const pct = ((kr.currentValue - kr.startValue) / span) * 100;
      return sum + Math.max(0, Math.min(100, pct));
    }, 0) / keyResults.length;

  const rounded = Math.round(progress);

  // Status is derived by comparing progress against elapsed time — a goal 20%
  // done with 80% of its window gone is off track even though nothing failed.
  let status: Doc<"goals">["status"] = goal.status;
  if (goal.status !== "completed") {
    if (rounded >= 100) {
      status = "completed";
    } else {
      const now = Date.now();
      const elapsed =
        (now - goal.startDate) / Math.max(1, goal.deadline - goal.startDate);
      const expected = Math.max(0, Math.min(1, elapsed)) * 100;
      const shortfall = expected - rounded;
      status = shortfall > 25 ? "off_track" : shortfall > 10 ? "at_risk" : "on_track";
    }
  }

  await ctx.db.patch(goalId, {
    progress: rounded,
    status,
    ...(status === "completed" && !goal.completedAt ? { completedAt: Date.now() } : {}),
  });
}

export const list = query({
  args: {
    level: v.optional(goalLevel),
    ownerId: v.optional(v.id("employees")),
    departmentId: v.optional(v.id("departments")),
    status: v.optional(goalStatus),
    mineOnly: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);

    // Goals are transparent by design — everyone can see company direction.
    // Editing is what is gated, not reading.
    const all = await ctx.db.query("goals").order("desc").collect();

    const filtered = all.filter((goal) => {
      if (args.level && goal.level !== args.level) return false;
      if (args.status && goal.status !== args.status) return false;
      if (args.ownerId && goal.ownerId !== args.ownerId) return false;
      if (args.departmentId && goal.departmentId !== args.departmentId) return false;
      if (args.mineOnly && goal.ownerId !== me._id) return false;
      return true;
    });

    const employees = await loadEmployeeMap(ctx, filtered.map((g) => g.ownerId));
    const departments = await ctx.db.query("departments").collect();
    const departmentNames = new Map(departments.map((d) => [d._id, d.name]));

    const keyResults = await ctx.db.query("keyResults").collect();
    const krCounts = new Map<string, number>();
    for (const kr of keyResults) {
      krCounts.set(kr.goalId, (krCounts.get(kr.goalId) ?? 0) + 1);
    }

    return filtered.map((goal) => ({
      ...goal,
      owner: employees.get(goal.ownerId) ?? null,
      departmentName: goal.departmentId
        ? (departmentNames.get(goal.departmentId) ?? null)
        : null,
      keyResultCount: krCounts.get(goal._id) ?? 0,
      canEdit:
        goal.ownerId === me._id
          ? can(me, "goal.write.own")
          : can(me, levelCapability(goal.level)),
    }));
  },
});

export const get = query({
  args: { goalId: v.id("goals") },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const goal = await ctx.db.get(args.goalId);
    if (!goal) return null;

    const [keyResults, children, owner, department] = await Promise.all([
      ctx.db
        .query("keyResults")
        .withIndex("by_goal", (q) => q.eq("goalId", args.goalId))
        .collect(),
      ctx.db
        .query("goals")
        .withIndex("by_parent", (q) => q.eq("parentGoalId", args.goalId))
        .collect(),
      ctx.db.get(goal.ownerId),
      goal.departmentId ? ctx.db.get(goal.departmentId) : null,
    ]);

    const childOwners = await loadEmployeeMap(ctx, children.map((c) => c.ownerId));

    return {
      ...goal,
      owner: owner
        ? { _id: owner._id, name: `${owner.firstName} ${owner.lastName}` }
        : null,
      departmentName: department?.name ?? null,
      keyResults,
      children: children.map((child) => ({
        ...child,
        owner: childOwners.get(child.ownerId) ?? null,
      })),
      canEdit:
        goal.ownerId === me._id
          ? can(me, "goal.write.own")
          : can(me, levelCapability(goal.level)),
    };
  },
});

export const create = mutation({
  args: {
    title: v.string(),
    description: v.optional(v.string()),
    level: goalLevel,
    ownerId: v.optional(v.id("employees")),
    departmentId: v.optional(v.id("departments")),
    parentGoalId: v.optional(v.id("goals")),
    startDate: v.number(),
    deadline: v.number(),
    quarter: v.optional(v.string()),
    keyResults: v.optional(
      v.array(
        v.object({
          title: v.string(),
          metricType,
          startValue: v.number(),
          targetValue: v.number(),
          unit: v.optional(v.string()),
        }),
      ),
    ),
  },
  handler: async (ctx, args) => {
    const me = await requireCapability(ctx, levelCapability(args.level));

    if (!args.title.trim()) invalid("A goal needs a title.");
    if (args.deadline <= args.startDate) {
      invalid("The deadline must come after the start date.");
    }

    // Setting goals for other people is a management action.
    const ownerId = args.ownerId ?? me._id;
    if (ownerId !== me._id && !can(me, "goal.write.department")) {
      forbidden("You may only create goals for yourself.");
    }

    const goalId = await ctx.db.insert("goals", {
      title: args.title.trim(),
      description: args.description?.trim(),
      level: args.level,
      ownerId,
      departmentId: args.departmentId ?? me.departmentId,
      parentGoalId: args.parentGoalId,
      startDate: args.startDate,
      deadline: args.deadline,
      progress: 0,
      status: "on_track",
      quarter: args.quarter,
    });

    for (const kr of args.keyResults ?? []) {
      await ctx.db.insert("keyResults", {
        goalId,
        title: kr.title.trim(),
        metricType: kr.metricType,
        startValue: kr.startValue,
        targetValue: kr.targetValue,
        currentValue: kr.startValue,
        unit: kr.unit,
        ownerId,
      });
    }

    if (ownerId !== me._id) {
      await notify(ctx, {
        to: ownerId,
        type: "goal_updated",
        title: "A goal was assigned to you",
        body: args.title.trim(),
        href: `/goals/${goalId}`,
        entityType: "goals",
        entityId: goalId,
        actorId: me._id,
      });
    }

    await broadcast(ctx, {
      title: `A ${args.level} goal was set`,
      body: args.title.trim(),
      href: `/goals/${goalId}`,
      entityType: "goals",
      entityId: goalId,
      actorId: me._id,
    });

    return goalId;
  },
});

export const update = mutation({
  args: {
    goalId: v.id("goals"),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    deadline: v.optional(v.number()),
    progress: v.optional(v.number()),
    status: v.optional(goalStatus),
  },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const goal = await ctx.db.get(args.goalId);
    if (!goal) notFound("Goal");

    const allowed =
      goal.ownerId === me._id
        ? can(me, "goal.write.own")
        : can(me, levelCapability(goal.level));
    if (!allowed) forbidden("You do not have permission to edit this goal.");

    const { goalId, ...updates } = args;
    const patch: Partial<Doc<"goals">> = {};

    if (updates.title !== undefined) patch.title = updates.title.trim();
    if (updates.description !== undefined) patch.description = updates.description;
    if (updates.deadline !== undefined) patch.deadline = updates.deadline;
    if (updates.progress !== undefined) {
      patch.progress = Math.max(0, Math.min(100, Math.round(updates.progress)));
    }
    if (updates.status !== undefined) {
      patch.status = updates.status;
      if (updates.status === "completed") {
        patch.progress = 100;
        patch.completedAt = Date.now();
      }
    }

    await ctx.db.patch(goalId, patch);
    return { ok: true };
  },
});

export const updateKeyResult = mutation({
  args: { keyResultId: v.id("keyResults"), currentValue: v.number() },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const keyResult = await ctx.db.get(args.keyResultId);
    if (!keyResult) notFound("Key result");

    const goal = await ctx.db.get(keyResult.goalId);
    if (!goal) notFound("Goal");

    const allowed =
      goal.ownerId === me._id || keyResult.ownerId === me._id
        ? can(me, "goal.write.own")
        : can(me, levelCapability(goal.level));
    if (!allowed) forbidden("You do not have permission to update this key result.");

    await ctx.db.patch(args.keyResultId, { currentValue: args.currentValue });
    await recalculateGoal(ctx, keyResult.goalId);

    return { ok: true };
  },
});

export const addKeyResult = mutation({
  args: {
    goalId: v.id("goals"),
    title: v.string(),
    metricType,
    startValue: v.number(),
    targetValue: v.number(),
    unit: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const goal = await ctx.db.get(args.goalId);
    if (!goal) notFound("Goal");

    const allowed =
      goal.ownerId === me._id
        ? can(me, "goal.write.own")
        : can(me, levelCapability(goal.level));
    if (!allowed) forbidden();

    if (!args.title.trim()) invalid("A key result needs a title.");

    const keyResultId = await ctx.db.insert("keyResults", {
      goalId: args.goalId,
      title: args.title.trim(),
      metricType: args.metricType,
      startValue: args.startValue,
      targetValue: args.targetValue,
      currentValue: args.startValue,
      unit: args.unit,
      ownerId: goal.ownerId,
    });

    await recalculateGoal(ctx, args.goalId);
    return keyResultId;
  },
});

/** Roll-up for the goals overview header. */
export const summary = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireEmployee(ctx);
    const goals = await ctx.db.query("goals").collect();

    const mine = goals.filter((g) => g.ownerId === me._id);
    const byStatus = { on_track: 0, at_risk: 0, off_track: 0, completed: 0 };
    for (const goal of goals) byStatus[goal.status] += 1;

    const active = goals.filter((g) => g.status !== "completed");

    return {
      total: goals.length,
      byStatus,
      mine: mine.length,
      mineAverageProgress:
        mine.length > 0
          ? Math.round(mine.reduce((sum, g) => sum + g.progress, 0) / mine.length)
          : 0,
      averageProgress:
        active.length > 0
          ? Math.round(active.reduce((sum, g) => sum + g.progress, 0) / active.length)
          : 0,
    };
  },
});
