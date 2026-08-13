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

const reportStatus = v.union(
  v.literal("draft"),
  v.literal("submitted"),
  v.literal("approved"),
  v.literal("changes_requested"),
);

/** Whose reports the caller may read, or `null` for everyone. */
async function visibleEmployeeIds(
  ctx: QueryCtx,
  me: Doc<"employees">,
): Promise<Id<"employees">[] | null> {
  const scope = scopeFor(me, "report.submit", "report.review.team", "report.review.all");
  if (scope === "all") return null;
  if (scope === "team") return [me._id, ...(await getTeamEmployeeIds(ctx, me._id))];
  return [me._id];
}

export const list = query({
  args: {
    status: v.optional(reportStatus),
    employeeId: v.optional(v.id("employees")),
    departmentId: v.optional(v.id("departments")),
    from: v.optional(v.string()),
    to: v.optional(v.string()),
    mineOnly: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const allowed = await visibleEmployeeIds(ctx, me);

    const all = await ctx.db.query("reports").order("desc").collect();

    const filtered = all.filter((report) => {
      if (allowed !== null && !allowed.includes(report.employeeId)) return false;
      if (args.mineOnly && report.employeeId !== me._id) return false;
      if (args.status && report.status !== args.status) return false;
      if (args.employeeId && report.employeeId !== args.employeeId) return false;
      if (args.departmentId && report.departmentId !== args.departmentId) return false;
      // Day keys are "yyyy-MM-dd", so lexicographic comparison is chronological.
      if (args.from && report.reportDate < args.from) return false;
      if (args.to && report.reportDate > args.to) return false;
      return true;
    });

    const employees = await loadEmployeeMap(ctx, [
      ...filtered.map((r) => r.employeeId),
      ...filtered.map((r) => r.reviewerId),
    ]);

    const departments = await ctx.db.query("departments").collect();
    const departmentNames = new Map(departments.map((d) => [d._id, d.name]));

    return filtered.map((report) => ({
      ...report,
      employee: employees.get(report.employeeId) ?? null,
      reviewer: report.reviewerId ? (employees.get(report.reviewerId) ?? null) : null,
      departmentName: report.departmentId
        ? (departmentNames.get(report.departmentId) ?? null)
        : null,
      canReview:
        report.status === "submitted" &&
        report.employeeId !== me._id &&
        (can(me, "report.review.all") || can(me, "report.review.team")),
    }));
  },
});

export const get = query({
  args: { reportId: v.id("reports") },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const report = await ctx.db.get(args.reportId);
    if (!report) return null;

    const allowed = await visibleEmployeeIds(ctx, me);
    if (allowed !== null && !allowed.includes(report.employeeId)) {
      forbidden("You do not have access to this report.");
    }

    const [employee, reviewer, department] = await Promise.all([
      ctx.db.get(report.employeeId),
      report.reviewerId ? ctx.db.get(report.reviewerId) : null,
      report.departmentId ? ctx.db.get(report.departmentId) : null,
    ]);

    const linkedTasks = await Promise.all(
      (report.tasksCompleted ?? []).map((id) => ctx.db.get(id)),
    );

    const attachments = await Promise.all(
      (report.attachments ?? []).map(async (attachment) => ({
        ...attachment,
        url: await ctx.storage.getUrl(attachment.storageId),
      })),
    );

    return {
      ...report,
      attachments,
      employeeName: employee ? `${employee.firstName} ${employee.lastName}` : "Unknown",
      reviewerName: reviewer ? `${reviewer.firstName} ${reviewer.lastName}` : null,
      departmentName: department?.name ?? null,
      tasks: linkedTasks
        .filter((t): t is Doc<"tasks"> => Boolean(t))
        .map((t) => ({ _id: t._id, title: t.title, status: t.status })),
      isOwn: report.employeeId === me._id,
      canReview:
        report.status === "submitted" &&
        report.employeeId !== me._id &&
        (can(me, "report.review.all") || can(me, "report.review.team")),
    };
  },
});

/** Tasks the author completed in the report window, offered as suggestions. */
export const completedTasksInRange = query({
  args: { from: v.number(), to: v.number() },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const tasks = await ctx.db
      .query("tasks")
      .withIndex("by_assignee_status", (q) =>
        q.eq("assigneeId", me._id).eq("status", "completed"),
      )
      .collect();

    return tasks
      .filter(
        (task) =>
          task.completedAt && task.completedAt >= args.from && task.completedAt <= args.to,
      )
      .map((task) => ({ _id: task._id, title: task.title }));
  },
});

