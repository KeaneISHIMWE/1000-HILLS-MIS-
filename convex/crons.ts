import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import { notify } from "./lib/notify";
import { TICKET_SLA_HOURS, type TaskPriority } from "./lib/domain";

/**
 * Scheduled maintenance.
 *
 * These jobs exist so the system stays truthful when nobody is looking at it:
 * an absence is recorded even if nobody marks it, an SLA breach is visible
 * before someone complains, and a slipping goal changes status on its own.
 */

/** Marks active employees with no attendance record for today as absent. */
export const markAbsentees = internalMutation({
  args: {},
  handler: async (ctx) => {
    const key = new Date().toISOString().slice(0, 10);
    const day = new Date().getDay();
    if (day === 0 || day === 6) return { marked: 0 };

    const [employees, todayRecords] = await Promise.all([
      ctx.db.query("employees").collect(),
      ctx.db
        .query("attendance")
        .withIndex("by_date", (q) => q.eq("date", key))
        .collect(),
    ]);

    const accountedFor = new Set(todayRecords.map((r) => r.employeeId));
    const active = employees.filter((e) => e.status === "active");

    let marked = 0;
    for (const employee of active) {
      if (accountedFor.has(employee._id)) continue;
      await ctx.db.insert("attendance", {
        employeeId: employee._id,
        date: key,
        status: "absent",
        source: "auto",
      });
      marked += 1;
    }

    return { marked };
  },
});

/** Closes out anyone who checked in but never checked out. */
export const closeOpenShifts = internalMutation({
  args: {},
  handler: async (ctx) => {
    const key = new Date().toISOString().slice(0, 10);
    const records = await ctx.db
      .query("attendance")
      .withIndex("by_date", (q) => q.eq("date", key))
      .collect();

    let closed = 0;
    for (const record of records) {
      if (!record.checkInAt || record.checkOutAt) continue;
      const checkOutAt = Date.now();
      await ctx.db.patch(record._id, {
        checkOutAt,
        workedMinutes: Math.round((checkOutAt - record.checkInAt) / 60000),
        note: record.note
          ? `${record.note} (auto checked out)`
          : "Automatically checked out at end of day",
      });
      closed += 1;
    }

    return { closed };
  },
});

/** Reminds assignees about work due today or already overdue. */
export const taskDueReminders = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const endOfDay = new Date(now).setHours(23, 59, 59, 999);

    const tasks = await ctx.db.query("tasks").collect();

    let sent = 0;
    for (const task of tasks) {
      if (task.archivedAt || task.status === "completed") continue;
      if (!task.assigneeId || !task.dueDate) continue;
      if (task.dueDate > endOfDay) continue;

      const overdue = task.dueDate < now;
      await notify(ctx, {
        to: task.assigneeId,
        type: "task_due",
        title: overdue ? "Task overdue" : "Task due today",
        body: task.title,
        href: `/tasks/${task._id}`,
        entityType: "tasks",
        entityId: task._id,
        excludeActor: false,
      });
      sent += 1;
    }

    return { sent };
  },
});

/** Nudges anyone who has not filed a report for the past week. */
export const weeklyReportReminders = internalMutation({
  args: {},
  handler: async (ctx) => {
    const weekAgo = new Date(Date.now() - 7 * 86_400_000)
      .toISOString()
      .slice(0, 10);

    const [employees, reports] = await Promise.all([
      ctx.db.query("employees").collect(),
      ctx.db.query("reports").collect(),
    ]);

    const recentAuthors = new Set(
      reports
        .filter((r) => r.reportDate >= weekAgo && r.status !== "draft")
        .map((r) => r.employeeId),
    );

    const behind = employees.filter(
      (e) => e.status === "active" && !recentAuthors.has(e._id),
    );

    if (behind.length > 0) {
      await notify(ctx, {
        to: behind.map((e) => e._id),
        type: "report_submitted",
        title: "Weekly report due",
        body: "You have not submitted a work report in the past week.",
        href: "/reports/new",
        excludeActor: false,
      });
    }

    return { reminded: behind.length };
  },
});

