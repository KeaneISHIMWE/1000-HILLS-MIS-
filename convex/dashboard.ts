import { query } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { requireEmployee, getTeamEmployeeIds, scopeFor, can } from "./lib/guards";
import { loadEmployeeMap } from "./employees";

/**
 * Everything the dashboard needs, in one query.
 *
 * Deliberately a single call rather than a dozen: the dashboard shows eight
 * tiles, a chart, a timeline and an action list, and each of those as its own
 * subscription would mean the page re-renders in eight uncoordinated stages as
 * they resolve. One query means one loading state and one consistent snapshot.
 */
export const overview = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireEmployee(ctx);
    const now = Date.now();
    const todayKey = new Date(now).toISOString().slice(0, 10);

    const taskScope = scopeFor(me, "task.read.own", "task.read.team", "task.read.all");
    const teamIds =
      taskScope === "team" ? await getTeamEmployeeIds(ctx, me._id) : [];
    const visibleIds = new Set<Id<"employees">>([me._id, ...teamIds]);

    const [
      tasks,
      reports,
      attendanceToday,
      leaveRequests,
      remoteRequests,
      goals,
      tickets,
      announcements,
      announcementReads,
      meetings,
      actionItems,
    ] = await Promise.all([
      ctx.db.query("tasks").collect(),
      ctx.db.query("reports").collect(),
      ctx.db
        .query("attendance")
        .withIndex("by_employee_date", (q) =>
          q.eq("employeeId", me._id).eq("date", todayKey),
        )
        .unique(),
      ctx.db.query("leaveRequests").collect(),
      ctx.db.query("remoteWorkRequests").collect(),
      ctx.db.query("goals").collect(),
      ctx.db.query("tickets").collect(),
      ctx.db.query("announcements").collect(),
      ctx.db
        .query("announcementReads")
        .withIndex("by_employee", (q) => q.eq("employeeId", me._id))
        .collect(),
      ctx.db.query("meetings").withIndex("by_start").collect(),
      ctx.db
        .query("actionItems")
        .withIndex("by_assignee", (q) => q.eq("assigneeId", me._id))
        .collect(),
    ]);

    const seesTask = (task: Doc<"tasks">) =>
      taskScope === "all" ||
      task.creatorId === me._id ||
      (task.assigneeId !== undefined && visibleIds.has(task.assigneeId));

    const liveTasks = tasks.filter((t) => !t.archivedAt);
    const myTasks = liveTasks.filter((t) => t.assigneeId === me._id);
    const scopedTasks = liveTasks.filter(seesTask);

    const overdue = myTasks.filter(
      (t) => t.status !== "completed" && t.dueDate && t.dueDate < now,
    );
    const dueToday = myTasks.filter((t) => {
      if (t.status === "completed" || !t.dueDate) return false;
      return new Date(t.dueDate).toISOString().slice(0, 10) === todayKey;
    });

    const myReports = reports.filter((r) => r.employeeId === me._id);
    const readIds = new Set(announcementReads.map((r) => r.announcementId));

    const unreadAnnouncements = announcements.filter((announcement) => {
      if (announcement.publishedAt > now) return false;
      if (announcement.expiresAt && announcement.expiresAt < now) return false;
      if (readIds.has(announcement._id)) return false;
      const departments = announcement.audienceDepartments ?? [];
      const roles = announcement.audienceRoles ?? [];
      if (departments.length === 0 && roles.length === 0) return true;
      return (
        (me.departmentId !== undefined && departments.includes(me.departmentId)) ||
        roles.includes(me.role)
      );
    });

    const myGoals = goals.filter(
      (g) => g.ownerId === me._id && g.status !== "completed",
    );

    const myTickets = tickets.filter(
      (t) =>
        (t.requesterId === me._id || t.assigneeId === me._id) &&
        t.status !== "closed" &&
        t.status !== "resolved",
    );

    const upcomingMeetings = meetings
      .filter(
        (meeting) =>
          meeting.status === "scheduled" &&
          meeting.endAt >= now &&
          (meeting.organizerId === me._id ||
            meeting.participantIds.includes(me._id)),
      )
      .sort((a, b) => a.startAt - b.startAt)
      .slice(0, 4);

    const myLeave = leaveRequests.filter((r) => r.employeeId === me._id);
    const myRemote = remoteRequests.filter((r) => r.employeeId === me._id);

    // Approvals waiting on this person, if their role reviews anything.
    const reviewsAll = can(me, "leave.review.all");
    const reviewsTeam = can(me, "leave.review.team");
    const pendingApprovals =
      reviewsAll || reviewsTeam
        ? [...leaveRequests, ...remoteRequests].filter(
            (request) =>
              request.status === "pending" &&
              request.employeeId !== me._id &&
              (reviewsAll || visibleIds.has(request.employeeId)),
          ).length
        : 0;

    const reportsToReview =
      can(me, "report.review.all") || can(me, "report.review.team")
        ? reports.filter(
            (report) =>
              report.status === "submitted" &&
              report.employeeId !== me._id &&
              (can(me, "report.review.all") || visibleIds.has(report.employeeId)),
          ).length
        : 0;

    /* --- 14-day productivity series for the overview chart ---------------- */
    const days: {
      date: string;
      completed: number;
      created: number;
      reports: number;
    }[] = [];

    for (let i = 13; i >= 0; i--) {
      const date = new Date(now - i * 86_400_000);
      const key = date.toISOString().slice(0, 10);

      days.push({
        date: key,
        completed: myTasks.filter(
          (t) =>
            t.completedAt &&
            new Date(t.completedAt).toISOString().slice(0, 10) === key,
        ).length,
        created: myTasks.filter(
          (t) => new Date(t._creationTime).toISOString().slice(0, 10) === key,
        ).length,
        reports: myReports.filter((r) => r.reportDate === key).length,
      });
    }

    /* --- Today's activity timeline ---------------------------------------- */
    const startOfDay = new Date(now).setHours(0, 0, 0, 0);

    type TimelineEntry = {
      id: string;
      kind: string;
      title: string;
      detail?: string;
      at: number;
      href?: string;
      actorId?: Id<"employees">;
    };

    const timeline: TimelineEntry[] = [];

    for (const task of scopedTasks) {
      if (task._creationTime >= startOfDay) {
        timeline.push({
          id: `task-new-${task._id}`,
          kind: "task_created",
          title: task.title,
          detail: "Task created",
          at: task._creationTime,
          href: `/tasks/${task._id}`,
          actorId: task.creatorId,
        });
      }
      if (task.completedAt && task.completedAt >= startOfDay) {
        timeline.push({
          id: `task-done-${task._id}`,
          kind: "task_completed",
          title: task.title,
          detail: "Task completed",
          at: task.completedAt,
          href: `/tasks/${task._id}`,
          actorId: task.assigneeId,
        });
      }
    }

    for (const report of reports) {
      if (
        report.submittedAt &&
        report.submittedAt >= startOfDay &&
        (report.employeeId === me._id || visibleIds.has(report.employeeId))
      ) {
        timeline.push({
          id: `report-${report._id}`,
          kind: "report_submitted",
          title: `${report.periodType === "daily" ? "Daily" : "Weekly"} report submitted`,
          at: report.submittedAt,
          href: `/reports/${report._id}`,
          actorId: report.employeeId,
        });
      }
    }

    for (const announcement of announcements) {
      if (announcement.publishedAt >= startOfDay && announcement.publishedAt <= now) {
        timeline.push({
          id: `ann-${announcement._id}`,
          kind: "announcement",
          title: announcement.title,
          detail: "Announcement published",
          at: announcement.publishedAt,
          href: "/announcements",
          actorId: announcement.authorId,
        });
      }
    }

    for (const meeting of meetings) {
      if (meeting.startAt >= startOfDay && meeting.startAt <= now + 86_400_000) {
        if (
          meeting.organizerId === me._id ||
          meeting.participantIds.includes(me._id)
        ) {
          timeline.push({
            id: `meeting-${meeting._id}`,
            kind: "meeting",
            title: meeting.title,
            detail: meeting.location ?? "Meeting",
            at: meeting.startAt,
            href: `/meetings/${meeting._id}`,
            actorId: meeting.organizerId,
          });
        }
      }
    }

    for (const request of [...myLeave, ...myRemote]) {
      if (request.reviewedAt && request.reviewedAt >= startOfDay) {
        timeline.push({
          id: `req-${request._id}`,
          kind: "request_reviewed",
          title: `Request ${request.status}`,
          at: request.reviewedAt,
          href: "/leave",
          actorId: request.reviewerId,
        });
      }
    }

    timeline.sort((a, b) => b.at - a.at);
    const trimmed = timeline.slice(0, 12);

    const actors = await loadEmployeeMap(ctx, [
      ...trimmed.map((entry) => entry.actorId),
      ...upcomingMeetings.map((meeting) => meeting.organizerId),
    ]);

    const completedThisWeek = myTasks.filter(
      (t) => t.completedAt && t.completedAt >= now - 7 * 86_400_000,
    ).length;

    return {
      employee: {
        name: `${me.firstName} ${me.lastName}`,
        firstName: me.firstName,
        role: me.role,
      },
      tasks: {
        total: myTasks.length,
        todo: myTasks.filter((t) => t.status === "todo").length,
        inProgress: myTasks.filter((t) => t.status === "in_progress").length,
        review: myTasks.filter((t) => t.status === "review").length,
        completed: myTasks.filter((t) => t.status === "completed").length,
        pending: myTasks.filter((t) => t.status !== "completed").length,
        overdue: overdue.length,
        dueToday: dueToday.length,
        completedThisWeek,
      },
      reports: {
        total: myReports.length,
        draft: myReports.filter((r) => r.status === "draft").length,
        submitted: myReports.filter((r) => r.status === "submitted").length,
        approved: myReports.filter((r) => r.status === "approved").length,
        changesRequested: myReports.filter((r) => r.status === "changes_requested")
          .length,
        submittedToday: myReports.some((r) => r.reportDate === todayKey),
        toReview: reportsToReview,
      },
      attendance: {
        today: attendanceToday
          ? {
              status: attendanceToday.status,
              checkInAt: attendanceToday.checkInAt ?? null,
              checkOutAt: attendanceToday.checkOutAt ?? null,
              workedMinutes: attendanceToday.workedMinutes ?? null,
            }
          : null,
        checkedIn: Boolean(attendanceToday?.checkInAt),
        checkedOut: Boolean(attendanceToday?.checkOutAt),
      },
      leave: {
        pending: myLeave.filter((r) => r.status === "pending").length,
        approvedUpcoming: myLeave.filter(
          (r) => r.status === "approved" && r.startDate >= todayKey,
        ).length,
        remotePending: myRemote.filter((r) => r.status === "pending").length,
        pendingApprovals,
      },
      goals: {
        active: myGoals.length,
        averageProgress:
          myGoals.length > 0
            ? Math.round(
                myGoals.reduce((sum, g) => sum + g.progress, 0) / myGoals.length,
              )
            : 0,
        atRisk: myGoals.filter(
          (g) => g.status === "at_risk" || g.status === "off_track",
        ).length,
      },
      support: {
        open: myTickets.length,
        assignedToMe: tickets.filter(
          (t) =>
            t.assigneeId === me._id &&
            t.status !== "closed" &&
            t.status !== "resolved",
        ).length,
      },
      announcements: {
        unread: unreadAnnouncements.length,
        latest: unreadAnnouncements
          .sort((a, b) => b.publishedAt - a.publishedAt)
          .slice(0, 3)
          .map((announcement) => ({
            _id: announcement._id,
            title: announcement.title,
            category: announcement.category,
            publishedAt: announcement.publishedAt,
          })),
      },
      actionItems: actionItems.filter((item) => item.status !== "done").length,
      productivity: days,
      timeline: trimmed.map((entry) => ({
        ...entry,
        actor: entry.actorId ? (actors.get(entry.actorId) ?? null) : null,
      })),
      upcomingMeetings: upcomingMeetings.map((meeting) => ({
        _id: meeting._id,
        title: meeting.title,
        startAt: meeting.startAt,
        endAt: meeting.endAt,
        location: meeting.location ?? null,
        organizer: actors.get(meeting.organizerId) ?? null,
      })),
      upcomingTasks: myTasks
        .filter((t) => t.status !== "completed" && t.dueDate)
        .sort((a, b) => (a.dueDate ?? 0) - (b.dueDate ?? 0))
        .slice(0, 5)
        .map((task) => ({
          _id: task._id,
          title: task.title,
          dueDate: task.dueDate ?? null,
          priority: task.priority,
          status: task.status,
        })),
    };
  },
});

