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
import { notify, broadcast } from "./lib/notify";
import { loadEmployeeMap } from "./employees";
import { TASK_STATUS_META, type TaskStatus } from "./lib/domain";

const taskStatus = v.union(
  v.literal("todo"),
  v.literal("in_progress"),
  v.literal("review"),
  v.literal("completed"),
);

const taskPriority = v.union(
  v.literal("low"),
  v.literal("medium"),
  v.literal("high"),
  v.literal("urgent"),
);

/**
 * Which tasks the caller may see.
 *
 * Resolved from the caller's own record and manager chain — the client never
 * supplies the filter, so narrowing it is not something a crafted request can
 * do. Returns `null` when the caller may see everything.
 */
async function visibleAssigneeIds(
  ctx: QueryCtx,
  me: Doc<"employees">,
): Promise<Id<"employees">[] | null> {
  const scope = scopeFor(me, "task.read.own", "task.read.team", "task.read.all");
  if (scope === "all") return null;
  if (scope === "team") return [me._id, ...(await getTeamEmployeeIds(ctx, me._id))];
  return [me._id];
}

function isVisible(
  task: Doc<"tasks">,
  me: Doc<"employees">,
  allowed: Id<"employees">[] | null,
): boolean {
  if (allowed === null) return true;
  if (task.creatorId === me._id) return true;
  return Boolean(task.assigneeId && allowed.includes(task.assigneeId));
}

/** Task list with assignee and department resolved for rendering. */
export const list = query({
  args: {
    status: v.optional(taskStatus),
    priority: v.optional(taskPriority),
    assigneeId: v.optional(v.id("employees")),
    departmentId: v.optional(v.id("departments")),
    mineOnly: v.optional(v.boolean()),
    includeArchived: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const allowed = await visibleAssigneeIds(ctx, me);

    const all = await ctx.db.query("tasks").order("desc").collect();

    const filtered = all.filter((task) => {
      if (!isVisible(task, me, allowed)) return false;
      if (!args.includeArchived && task.archivedAt) return false;
      if (args.status && task.status !== args.status) return false;
      if (args.priority && task.priority !== args.priority) return false;
      if (args.mineOnly && task.assigneeId !== me._id) return false;
      if (args.assigneeId && task.assigneeId !== args.assigneeId) return false;
      if (args.departmentId && task.departmentId !== args.departmentId) return false;
      return true;
    });

    const employees = await loadEmployeeMap(ctx, [
      ...filtered.map((t) => t.assigneeId),
      ...filtered.map((t) => t.creatorId),
    ]);

    const departments = await ctx.db.query("departments").collect();
    const departmentNames = new Map(departments.map((d) => [d._id, d.name]));

    return filtered.map((task) => ({
      ...task,
      assignee: task.assigneeId ? (employees.get(task.assigneeId) ?? null) : null,
      creator: employees.get(task.creatorId) ?? null,
      departmentName: task.departmentId
        ? (departmentNames.get(task.departmentId) ?? null)
        : null,
      commentCount: 0,
      attachmentCount: task.attachments?.length ?? 0,
    }));
  },
});

/** Counts per status, for the board headers and dashboard tiles. */
export const statusCounts = query({
  args: { mineOnly: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const allowed = await visibleAssigneeIds(ctx, me);

    const tasks = await ctx.db.query("tasks").collect();
    const counts: Record<TaskStatus, number> = {
      todo: 0,
      in_progress: 0,
      review: 0,
      completed: 0,
    };
    let overdue = 0;
    const now = Date.now();

    for (const task of tasks) {
      if (task.archivedAt) continue;
      if (!isVisible(task, me, allowed)) continue;
      if (args.mineOnly && task.assigneeId !== me._id) continue;

      counts[task.status] += 1;
      if (task.status !== "completed" && task.dueDate && task.dueDate < now) {
        overdue += 1;
      }
    }

    return { ...counts, overdue, total: Object.values(counts).reduce((a, b) => a + b, 0) };
  },
});

export const get = query({
  args: { taskId: v.id("tasks") },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const task = await ctx.db.get(args.taskId);
    if (!task) return null;

    const allowed = await visibleAssigneeIds(ctx, me);
    if (!isVisible(task, me, allowed)) forbidden("You do not have access to this task.");

    const [comments, activity, department] = await Promise.all([
      ctx.db
        .query("taskComments")
        .withIndex("by_task", (q) => q.eq("taskId", args.taskId))
        .order("asc")
        .collect(),
      ctx.db
        .query("taskActivity")
        .withIndex("by_task", (q) => q.eq("taskId", args.taskId))
        .order("desc")
        .take(50),
      task.departmentId ? ctx.db.get(task.departmentId) : null,
    ]);

    const employees = await loadEmployeeMap(ctx, [
      task.assigneeId,
      task.creatorId,
      ...comments.map((c) => c.authorId),
      ...activity.map((a) => a.actorId),
    ]);

    const attachments = await Promise.all(
      (task.attachments ?? []).map(async (attachment) => ({
        ...attachment,
        url: await ctx.storage.getUrl(attachment.storageId),
      })),
    );

    return {
      ...task,
      attachments,
      assignee: task.assigneeId ? (employees.get(task.assigneeId) ?? null) : null,
      creator: employees.get(task.creatorId) ?? null,
      departmentName: department?.name ?? null,
      comments: comments.map((comment) => ({
        ...comment,
        author: employees.get(comment.authorId) ?? null,
      })),
      activity: activity.map((entry) => ({
        ...entry,
        actor: employees.get(entry.actorId) ?? null,
      })),
      canEdit:
        can(me, "task.write") &&
        (task.assigneeId === me._id ||
          task.creatorId === me._id ||
          can(me, "task.assign")),
    };
  },
});