/** Flags tickets past their SLA so the queue shows the problem, not hides it. */
export const flagSlaBreaches = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const tickets = await ctx.db.query("tickets").collect();

    let flagged = 0;
    for (const ticket of tickets) {
      if (ticket.status === "resolved" || ticket.status === "closed") continue;
      if (ticket.slaBreached) continue;

      const due =
        ticket.slaDueAt ??
        ticket._creationTime +
          TICKET_SLA_HOURS[ticket.priority as TaskPriority] * 3600_000;

      if (due < now) {
        await ctx.db.patch(ticket._id, { slaBreached: true });
        if (ticket.assigneeId) {
          await notify(ctx, {
            to: ticket.assigneeId,
            type: "ticket_created",
            title: `SLA breached on ${ticket.ticketNumber}`,
            body: ticket.subject,
            href: `/support/${ticket._id}`,
            entityType: "tickets",
            entityId: ticket._id,
            excludeActor: false,
          });
        }
        flagged += 1;
      }
    }

    return { flagged };
  },
});

/**
 * Re-derives goal status from progress against elapsed time.
 *
 * Without this a goal only changes status when someone touches it, so a goal
 * quietly running out of time keeps reporting "on track" until the deadline.
 */
export const refreshGoalStatuses = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const goals = await ctx.db.query("goals").collect();

    let updated = 0;
    for (const goal of goals) {
      if (goal.status === "completed") continue;

      const elapsed =
        (now - goal.startDate) / Math.max(1, goal.deadline - goal.startDate);
      const expected = Math.max(0, Math.min(1, elapsed)) * 100;
      const shortfall = expected - goal.progress;
      const status =
        shortfall > 25 ? "off_track" : shortfall > 10 ? "at_risk" : "on_track";

      if (status !== goal.status) {
        await ctx.db.patch(goal._id, { status });
        if (status !== "on_track") {
          await notify(ctx, {
            to: goal.ownerId,
            type: "goal_updated",
            title: `Goal is ${status === "at_risk" ? "at risk" : "off track"}`,
            body: goal.title,
            href: `/goals/${goal._id}`,
            entityType: "goals",
            entityId: goal._id,
            excludeActor: false,
          });
        }
        updated += 1;
      }
    }

    return { updated };
  },
});

/** Reminds participants about meetings starting within the hour. */
export const meetingReminders = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const meetings = await ctx.db.query("meetings").withIndex("by_start").collect();

    let sent = 0;
    for (const meeting of meetings) {
      if (meeting.status !== "scheduled") continue;
      if (meeting.startAt < now || meeting.startAt > now + 3600_000) continue;

      await notify(ctx, {
        to: [meeting.organizerId, ...meeting.participantIds],
        type: "meeting_reminder",
        title: "Meeting starting soon",
        body: meeting.title,
        href: `/meetings/${meeting._id}`,
        entityType: "meetings",
        entityId: meeting._id,
        excludeActor: false,
      });
      sent += 1;
    }

    return { sent };
  },
});

const crons = cronJobs();

crons.cron(
  "task due reminders",
  "0 6 * * 1-5",
  internal.crons.taskDueReminders,
  {},
);
crons.cron("meeting reminders", "*/30 * * * *", internal.crons.meetingReminders, {});
crons.cron("flag SLA breaches", "0 * * * *", internal.crons.flagSlaBreaches, {});
crons.cron(
  "refresh goal statuses",
  "0 */6 * * *",
  internal.crons.refreshGoalStatuses,
  {},
);
crons.cron("close open shifts", "0 19 * * 1-5", internal.crons.closeOpenShifts, {});
crons.cron("mark absentees", "0 20 * * 1-5", internal.crons.markAbsentees, {});
crons.cron(
  "weekly report reminders",
  "0 7 * * 1",
  internal.crons.weeklyReportReminders,
  {},
);

export default crons;