/**
 * Company-wide roll-up for managers and above.
 *
 * Returns `null` rather than throwing for employees, so the dashboard can leave
 * the section out without treating a normal role as an error.
 */
export const companyOverview = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireEmployee(ctx);
    if (!can(me, "task.read.team") && !can(me, "task.read.all")) return null;

    const [employees, tasks, attendance, departments] = await Promise.all([
      ctx.db.query("employees").collect(),
      ctx.db.query("tasks").collect(),
      ctx.db
        .query("attendance")
        .withIndex("by_date", (q) =>
          q.eq("date", new Date().toISOString().slice(0, 10)),
        )
        .collect(),
      ctx.db.query("departments").collect(),
    ]);

    const active = employees.filter((e) => e.status === "active");
    const liveTasks = tasks.filter((t) => !t.archivedAt);

    const byDepartment = departments.map((department) => {
      const departmentTasks = liveTasks.filter(
        (t) => t.departmentId === department._id,
      );
      const completed = departmentTasks.filter((t) => t.status === "completed").length;

      return {
        name: department.name,
        code: department.code,
        headCount: active.filter((e) => e.departmentId === department._id).length,
        tasks: departmentTasks.length,
        completed,
        completionRate:
          departmentTasks.length > 0
            ? Math.round((completed / departmentTasks.length) * 100)
            : 0,
      };
    });

    const present = attendance.filter(
      (r) => r.status === "present" || r.status === "late" || r.status === "remote",
    ).length;

    return {
      headCount: active.length,
      presentToday: present,
      onLeaveToday: attendance.filter((r) => r.status === "leave").length,
      remoteToday: attendance.filter((r) => r.status === "remote").length,
      attendanceRate:
        active.length > 0 ? Math.round((present / active.length) * 100) : 0,
      byDepartment: byDepartment.sort((a, b) => b.headCount - a.headCount),
    };
  },
});
