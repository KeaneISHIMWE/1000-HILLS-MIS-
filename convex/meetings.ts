import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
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
import { appLink, formatWhen, queueEmail } from "./lib/mailer";
import { meetingChangedEmail, meetingInviteEmail } from "./lib/email";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";

const meetingStatus = v.union(
  v.literal("scheduled"),
  v.literal("completed"),
  v.literal("cancelled"),
);

const actionItemStatus = v.union(
  v.literal("open"),
  v.literal("in_progress"),
  v.literal("done"),
);

/**
 * Emails the participants of a meeting at their business addresses.
 *
 * Scheduling is the one place where an in-app notification is not enough on its
 * own: a meeting is a claim on somebody's afternoon, and a participant who is
 * not in the app that day still has to know. Every selected participant is
 * mailed through Dime Mail, addressed personally, with the agenda in the body.
 *
 * One queue row per recipient rather than one row with many addresses — a single
 * unroutable address then fails on its own instead of taking the invitation to
 * everyone else down with it.
 */
async function emailParticipants(
  ctx: MutationCtx,
  args: {
    meeting: Pick<
      Doc<"meetings">,
      "title" | "startAt" | "endAt" | "location" | "agenda" | "participantIds"
    >;
    meetingId: Id<"meetings">;
    organizer: Doc<"employees">;
    change?: "cancelled" | "updated";
  },
): Promise<number> {
  const participants = await Promise.all(
    Array.from(new Set(args.meeting.participantIds)).map((id) => ctx.db.get(id)),
  );

  const organizerName = `${args.organizer.firstName} ${args.organizer.lastName}`;
  const when = formatWhen(args.meeting.startAt, args.meeting.endAt);
  const link = appLink(`/meetings/${args.meetingId}`);

  let queued = 0;

  for (const participant of participants) {
    // Offboarded and suspended people keep their records but stop receiving mail.
    if (!participant || participant.status !== "active") continue;

    const content = args.change
      ? meetingChangedEmail({
          recipientFirstName: participant.firstName,
          title: args.meeting.title,
          organizerName,
          when,
          location: args.meeting.location,
          cancelled: args.change === "cancelled",
          link,
        })
      : meetingInviteEmail({
          recipientFirstName: participant.firstName,
          title: args.meeting.title,
          organizerName,
          when,
          location: args.meeting.location,
          agenda: args.meeting.agenda,
          link,
        });

    const emailId = await queueEmail(ctx, {
      to: participant.email,
      content,
      kind: args.change ? "meeting_changed" : "meeting_invite",
      fromEmployeeId: args.organizer._id,
    });

    if (emailId) queued += 1;
  }

  return queued;
}

export const list = query({
  args: {
    status: v.optional(meetingStatus),
    mineOnly: v.optional(v.boolean()),
    upcoming: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const now = Date.now();

    const all = await ctx.db.query("meetings").withIndex("by_start").order("desc").collect();

    const filtered = all.filter((meeting) => {
      if (args.status && meeting.status !== args.status) return false;
      if (args.upcoming && meeting.startAt < now) return false;
      if (
        args.mineOnly &&
        meeting.organizerId !== me._id &&
        !meeting.participantIds.includes(me._id)
      ) {
        return false;
      }
      return true;
    });

    const employees = await loadEmployeeMap(ctx, [
      ...filtered.map((m) => m.organizerId),
      ...filtered.flatMap((m) => m.participantIds),
    ]);

    const actionItems = await ctx.db.query("actionItems").collect();
    const openCounts = new Map<string, number>();
    for (const item of actionItems) {
      if (item.status === "done") continue;
      openCounts.set(item.meetingId, (openCounts.get(item.meetingId) ?? 0) + 1);
    }

    return filtered.map((meeting) => ({
      ...meeting,
      organizer: employees.get(meeting.organizerId) ?? null,
      participants: meeting.participantIds
        .map((id) => employees.get(id))
        .filter((p) => p !== undefined),
      openActionItems: openCounts.get(meeting._id) ?? 0,
      hasMinutes: Boolean(meeting.notes?.trim()),
      // Anyone can read minutes, which is the point — someone who missed the
      // meeting should not have to ask around for what was decided.
      wasAbsent:
        meeting.status === "completed" &&
        meeting.participantIds.includes(me._id) &&
        Boolean(meeting.attendeeIds) &&
        !meeting.attendeeIds?.includes(me._id),
      canEdit: meeting.organizerId === me._id || can(me, "meeting.write"),
    }));
  },
});

