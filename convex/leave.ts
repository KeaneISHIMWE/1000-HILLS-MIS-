import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import {
  requireEmployee,
  requireCapability,
  getTeamEmployeeIds,
  scopeFor,
  can,
  forbidden,
  notFound,
  invalid,
} from "./lib/guards";
import { notify, broadcast, getApproverIds } from "./lib/notify";
import { loadEmployeeMap } from "./employees";
import { LEAVE_TYPE_META, type LeaveType } from "./lib/domain";

const leaveType = v.union(
  v.literal("annual"),
  v.literal("sick"),
  v.literal("maternity"),
  v.literal("paternity"),
  v.literal("compassionate"),
  v.literal("unpaid"),
  v.literal("study"),
);

const workLocation = v.union(
  v.literal("home"),
  v.literal("client_site"),
  v.literal("field"),
  v.literal("other_office"),
);

const requestStatus = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("rejected"),
  v.literal("changes_requested"),
  v.literal("cancelled"),
);

/**
 * Working days between two day keys, inclusive, excluding weekends.
 *
 * Computed server-side and never taken from the client — the day count is what
 * gets deducted from a leave balance, so a client-supplied value would let
 * someone book two weeks off against one day of entitlement.
 */
function workingDays(from: string, to: string): number {
  const start = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  if (end < start) return 0;

  let count = 0;
  const cursor = new Date(start);
  while (cursor <= end) {
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) count += 1;
    cursor.setDate(cursor.getDate() + 1);
  }
  return count;
}

async function visibleEmployeeIds(
  ctx: QueryCtx,
  me: Doc<"employees">,
): Promise<Id<"employees">[] | null> {
  const scope = scopeFor(me, "leave.request", "leave.review.team", "leave.review.all");
  if (scope === "all") return null;
  if (scope === "team") return [me._id, ...(await getTeamEmployeeIds(ctx, me._id))];
  return [me._id];
}

async function assertCanReview(
  ctx: QueryCtx,
  me: Doc<"employees">,
  requesterId: Id<"employees">,
) {
  if (requesterId === me._id) {
    forbidden("You cannot review your own request.");
  }
  if (can(me, "leave.review.all")) return;
  if (!can(me, "leave.review.team")) forbidden();

  const requester = await ctx.db.get(requesterId);
  if (requester?.managerId !== me._id) {
    forbidden("You may only review requests from your own team.");
  }
}

/* ------------------------------------------------------------------- Leave */

export const listLeave = query({
  args: { status: v.optional(requestStatus), mineOnly: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const allowed = await visibleEmployeeIds(ctx, me);

    const all = await ctx.db.query("leaveRequests").order("desc").collect();
    const filtered = all.filter((request) => {
      if (allowed !== null && !allowed.includes(request.employeeId)) return false;
      if (args.mineOnly && request.employeeId !== me._id) return false;
      if (args.status && request.status !== args.status) return false;
      return true;
    });

    const employees = await loadEmployeeMap(ctx, [
      ...filtered.map((r) => r.employeeId),
      ...filtered.map((r) => r.reviewerId),
    ]);

    return Promise.all(
      filtered.map(async (request) => ({
        ...request,
        employee: employees.get(request.employeeId) ?? null,
        reviewer: request.reviewerId
          ? (employees.get(request.reviewerId) ?? null)
          : null,
        documentUrl: request.document
          ? await ctx.storage.getUrl(request.document.storageId)
          : null,
        isOwn: request.employeeId === me._id,
        canReview:
          request.status === "pending" &&
          request.employeeId !== me._id &&
          (can(me, "leave.review.all") || can(me, "leave.review.team")),
      })),
    );
  },
});

