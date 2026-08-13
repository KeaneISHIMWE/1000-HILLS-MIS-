import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import {
  requireEmployee,
  requireCapability,
  getTeamEmployeeIds,
  scopeFor,
  notFound,
  invalid,
} from "./lib/guards";
import { logAudit, AUDIT_ACTIONS } from "./lib/audit";
import { broadcast } from "./lib/notify";
import { loadEmployeeMap } from "./employees";
import {
  WORKDAY_START_MINUTES,
  LATE_GRACE_MINUTES,
  STANDARD_WORKDAY_MINUTES,
} from "./lib/domain";

const attendanceStatus = v.union(
  v.literal("present"),
  v.literal("late"),
  v.literal("absent"),
  v.literal("remote"),
  v.literal("leave"),
  v.literal("holiday"),
);

/** "yyyy-MM-dd" in the server's local zone. */
function dayKey(timestamp: number): string {
  const date = new Date(timestamp);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function minutesIntoDay(timestamp: number): number {
  const date = new Date(timestamp);
  return date.getHours() * 60 + date.getMinutes();
}

async function visibleEmployeeIds(
  ctx: QueryCtx,
  me: Doc<"employees">,
): Promise<Id<"employees">[] | null> {
  const scope = scopeFor(
    me,
    "attendance.checkin",
    "attendance.read.team",
    "attendance.read.all",
  );
  if (scope === "all") return null;
  if (scope === "team") return [me._id, ...(await getTeamEmployeeIds(ctx, me._id))];
  return [me._id];
}

/** Today's record for the signed-in employee — drives the check-in widget. */
export const today = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireEmployee(ctx);
    const key = dayKey(Date.now());

    const record = await ctx.db
      .query("attendance")
      .withIndex("by_employee_date", (q) =>
        q.eq("employeeId", me._id).eq("date", key),
      )
      .unique();

    // An approved remote-work request for today changes what check-in means.
    const remote = await ctx.db
      .query("remoteWorkRequests")
      .withIndex("by_employee", (q) => q.eq("employeeId", me._id))
      .collect();

    const onRemote = remote.some(
      (r) => r.status === "approved" && r.startDate <= key && r.endDate >= key,
    );

    return {
      date: key,
      record: record ?? null,
      checkedIn: Boolean(record?.checkInAt),
      checkedOut: Boolean(record?.checkOutAt),
      onRemote,
      // Live elapsed time is computed client-side from this so the widget can
      // tick without re-querying.
      workedMinutes: record?.workedMinutes ?? null,
    };
  },
});

export const checkIn = mutation({
  args: { note: v.optional(v.string()), location: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const me = await requireCapability(ctx, "attendance.checkin");
    const now = Date.now();
    const key = dayKey(now);

    const existing = await ctx.db
      .query("attendance")
      .withIndex("by_employee_date", (q) =>
        q.eq("employeeId", me._id).eq("date", key),
      )
      .unique();

    if (existing?.checkInAt) {
      invalid("You have already checked in today.");
    }

    const remote = await ctx.db
      .query("remoteWorkRequests")
      .withIndex("by_employee", (q) => q.eq("employeeId", me._id))
      .collect();
    const onRemote = remote.some(
      (r) => r.status === "approved" && r.startDate <= key && r.endDate >= key,
    );

    const late =
      minutesIntoDay(now) > WORKDAY_START_MINUTES + LATE_GRACE_MINUTES;
    const status: Doc<"attendance">["status"] = onRemote
      ? "remote"
      : late
        ? "late"
        : "present";

    if (existing) {
      await ctx.db.patch(existing._id, {
        checkInAt: now,
        status,
        note: args.note,
        location: args.location,
        source: "web",
      });
      return { ok: true, status };
    }

    await ctx.db.insert("attendance", {
      employeeId: me._id,
      date: key,
      checkInAt: now,
      status,
      note: args.note,
      location: args.location,
      source: "web",
    });

    return { ok: true, status };
  },
});

export const checkOut = mutation({
  args: {},
  handler: async (ctx) => {
    const me = await requireCapability(ctx, "attendance.checkin");
    const now = Date.now();
    const key = dayKey(now);

    const record = await ctx.db
      .query("attendance")
      .withIndex("by_employee_date", (q) =>
        q.eq("employeeId", me._id).eq("date", key),
      )
      .unique();

    if (!record?.checkInAt) invalid("You have not checked in today.");
    if (record.checkOutAt) invalid("You have already checked out today.");

    await ctx.db.patch(record._id, {
      checkOutAt: now,
      workedMinutes: Math.round((now - record.checkInAt) / 60000),
    });

    return { ok: true };
  },
});

/** History for the calendar and table. Range-scoped and permission-scoped. */
export const history = query({
  args: {
    employeeId: v.optional(v.id("employees")),
    from: v.string(),
    to: v.string(),
  },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const allowed = await visibleEmployeeIds(ctx, me);
    const target = args.employeeId ?? me._id;

    if (allowed !== null && !allowed.includes(target)) {
      return [];
    }

    const records = await ctx.db
      .query("attendance")
      .withIndex("by_employee", (q) => q.eq("employeeId", target))
      .collect();

    return records
      .filter((r) => r.date >= args.from && r.date <= args.to)
      .sort((a, b) => b.date.localeCompare(a.date));
  },
});