export const get = query({
  args: { meetingId: v.id("meetings") },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const meeting = await ctx.db.get(args.meetingId);
    if (!meeting) return null;

    const [actionItems, department] = await Promise.all([
      ctx.db
        .query("actionItems")
        .withIndex("by_meeting", (q) => q.eq("meetingId", args.meetingId))
        .collect(),
      meeting.departmentId ? ctx.db.get(meeting.departmentId) : null,
    ]);

    const employees = await loadEmployeeMap(ctx, [
      meeting.organizerId,
      ...meeting.participantIds,
      ...(meeting.attendeeIds ?? []),
      ...actionItems.map((item) => item.assigneeId),
      meeting.minutesRecordedBy,
    ]);

    const attachments = await Promise.all(
      (meeting.attachments ?? []).map(async (attachment) => ({
        ...attachment,
        url: await ctx.storage.getUrl(attachment.storageId),
      })),
    );

    return {
      ...meeting,
      attachments,
      organizer: employees.get(meeting.organizerId) ?? null,
      participants: meeting.participantIds
        .map((id) => employees.get(id))
        .filter((p) => p !== undefined),
      attendees: (meeting.attendeeIds ?? [])
        .map((id) => employees.get(id))
        .filter((p) => p !== undefined),
      absentees: meeting.attendeeIds
        ? meeting.participantIds
            .filter((id) => !meeting.attendeeIds?.includes(id))
            .map((id) => employees.get(id))
            .filter((p) => p !== undefined)
        : [],
      minutesRecordedByName: meeting.minutesRecordedBy
        ? (employees.get(meeting.minutesRecordedBy)?.name ?? null)
        : null,
      departmentName: department?.name ?? null,
      actionItems: actionItems.map((item) => ({
        ...item,
        assignee: item.assigneeId ? (employees.get(item.assigneeId) ?? null) : null,
      })),
      isParticipant:
        meeting.participantIds.includes(me._id) || meeting.organizerId === me._id,
      canEdit: meeting.organizerId === me._id || can(me, "meeting.write"),
    };
  },
});

export const create = mutation({
  args: {
    title: v.string(),
    startAt: v.number(),
    endAt: v.number(),
    location: v.optional(v.string()),
    participantIds: v.array(v.id("employees")),
    departmentId: v.optional(v.id("departments")),
    agenda: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const me = await requireCapability(ctx, "meeting.write");

    if (!args.title.trim()) invalid("A meeting needs a title.");
    if (args.endAt <= args.startAt) invalid("The meeting must end after it starts.");

    const meetingId = await ctx.db.insert("meetings", {
      title: args.title.trim(),
      startAt: args.startAt,
      endAt: args.endAt,
      location: args.location?.trim(),
      organizerId: me._id,
      participantIds: Array.from(new Set(args.participantIds)),
      departmentId: args.departmentId ?? me.departmentId,
      agenda: args.agenda?.filter((item) => item.trim()),
      status: "scheduled",
    });

    await notify(ctx, {
      to: args.participantIds,
      type: "meeting_reminder",
      title: "You were invited to a meeting",
      body: args.title.trim(),
      href: `/meetings/${meetingId}`,
      entityType: "meetings",
      entityId: meetingId,
      actorId: me._id,
    });

    const emailed = await emailParticipants(ctx, {
      meeting: {
        title: args.title.trim(),
        startAt: args.startAt,
        endAt: args.endAt,
        location: args.location?.trim(),
        agenda: args.agenda?.filter((item) => item.trim()),
        participantIds: args.participantIds,
      },
      meetingId,
      organizer: me,
    });

    await broadcast(ctx, {
      title: "A meeting was scheduled",
      body: `${me.firstName} ${me.lastName} scheduled "${args.title.trim()}".`,
      href: `/meetings/${meetingId}`,
      entityType: "meetings",
      entityId: meetingId,
      actorId: me._id,
    });

    return { meetingId, invitationsEmailed: emailed };
  },
});

/**
 * Records the minutes and closes the meeting.
 *
 * Attendance is captured here rather than at the start, because who actually
 * turned up is only known afterwards — and it is what tells an absentee the
 * minutes are relevant to them.
 */
export const recordMinutes = mutation({
  args: {
    meetingId: v.id("meetings"),
    notes: v.string(),
    decisions: v.optional(v.array(v.string())),
    attendeeIds: v.array(v.id("employees")),
    actionItems: v.optional(
      v.array(
        v.object({
          description: v.string(),
          assigneeId: v.optional(v.id("employees")),
          dueDate: v.optional(v.number()),
        }),
      ),
    ),
    markCompleted: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const meeting = await ctx.db.get(args.meetingId);
    if (!meeting) notFound("Meeting");

    if (meeting.organizerId !== me._id && !can(me, "meeting.write")) {
      forbidden("Only the organiser or a manager can record minutes.");
    }

    await ctx.db.patch(args.meetingId, {
      notes: args.notes.trim(),
      decisions: args.decisions?.filter((d) => d.trim()),
      attendeeIds: Array.from(new Set(args.attendeeIds)),
      minutesRecordedBy: me._id,
      minutesRecordedAt: Date.now(),
      ...(args.markCompleted ? { status: "completed" as const } : {}),
    });

    for (const item of args.actionItems ?? []) {
      if (!item.description.trim()) continue;

      const actionItemId = await ctx.db.insert("actionItems", {
        meetingId: args.meetingId,
        description: item.description.trim(),
        assigneeId: item.assigneeId,
        dueDate: item.dueDate,
        status: "open",
      });

      if (item.assigneeId) {
        await notify(ctx, {
          to: item.assigneeId,
          type: "meeting_action_item",
          title: "You were assigned an action item",
          body: item.description.trim(),
          href: `/meetings/${args.meetingId}`,
          entityType: "actionItems",
          entityId: actionItemId,
          actorId: me._id,
        });
      }
    }

    // Everyone invited hears that the record is available, absentees included.
    await notify(ctx, {
      to: meeting.participantIds,
      type: "meeting_action_item",
      title: "Minutes published",
      body: `Minutes for "${meeting.title}" are now available.`,
      href: `/meetings/${args.meetingId}`,
      entityType: "meetings",
      entityId: args.meetingId,
      actorId: me._id,
    });

    await broadcast(ctx, {
      title: "Meeting minutes were published",
      body: meeting.title,
      href: `/meetings/${args.meetingId}`,
      entityType: "meetings",
      entityId: args.meetingId,
      actorId: me._id,
    });

    return { ok: true };
  },
});