export const requestLeave = mutation({
  args: {
    leaveType,
    startDate: v.string(),
    endDate: v.string(),
    reason: v.string(),
    document: v.optional(
      v.object({
        storageId: v.id("_storage"),
        name: v.string(),
        size: v.number(),
        contentType: v.optional(v.string()),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const me = await requireCapability(ctx, "leave.request");

    if (args.endDate < args.startDate) {
      invalid("The end date cannot be before the start date.");
    }
    if (!args.reason.trim()) invalid("Please give a reason for the request.");

    const days = workingDays(args.startDate, args.endDate);
    if (days === 0) {
      invalid("That range contains no working days.");
    }

    // Overlapping requests would double-book the same days against the balance.
    const existing = await ctx.db
      .query("leaveRequests")
      .withIndex("by_employee", (q) => q.eq("employeeId", me._id))
      .collect();

    const clash = existing.find(
      (request) =>
        (request.status === "pending" || request.status === "approved") &&
        request.startDate <= args.endDate &&
        request.endDate >= args.startDate,
    );
    if (clash) {
      invalid(
        `You already have a ${clash.status} leave request covering those dates.`,
      );
    }

    const requestId = await ctx.db.insert("leaveRequests", {
      employeeId: me._id,
      leaveType: args.leaveType,
      startDate: args.startDate,
      endDate: args.endDate,
      days,
      reason: args.reason.trim(),
      document: args.document
        ? { ...args.document, uploadedBy: me._id, uploadedAt: Date.now() }
        : undefined,
      status: "pending",
    });

    const approvers = await getApproverIds(ctx, me._id, { includeHr: true });
    if (approvers.length > 0) {
      await notify(ctx, {
        to: approvers,
        type: "leave_requested",
        title: "Leave request awaiting approval",
        body: `${me.firstName} ${me.lastName} requested ${days} day${days === 1 ? "" : "s"} of ${LEAVE_TYPE_META[args.leaveType].label.toLowerCase()}.`,
        href: "/leave?tab=approvals",
        entityType: "leaveRequests",
        entityId: requestId,
        actorId: me._id,
      });
    }

    return requestId;
  },
});

export const reviewLeave = mutation({
  args: {
    requestId: v.id("leaveRequests"),
    decision: v.union(
      v.literal("approved"),
      v.literal("rejected"),
      v.literal("changes_requested"),
    ),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const request = await ctx.db.get(args.requestId);
    if (!request) notFound("Leave request");
    if (request.status !== "pending") invalid("This request has already been reviewed.");

    await assertCanReview(ctx, me, request.employeeId);

    if (args.decision !== "approved" && !args.note?.trim()) {
      invalid("Give a reason so the requester knows why.");
    }

    await ctx.db.patch(args.requestId, {
      status: args.decision,
      reviewerId: me._id,
      reviewedAt: Date.now(),
      reviewNote: args.note?.trim(),
    });

    // Approved leave is written into attendance so the calendar, the roster and
    // payroll all agree without anyone reconciling them by hand.
    if (args.decision === "approved") {
      const cursor = new Date(`${request.startDate}T00:00:00`);
      const end = new Date(`${request.endDate}T00:00:00`);

      while (cursor <= end) {
        const day = cursor.getDay();
        if (day !== 0 && day !== 6) {
          const key = cursor.toISOString().slice(0, 10);
          const existing = await ctx.db
            .query("attendance")
            .withIndex("by_employee_date", (q) =>
              q.eq("employeeId", request.employeeId).eq("date", key),
            )
            .unique();

          if (existing) {
            await ctx.db.patch(existing._id, { status: "leave" });
          } else {
            await ctx.db.insert("attendance", {
              employeeId: request.employeeId,
              date: key,
              status: "leave",
              source: "auto",
            });
          }
        }
        cursor.setDate(cursor.getDate() + 1);
      }
    }

    await notify(ctx, {
      to: request.employeeId,
      type: "leave_reviewed",
      title: `Leave request ${args.decision === "changes_requested" ? "needs changes" : args.decision}`,
      body: args.note?.trim(),
      href: "/leave",
      entityType: "leaveRequests",
      entityId: args.requestId,
      actorId: me._id,
    });

    if (args.decision === "approved") {
      const employee = await ctx.db.get(request.employeeId);
      await broadcast(ctx, {
        title: "Leave was approved",
        body: employee
          ? `${employee.firstName} ${employee.lastName} is on ${request.leaveType} leave from ${request.startDate} to ${request.endDate}.`
          : undefined,
        href: "/leave",
        entityType: "leaveRequests",
        entityId: args.requestId,
        actorId: me._id,
      });
    }

    return { ok: true };
  },
});

export const cancelLeave = mutation({
  args: { requestId: v.id("leaveRequests") },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const request = await ctx.db.get(args.requestId);
    if (!request) notFound("Leave request");
    if (request.employeeId !== me._id) forbidden("This is not your request.");
    if (request.status !== "pending") {
      invalid("Only a pending request can be withdrawn.");
    }

    await ctx.db.patch(args.requestId, { status: "cancelled" });
    return { ok: true };
  },
});

/** Entitlement, used and pending per leave type for the current year. */
export const balance = query({
  args: { employeeId: v.optional(v.id("employees")) },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const target = args.employeeId ?? me._id;

    const allowed = await visibleEmployeeIds(ctx, me);
    if (allowed !== null && !allowed.includes(target)) return [];

    const year = new Date().getFullYear();
    const requests = await ctx.db
      .query("leaveRequests")
      .withIndex("by_employee", (q) => q.eq("employeeId", target))
      .collect();

    const thisYear = requests.filter((r) => r.startDate.startsWith(String(year)));

    return (Object.keys(LEAVE_TYPE_META) as LeaveType[]).map((type) => {
      const ofType = thisYear.filter((r) => r.leaveType === type);
      return {
        leaveType: type,
        label: LEAVE_TYPE_META[type].label,
        entitled: LEAVE_TYPE_META[type].entitlement,
        used: ofType
          .filter((r) => r.status === "approved")
          .reduce((sum, r) => sum + r.days, 0),
        pending: ofType
          .filter((r) => r.status === "pending")
          .reduce((sum, r) => sum + r.days, 0),
      };
    });
  },
});

/* ------------------------------------------------------------- Remote work */

export const listRemote = query({
  args: { status: v.optional(requestStatus), mineOnly: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const allowed = await visibleEmployeeIds(ctx, me);

    const all = await ctx.db.query("remoteWorkRequests").order("desc").collect();
    const filtered = all.filter((request) => {
      if (allowed !== null && !allowed.includes(request.employeeId)) return false;
      if (args.mineOnly && request.employeeId !== me._id) return false;
      if (args.status && request.status !== args.status) return false;
      return true;
    });

    const employees = await loadEmployeeMap(ctx, [
      ...filtered.map((r) => r.employeeId),
      ...filtered.map((r) => r.reviewerId),
    ]);

    return filtered.map((request) => ({
      ...request,
      employee: employees.get(request.employeeId) ?? null,
      reviewer: request.reviewerId
        ? (employees.get(request.reviewerId) ?? null)
        : null,
      isOwn: request.employeeId === me._id,
      canReview:
        request.status === "pending" &&
        request.employeeId !== me._id &&
        (can(me, "leave.review.all") || can(me, "leave.review.team")),
    }));
  },
});

export const requestRemote = mutation({
  args: {
    startDate: v.string(),
    endDate: v.string(),
    reason: v.string(),
    workLocation,
    locationDetail: v.optional(v.string()),
    expectedStartTime: v.optional(v.string()),
    expectedEndTime: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const me = await requireCapability(ctx, "leave.request");

    if (args.endDate < args.startDate) {
      invalid("The end date cannot be before the start date.");
    }
    if (!args.reason.trim()) invalid("Please give a reason for the request.");

    const days = workingDays(args.startDate, args.endDate);
    if (days === 0) invalid("That range contains no working days.");

    const requestId = await ctx.db.insert("remoteWorkRequests", {
      employeeId: me._id,
      startDate: args.startDate,
      endDate: args.endDate,
      days,
      reason: args.reason.trim(),
      workLocation: args.workLocation,
      locationDetail: args.locationDetail?.trim(),
      expectedStartTime: args.expectedStartTime,
      expectedEndTime: args.expectedEndTime,
      status: "pending",
    });

    const approvers = await getApproverIds(ctx, me._id, { includeHr: true });
    if (approvers.length > 0) {
      await notify(ctx, {
        to: approvers,
        type: "remote_requested",
        title: "Remote work request awaiting approval",
        body: `${me.firstName} ${me.lastName} requested ${days} day${days === 1 ? "" : "s"} of remote work.`,
        href: "/leave?tab=approvals",
        entityType: "remoteWorkRequests",
        entityId: requestId,
        actorId: me._id,
      });
    }

    return requestId;
  },
});

export const reviewRemote = mutation({
  args: {
    requestId: v.id("remoteWorkRequests"),
    decision: v.union(
      v.literal("approved"),
      v.literal("rejected"),
      v.literal("changes_requested"),
    ),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const request = await ctx.db.get(args.requestId);
    if (!request) notFound("Remote work request");
    if (request.status !== "pending") invalid("This request has already been reviewed.");

    await assertCanReview(ctx, me, request.employeeId);

    if (args.decision !== "approved" && !args.note?.trim()) {
      invalid("Give a reason so the requester knows why.");
    }

    await ctx.db.patch(args.requestId, {
      status: args.decision,
      reviewerId: me._id,
      reviewedAt: Date.now(),
      reviewNote: args.note?.trim(),
    });

    if (args.decision === "approved") {
      const employee = await ctx.db.get(request.employeeId);
      await broadcast(ctx, {
        title: "Remote work was approved",
        body: employee
          ? `${employee.firstName} ${employee.lastName} works remotely from ${request.startDate} to ${request.endDate}.`
          : undefined,
        href: "/leave?tab=remote",
        entityType: "remoteWorkRequests",
        entityId: args.requestId,
        actorId: me._id,
      });
    }

    await notify(ctx, {
      to: request.employeeId,
      type: "remote_reviewed",
      title: `Remote work request ${args.decision === "changes_requested" ? "needs changes" : args.decision}`,
      body: args.note?.trim(),
      href: "/leave?tab=remote",
      entityType: "remoteWorkRequests",
      entityId: args.requestId,
      actorId: me._id,
    });

    return { ok: true };
  },
});

export const cancelRemote = mutation({
  args: { requestId: v.id("remoteWorkRequests") },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const request = await ctx.db.get(args.requestId);
    if (!request) notFound("Remote work request");
    if (request.employeeId !== me._id) forbidden("This is not your request.");
    if (request.status !== "pending") {
      invalid("Only a pending request can be withdrawn.");
    }

    await ctx.db.patch(args.requestId, { status: "cancelled" });
    return { ok: true };
  },
});

/** Combined pending count for the approvals badge. */
export const pendingApprovalCount = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireEmployee(ctx);
    if (!can(me, "leave.review.team") && !can(me, "leave.review.all")) return 0;

    const allowed = await visibleEmployeeIds(ctx, me);
    const [leave, remote] = await Promise.all([
      ctx.db
        .query("leaveRequests")
        .withIndex("by_status", (q) => q.eq("status", "pending"))
        .collect(),
      ctx.db
        .query("remoteWorkRequests")
        .withIndex("by_status", (q) => q.eq("status", "pending"))
        .collect(),
    ]);

    const countable = [...leave, ...remote].filter(
      (request) =>
        request.employeeId !== me._id &&
        (allowed === null || allowed.includes(request.employeeId)),
    );

    return countable.length;
  },
});