export const create = mutation({
  args: {
    title: v.string(),
    description: v.optional(v.string()),
    assigneeId: v.optional(v.id("employees")),
    departmentId: v.optional(v.id("departments")),
    priority: taskPriority,
    dueDate: v.optional(v.number()),
    startDate: v.optional(v.number()),
    tags: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const me = await requireCapability(ctx, "task.write");

    const title = args.title.trim();
    if (!title) invalid("A task needs a title.");

    // Assigning work to someone else is a separate capability from creating it.
    if (args.assigneeId && args.assigneeId !== me._id && !can(me, "task.assign")) {
      forbidden("You may only assign tasks to yourself.");
    }

    const taskId = await ctx.db.insert("tasks", {
      title,
      description: args.description?.trim(),
      assigneeId: args.assigneeId,
      creatorId: me._id,
      departmentId: args.departmentId ?? me.departmentId,
      priority: args.priority,
      status: "todo",
      dueDate: args.dueDate,
      startDate: args.startDate,
      progress: 0,
      tags: args.tags,
    });

    await ctx.db.insert("taskActivity", {
      taskId,
      actorId: me._id,
      type: "created",
    });

    if (args.assigneeId) {
      await notify(ctx, {
        to: args.assigneeId,
        type: "task_assigned",
        title: "New task assigned to you",
        body: title,
        href: `/tasks/${taskId}`,
        entityType: "tasks",
        entityId: taskId,
        actorId: me._id,
      });
    }

    await broadcast(ctx, {
      title: "A task was created",
      body: `${me.firstName} ${me.lastName} created "${title}".`,
      href: `/tasks/${taskId}`,
      entityType: "tasks",
      entityId: taskId,
      actorId: me._id,
    });

    return taskId;
  },
});

export const update = mutation({
  args: {
    taskId: v.id("tasks"),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    assigneeId: v.optional(v.id("employees")),
    departmentId: v.optional(v.id("departments")),
    priority: v.optional(taskPriority),
    status: v.optional(taskStatus),
    dueDate: v.optional(v.number()),
    progress: v.optional(v.number()),
    tags: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const me = await requireCapability(ctx, "task.write");
    const { taskId, ...updates } = args;

    const task = await ctx.db.get(taskId);
    if (!task) notFound("Task");

    const mayEdit =
      task.assigneeId === me._id ||
      task.creatorId === me._id ||
      can(me, "task.assign");
    if (!mayEdit) forbidden("You may only edit tasks you own or are assigned.");

    if (
      updates.assigneeId !== undefined &&
      updates.assigneeId !== task.assigneeId &&
      !can(me, "task.assign")
    ) {
      forbidden("You do not have permission to reassign tasks.");
    }

    const patch: Partial<Doc<"tasks">> = {};

    if (updates.title !== undefined) patch.title = updates.title.trim();
    if (updates.description !== undefined) patch.description = updates.description;
    if (updates.departmentId !== undefined) patch.departmentId = updates.departmentId;
    if (updates.dueDate !== undefined) patch.dueDate = updates.dueDate;
    if (updates.tags !== undefined) patch.tags = updates.tags;
    if (updates.progress !== undefined) {
      patch.progress = Math.max(0, Math.min(100, Math.round(updates.progress)));
    }

    if (updates.status !== undefined && updates.status !== task.status) {
      patch.status = updates.status;
      // Completing a task implies full progress; leaving it at 40% while the
      // card sits in Completed is the kind of inconsistency people stop trusting.
      if (updates.status === "completed") {
        patch.progress = 100;
        patch.completedAt = Date.now();
      } else if (task.status === "completed") {
        patch.completedAt = undefined;
        if (updates.progress === undefined && task.progress === 100) {
          patch.progress = 50;
        }
      }
      await ctx.db.insert("taskActivity", {
        taskId,
        actorId: me._id,
        type: "status_changed",
        from: TASK_STATUS_META[task.status].label,
        to: TASK_STATUS_META[updates.status].label,
      });
    }

    if (updates.priority !== undefined && updates.priority !== task.priority) {
      patch.priority = updates.priority;
      await ctx.db.insert("taskActivity", {
        taskId,
        actorId: me._id,
        type: "priority_changed",
        from: task.priority,
        to: updates.priority,
      });
    }

    if (updates.assigneeId !== undefined && updates.assigneeId !== task.assigneeId) {
      patch.assigneeId = updates.assigneeId;
      await ctx.db.insert("taskActivity", {
        taskId,
        actorId: me._id,
        type: "assigned",
      });

      if (updates.assigneeId) {
        await notify(ctx, {
          to: updates.assigneeId,
          type: "task_assigned",
          title: "A task was assigned to you",
          body: task.title,
          href: `/tasks/${taskId}`,
          entityType: "tasks",
          entityId: taskId,
          actorId: me._id,
        });
      }
    }

    await ctx.db.patch(taskId, patch);
    return { ok: true };
  },
});