export const save = mutation({
  args: {
    reportId: v.optional(v.id("reports")),
    periodType: v.union(v.literal("daily"), v.literal("weekly")),
    reportDate: v.string(),
    workPerformed: v.string(),
    challenges: v.optional(v.string()),
    achievements: v.optional(v.string()),
    nextSteps: v.optional(v.string()),
    hoursWorked: v.optional(v.number()),
    tasksCompleted: v.optional(v.array(v.id("tasks"))),
    submit: v.boolean(),
  },
  handler: async (ctx, args) => {
    const me = await requireCapability(ctx, "report.submit");

    if (args.submit && !args.workPerformed.trim()) {
      invalid("Describe the work performed before submitting.");
    }

    const fields = {
      employeeId: me._id,
      departmentId: me.departmentId,
      periodType: args.periodType,
      reportDate: args.reportDate,
      workPerformed: args.workPerformed.trim(),
      challenges: args.challenges?.trim(),
      achievements: args.achievements?.trim(),
      nextSteps: args.nextSteps?.trim(),
      hoursWorked: args.hoursWorked,
      tasksCompleted: args.tasksCompleted,
      status: (args.submit ? "submitted" : "draft") as Doc<"reports">["status"],
      submittedAt: args.submit ? Date.now() : undefined,
    };

    let reportId = args.reportId;

    if (reportId) {
      const existing = await ctx.db.get(reportId);
      if (!existing) notFound("Report");
      if (existing.employeeId !== me._id) forbidden("This is not your report.");
      // Once approved a report is part of the record and stops being editable.
      if (existing.status === "approved") {
        invalid("An approved report can no longer be edited.");
      }
      await ctx.db.patch(reportId, fields);
    } else {
      // One report per employee per period — resubmitting updates in place
      // rather than creating a duplicate for the same day.
      const duplicate = await ctx.db
        .query("reports")
        .withIndex("by_employee_date", (q) =>
          q.eq("employeeId", me._id).eq("reportDate", args.reportDate),
        )
        .first();

      if (duplicate) {
        if (duplicate.status === "approved") {
          invalid("You have already submitted an approved report for this date.");
        }
        await ctx.db.patch(duplicate._id, fields);
        reportId = duplicate._id;
      } else {
        reportId = await ctx.db.insert("reports", fields);
      }
    }

    if (args.submit) {
      const approvers = await getApproverIds(ctx, me._id);
      if (approvers.length > 0) {
        await notify(ctx, {
          to: approvers,
          type: "report_submitted",
          title: "Report submitted for review",
          body: `${me.firstName} ${me.lastName} submitted a ${args.periodType} report.`,
          href: `/reports/${reportId}`,
          entityType: "reports",
          entityId: reportId,
          actorId: me._id,
        });
      }

      await broadcast(ctx, {
        title: "A work report was submitted",
        body: `${me.firstName} ${me.lastName} submitted a ${args.periodType} report for ${args.reportDate}.`,
        href: `/reports/${reportId}`,
        entityType: "reports",
        entityId: reportId,
        actorId: me._id,
      });
    }

    return reportId;
  },
});

export const review = mutation({
  args: {
    reportId: v.id("reports"),
    decision: v.union(v.literal("approved"), v.literal("changes_requested")),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const report = await ctx.db.get(args.reportId);
    if (!report) notFound("Report");

    // Reviewing your own report would defeat the point of review.
    if (report.employeeId === me._id) {
      forbidden("You cannot review your own report.");
    }

    const reviewsAll = can(me, "report.review.all");
    if (!reviewsAll) {
      if (!can(me, "report.review.team")) forbidden();
      const author = await ctx.db.get(report.employeeId);
      if (author?.managerId !== me._id) {
        forbidden("You may only review reports from your own team.");
      }
    }

    if (report.status !== "submitted") {
      invalid("Only a submitted report can be reviewed.");
    }

    if (args.decision === "changes_requested" && !args.note?.trim()) {
      invalid("Explain what needs changing so the author knows what to do.");
    }

    await ctx.db.patch(args.reportId, {
      status: args.decision,
      reviewerId: me._id,
      reviewedAt: Date.now(),
      reviewNote: args.note?.trim(),
    });

    await notify(ctx, {
      to: report.employeeId,
      type: "report_reviewed",
      title:
        args.decision === "approved"
          ? "Your report was approved"
          : "Changes requested on your report",
      body: args.note?.trim(),
      href: `/reports/${args.reportId}`,
      entityType: "reports",
      entityId: args.reportId,
      actorId: me._id,
    });

    const author = await ctx.db.get(report.employeeId);
    await broadcast(ctx, {
      title:
        args.decision === "approved"
          ? "A work report was approved"
          : "Changes were requested on a work report",
      body: author
        ? `${author.firstName} ${author.lastName}'s ${report.periodType} report, reviewed by ${me.firstName} ${me.lastName}.`
        : undefined,
      href: `/reports/${args.reportId}`,
      entityType: "reports",
      entityId: args.reportId,
      actorId: me._id,
    });

    return { ok: true };
  },
});

/** Submission-rate analytics for the reports dashboard. */
export const analytics = query({
  args: { weeks: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const allowed = await visibleEmployeeIds(ctx, me);
    const reports = await ctx.db.query("reports").collect();

    const scoped = reports.filter(
      (r) => allowed === null || allowed.includes(r.employeeId),
    );

    const byStatus = { draft: 0, submitted: 0, approved: 0, changes_requested: 0 };
    for (const report of scoped) byStatus[report.status] += 1;

    // Submissions per day over the trailing window, for the trend chart.
    const weeks = args.weeks ?? 8;
    const days = weeks * 7;
    const buckets = new Map<string, number>();
    const today = new Date();

    for (let i = days - 1; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(today.getDate() - i);
      buckets.set(date.toISOString().slice(0, 10), 0);
    }

    for (const report of scoped) {
      if (buckets.has(report.reportDate)) {
        buckets.set(report.reportDate, (buckets.get(report.reportDate) ?? 0) + 1);
      }
    }

    return {
      byStatus,
      total: scoped.length,
      trend: Array.from(buckets, ([date, count]) => ({ date, count })),
      pendingReview: byStatus.submitted,
    };
  },
});
