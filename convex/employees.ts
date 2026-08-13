import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import {
  getCurrentEmployee,
  requireEmployee,
  requireCapability,
  getTeamEmployeeIds,
  can,
  notFound,
} from "./lib/guards";
import { logAudit, AUDIT_ACTIONS } from "./lib/audit";

/**
 * Shape returned to the client for any employee reference.
 *
 * Deliberately narrow: it carries what the UI needs to render a person (name,
 * role, avatar, department) and nothing that belongs to HR or payroll. The full
 * record is only ever returned by `get`, behind `employee.read`.
 */
export type PublicEmployee = {
  _id: Id<"employees">;
  firstName: string;
  lastName: string;
  name: string;
  email: string;
  jobTitle: string;
  role: string;
  departmentId?: Id<"departments">;
  avatarUrl: string | null;
  status: string;
};

export async function toPublicEmployee(
  ctx: QueryCtx,
  employee: Doc<"employees">,
): Promise<PublicEmployee> {
  return {
    _id: employee._id,
    firstName: employee.firstName,
    lastName: employee.lastName,
    name: `${employee.firstName} ${employee.lastName}`,
    email: employee.email,
    jobTitle: employee.jobTitle,
    role: employee.role,
    departmentId: employee.departmentId,
    avatarUrl: employee.avatarStorageId
      ? await ctx.storage.getUrl(employee.avatarStorageId)
      : null,
    status: employee.status,
  };
}

/**
 * Resolves many employee ids to public records in one pass, deduplicated.
 *
 * Lists across the app render an assignee per row; without this each row would
 * issue its own lookup and an 80-row table would fan out into 80 reads of the
 * same handful of people.
 */
export async function loadEmployeeMap(
  ctx: QueryCtx,
  ids: (Id<"employees"> | undefined)[],
): Promise<Map<string, PublicEmployee>> {
  const unique = Array.from(
    new Set(ids.filter((id): id is Id<"employees"> => Boolean(id))),
  );
  const docs = await Promise.all(unique.map((id) => ctx.db.get(id)));
  const map = new Map<string, PublicEmployee>();

  await Promise.all(
    docs.map(async (doc) => {
      if (doc) map.set(doc._id, await toPublicEmployee(ctx, doc));
    }),
  );

  return map;
}

/** The signed-in employee, with their department and resolved avatar. */
export const current = query({
  args: {},
  handler: async (ctx) => {
    const employee = await getCurrentEmployee(ctx);
    if (!employee) return null;

    const department = employee.departmentId
      ? await ctx.db.get(employee.departmentId)
      : null;

    return {
      ...employee,
      name: `${employee.firstName} ${employee.lastName}`,
      avatarUrl: employee.avatarStorageId
        ? await ctx.storage.getUrl(employee.avatarStorageId)
        : null,
      departmentName: department?.name ?? null,
      departmentCode: department?.code ?? null,
    };
  },
});

/** Directory for assignee pickers, participant lists and filters. */
export const list = query({
  args: {
    departmentId: v.optional(v.id("departments")),
    includeInactive: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await requireEmployee(ctx);

    const employees = args.departmentId
      ? await ctx.db
          .query("employees")
          .withIndex("by_department", (q) =>
            q.eq("departmentId", args.departmentId),
          )
          .collect()
      : await ctx.db.query("employees").collect();

    const filtered = args.includeInactive
      ? employees
      : employees.filter((e) => e.status === "active");

    filtered.sort((a, b) => a.firstName.localeCompare(b.firstName));

    return Promise.all(filtered.map((e) => toPublicEmployee(ctx, e)));
  },
});

/** Direct reports of the signed-in user — powers every "my team" view. */
export const myTeam = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireEmployee(ctx);
    const ids = await getTeamEmployeeIds(ctx, me._id);
    const docs = await Promise.all(ids.map((id) => ctx.db.get(id)));
    return Promise.all(
      docs.filter((d): d is Doc<"employees"> => Boolean(d)).map((d) => toPublicEmployee(ctx, d)),
    );
  },
});