/** Company/team roll-up for the HR analytics panel. */
export const analytics = query({
  args: { from: v.string(), to: v.string() },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const allowed = await visibleEmployeeIds(ctx, me);

    const all = await ctx.db.query("attendance").collect();
    const scoped = all.filter(
      (r) =>
        r.date >= args.from &&
        r.date <= args.to &&
        (allowed === null || allowed.includes(r.employeeId)),
    );

    const byStatus = {
      present: 0,
      late: 0,
      absent: 0,
      remote: 0,
      leave: 0,
      holiday: 0,
    };
    let totalMinutes = 0;

    for (const record of scoped) {
      byStatus[record.status] += 1;
      totalMinutes += record.workedMinutes ?? 0;
    }

    // Daily present/late/absent counts for the trend chart.
    const byDate = new Map<
      string,
      { date: string; present: number; late: number; absent: number; remote: number }
    >();
    for (const record of scoped) {
      const bucket = byDate.get(record.date) ?? {
        date: record.date,
        present: 0,
        late: 0,
        absent: 0,
        remote: 0,
      };
      if (record.status === "present") bucket.present += 1;
      else if (record.status === "late") bucket.late += 1;
      else if (record.status === "absent") bucket.absent += 1;
      else if (record.status === "remote") bucket.remote += 1;
      byDate.set(record.date, bucket);
    }

    const attended = byStatus.present + byStatus.late + byStatus.remote;
    const considered = attended + byStatus.absent;

    return {
      byStatus,
      totalRecords: scoped.length,
      averageHours:
        attended > 0 ? Math.round((totalMinutes / attended / 60) * 10) / 10 : 0,
      attendanceRate:
        considered > 0 ? Math.round((attended / considered) * 100) : 100,
      punctualityRate:
        attended > 0 ? Math.round(((attended - byStatus.late) / attended) * 100) : 100,
      trend: Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date)),
    };
  },
});

/** Who is in today — the HR "live" roster. */
export const todayRoster = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireEmployee(ctx);
    const allowed = await visibleEmployeeIds(ctx, me);
    if (allowed !== null && allowed.length <= 1) return null;

    const key = dayKey(Date.now());
    const records = await ctx.db
      .query("attendance")
      .withIndex("by_date", (q) => q.eq("date", key))
      .collect();

    const scoped = records.filter(
      (r) => allowed === null || allowed.includes(r.employeeId),
    );

    const employees = await loadEmployeeMap(ctx, scoped.map((r) => r.employeeId));

    return scoped
      .map((record) => ({
        ...record,
        employee: employees.get(record.employeeId) ?? null,
      }))
      .filter((r) => r.employee !== null);
  },
});

/** HR override of a record. Always audited — a manual edit changes payroll. */
export const editRecord = mutation({
  args: {
    employeeId: v.id("employees"),
    date: v.string(),
    status: attendanceStatus,
    checkInAt: v.optional(v.number()),
    checkOutAt: v.optional(v.number()),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await requireCapability(ctx, "attendance.edit");

    const target = await ctx.db.get(args.employeeId);
    if (!target) notFound("Employee");

    const workedMinutes =
      args.checkInAt && args.checkOutAt
        ? Math.round((args.checkOutAt - args.checkInAt) / 60000)
        : args.status === "present" || args.status === "remote"
          ? STANDARD_WORKDAY_MINUTES
          : undefined;

    const existing = await ctx.db
      .query("attendance")
      .withIndex("by_employee_date", (q) =>
        q.eq("employeeId", args.employeeId).eq("date", args.date),
      )
      .unique();

    const fields = {
      status: args.status,
      checkInAt: args.checkInAt,
      checkOutAt: args.checkOutAt,
      workedMinutes,
      note: args.note,
      source: "manual" as const,
      editedBy: actor._id,
      editedAt: Date.now(),
    };

    if (existing) {
      await ctx.db.patch(existing._id, fields);
    } else {
      await ctx.db.insert("attendance", {
        employeeId: args.employeeId,
        date: args.date,
        ...fields,
      });
    }

    await broadcast(ctx, {
      title: "An attendance record was corrected",
      body: `${target.firstName} ${target.lastName} — ${args.date} set to ${args.status}.`,
      href: "/attendance",
      entityType: "attendance",
      entityId: `${args.employeeId}:${args.date}`,
      actorId: actor._id,
      requires: "attendance.read.all",
    });

    await logAudit(ctx, {
      actor,
      action: AUDIT_ACTIONS.ATTENDANCE_EDIT,
      entityType: "attendance",
      entityId: `${args.employeeId}:${args.date}`,
      severity: "warning",
      meta: { status: args.status, employee: target.email },
    });

    return { ok: true };
  },
});