/** Kanban drag-and-drop. Split from `update` so the board stays one round trip. */
export const setStatus = mutation({
  args: { taskId: v.id("tasks"), status: taskStatus },
  handler: async (ctx, args) => {
    const me = await requireCapability(ctx, "task.write");
    const task = await ctx.db.get(args.taskId);
    if (!task) notFound("Task");

    const mayEdit =
      task.assigneeId === me._id ||
      task.creatorId === me._id ||
      can(me, "task.assign");
    if (!mayEdit) forbidden("You may only move tasks you own or are assigned.");
    if (task.status === args.status) return { ok: true };

    await ctx.db.patch(args.taskId, {
      status: args.status,
      ...(args.status === "completed"
        ? { progress: 100, completedAt: Date.now() }
        : { completedAt: undefined }),
    });

    await ctx.db.insert("taskActivity", {
      taskId: args.taskId,
      actorId: me._id,
      type: "status_changed",
      from: TASK_STATUS_META[task.status].label,
      to: TASK_STATUS_META[args.status].label,
    });

    // Tell the other party — whoever they are relative to the actor.
    const watchers = [task.assigneeId, task.creatorId].filter(
      (id): id is Id<"employees"> => Boolean(id),
    );
    await notify(ctx, {
      to: watchers,
      type: "task_assigned",
      title: `Task moved to ${TASK_STATUS_META[args.status].label}`,
      body: task.title,
      href: `/tasks/${args.taskId}`,
      entityType: "tasks",
      entityId: args.taskId,
      actorId: me._id,
    });

    await broadcast(ctx, {
      title:
        args.status === "completed"
          ? "A task was completed"
          : `A task moved to ${TASK_STATUS_META[args.status].label}`,
      body: `${task.title} — ${me.firstName} ${me.lastName}`,
      href: `/tasks/${args.taskId}`,
      entityType: "tasks",
      entityId: args.taskId,
      actorId: me._id,
    });

    return { ok: true };
  },
});

export const addComment = mutation({
  args: { taskId: v.id("tasks"), body: v.string() },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const task = await ctx.db.get(args.taskId);
    if (!task) notFound("Task");

    const allowed = await visibleAssigneeIds(ctx, me);
    if (!isVisible(task, me, allowed)) forbidden();

    const body = args.body.trim();
    if (!body) invalid("Comment cannot be empty.");

    await ctx.db.insert("taskComments", {
      taskId: args.taskId,
      authorId: me._id,
      body,
    });

    await ctx.db.insert("taskActivity", {
      taskId: args.taskId,
      actorId: me._id,
      type: "comment_added",
    });

    const watchers = [task.assigneeId, task.creatorId].filter(
      (id): id is Id<"employees"> => Boolean(id),
    );
    await notify(ctx, {
      to: watchers,
      type: "task_comment",
      title: "New comment on a task",
      body: `${me.firstName} commented on "${task.title}"`,
      href: `/tasks/${args.taskId}`,
      entityType: "tasks",
      entityId: args.taskId,
      actorId: me._id,
    });

    return { ok: true };
  },
});

export const addAttachment = mutation({
  args: {
    taskId: v.id("tasks"),
    storageId: v.id("_storage"),
    name: v.string(),
    size: v.number(),
    contentType: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const me = await requireCapability(ctx, "task.write");
    const task = await ctx.db.get(args.taskId);
    if (!task) notFound("Task");

    const allowed = await visibleAssigneeIds(ctx, me);
    if (!isVisible(task, me, allowed)) forbidden();

    await ctx.db.patch(args.taskId, {
      attachments: [
        ...(task.attachments ?? []),
        {
          storageId: args.storageId,
          name: args.name,
          size: args.size,
          contentType: args.contentType,
          uploadedBy: me._id,
          uploadedAt: Date.now(),
        },
      ],
    });

    await ctx.db.insert("taskActivity", {
      taskId: args.taskId,
      actorId: me._id,
      type: "attachment_added",
      to: args.name,
    });

    return { ok: true };
  },
});

/** Archive rather than delete — task history feeds reports and the audit trail. */
export const archive = mutation({
  args: { taskId: v.id("tasks") },
  handler: async (ctx, args) => {
    const me = await requireCapability(ctx, "task.write");
    const task = await ctx.db.get(args.taskId);
    if (!task) notFound("Task");

    if (task.creatorId !== me._id && !can(me, "task.assign")) {
      forbidden("Only the creator or a manager can archive a task.");
    }

    await ctx.db.patch(args.taskId, { archivedAt: Date.now() });
    return { ok: true };
  },
});