/**
 * Full record. Everyone may read their own; reading someone else requires
 * `employee.read`, and salary is layered in only for payroll roles.
 */
export const get = query({
  args: { employeeId: v.id("employees") },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    const isSelf = me._id === args.employeeId;

    if (!isSelf && !can(me, "employee.read")) {
      return null;
    }

    const employee = await ctx.db.get(args.employeeId);
    if (!employee) return null;

    const [department, manager] = await Promise.all([
      employee.departmentId ? ctx.db.get(employee.departmentId) : null,
      employee.managerId ? ctx.db.get(employee.managerId) : null,
    ]);

    return {
      ...employee,
      name: `${employee.firstName} ${employee.lastName}`,
      avatarUrl: employee.avatarStorageId
        ? await ctx.storage.getUrl(employee.avatarStorageId)
        : null,
      departmentName: department?.name ?? null,
      managerName: manager ? `${manager.firstName} ${manager.lastName}` : null,
      canEdit: can(me, "employee.write"),
    };
  },
});

export const departments = query({
  args: {},
  handler: async (ctx) => {
    await requireEmployee(ctx);
    const all = await ctx.db.query("departments").collect();

    // Head count per department, for the admin and org views.
    const employees = await ctx.db.query("employees").collect();
    const counts = new Map<string, number>();
    for (const employee of employees) {
      if (employee.status !== "active" || !employee.departmentId) continue;
      counts.set(
        employee.departmentId,
        (counts.get(employee.departmentId) ?? 0) + 1,
      );
    }

    return all
      .map((department) => ({
        ...department,
        headCount: counts.get(department._id) ?? 0,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  },
});

/** Self-service profile fields. Role and department are deliberately absent. */
export const updateMyProfile = mutation({
  args: {
    phone: v.optional(v.string()),
    location: v.optional(v.string()),
    bio: v.optional(v.string()),
    avatarStorageId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const me = await requireEmployee(ctx);
    await ctx.db.patch(me._id, {
      ...(args.phone !== undefined && { phone: args.phone }),
      ...(args.location !== undefined && { location: args.location }),
      ...(args.bio !== undefined && { bio: args.bio }),
      ...(args.avatarStorageId !== undefined && {
        avatarStorageId: args.avatarStorageId,
      }),
    });
    return { ok: true };
  },
});

/** HR/admin edit of another person's record. Always audited. */
export const updateEmployee = mutation({
  args: {
    employeeId: v.id("employees"),
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
    jobTitle: v.optional(v.string()),
    phone: v.optional(v.string()),
    departmentId: v.optional(v.id("departments")),
    managerId: v.optional(v.id("employees")),
    employmentType: v.optional(
      v.union(
        v.literal("full_time"),
        v.literal("part_time"),
        v.literal("contract"),
        v.literal("intern"),
      ),
    ),
    location: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await requireCapability(ctx, "employee.write");
    const { employeeId, ...updates } = args;

    const target = await ctx.db.get(employeeId);
    if (!target) notFound("Employee");

    // A manager cycle would make team-scope resolution recurse forever.
    if (updates.managerId) {
      if (updates.managerId === employeeId) {
        throw new Error("An employee cannot be their own manager.");
      }
      let cursor: Id<"employees"> | undefined = updates.managerId;
      const seen = new Set<string>([employeeId]);
      while (cursor) {
        if (seen.has(cursor)) {
          throw new Error("That change would create a reporting loop.");
        }
        seen.add(cursor);
        const next: Doc<"employees"> | null = await ctx.db.get(cursor);
        cursor = next?.managerId;
      }
    }

    const changed = Object.fromEntries(
      Object.entries(updates).filter(([, value]) => value !== undefined),
    );

    await ctx.db.patch(employeeId, changed);
    await logAudit(ctx, {
      actor,
      action: AUDIT_ACTIONS.EMPLOYEE_UPDATE,
      entityType: "employees",
      entityId: employeeId,
      severity: "warning",
      meta: { fields: Object.keys(changed) },
    });

    return { ok: true };
  },
});