export const setActionItemStatus = mutation({
  args: { actionItemId: v.id("actionItems"), status: actionItemStatus },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const item = await ctx.db.get(args.actionItemId);
    if (!item) notFound("Action item");

    const meeting = await ctx.db.get(item.meetingId);
    const mayEdit =
      item.assigneeId === me._id ||
      meeting?.organizerId === me._id ||
      can(me, "meeting.write");
    if (!mayEdit) forbidden();

    await ctx.db.patch(args.actionItemId, { status: args.status });
    return { ok: true };
  },
});

/** Turns an action item into a tracked task, keeping the two linked. */
export const convertActionItemToTask = mutation({
  args: { actionItemId: v.id("actionItems") },
  handler: async (ctx, args) => {
    const me = await requireCapability(ctx, "task.write");
    const item = await ctx.db.get(args.actionItemId);
    if (!item) notFound("Action item");
    if (item.linkedTaskId) invalid("This action item is already a task.");

    const meeting = await ctx.db.get(item.meetingId);

    const taskId = await ctx.db.insert("tasks", {
      title: item.description,
      description: meeting ? `From meeting: ${meeting.title}` : undefined,
      assigneeId: item.assigneeId,
      creatorId: me._id,
      departmentId: meeting?.departmentId,
      priority: "medium",
      status: "todo",
      dueDate: item.dueDate,
      progress: 0,
    });

    await ctx.db.insert("taskActivity", {
      taskId,
      actorId: me._id,
      type: "created",
    });

    await ctx.db.patch(args.actionItemId, { linkedTaskId: taskId });

    if (item.assigneeId && item.assigneeId !== me._id) {
      await notify(ctx, {
        to: item.assigneeId,
        type: "task_assigned",
        title: "An action item became a task",
        body: item.description,
        href: `/tasks/${taskId}`,
        entityType: "tasks",
        entityId: taskId,
        actorId: me._id,
      });
    }

    return taskId;
  },
});

export const cancel = mutation({
  args: { meetingId: v.id("meetings") },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const meeting = await ctx.db.get(args.meetingId);
    if (!meeting) notFound("Meeting");

    if (meeting.organizerId !== me._id && !can(me, "meeting.write")) {
      forbidden("Only the organiser can cancel this meeting.");
    }

    await ctx.db.patch(args.meetingId, { status: "cancelled" });

    await notify(ctx, {
      to: meeting.participantIds,
      type: "meeting_reminder",
      title: "Meeting cancelled",
      body: meeting.title,
      href: `/meetings/${args.meetingId}`,
      entityType: "meetings",
      entityId: args.meetingId,
      actorId: me._id,
    });

    const organizer = (await ctx.db.get(meeting.organizerId)) ?? me;
    await emailParticipants(ctx, {
      meeting,
      meetingId: args.meetingId,
      organizer,
      change: "cancelled",
    });

    await broadcast(ctx, {
      title: "A meeting was cancelled",
      body: meeting.title,
      href: `/meetings/${args.meetingId}`,
      entityType: "meetings",
      entityId: args.meetingId,
      actorId: me._id,
    });

    return { ok: true };
  },
});

/** Action items assigned to the signed-in employee, across all meetings. */
export const myActionItems = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireEmployee(ctx);
    const items = await ctx.db
      .query("actionItems")
      .withIndex("by_assignee", (q) => q.eq("assigneeId", me._id))
      .collect();

    const open = items.filter((item) => item.status !== "done");
    const meetings = await Promise.all(
      Array.from(new Set(open.map((item) => item.meetingId))).map((id) =>
        ctx.db.get(id),
      ),
    );
    const meetingTitles = new Map(
      meetings.filter((m) => m !== null).map((m) => [m._id, m.title]),
    );

    return open
      .map((item) => ({
        ...item,
        meetingTitle: meetingTitles.get(item.meetingId) ?? "Unknown meeting",
      }))
      .sort((a, b) => (a.dueDate ?? Infinity) - (b.dueDate ?? Infinity));
  },
});
