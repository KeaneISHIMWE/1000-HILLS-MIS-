import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import {
  requireCapability,
  requireAnyCapability,
  requireEmployee,
  notFound,
  invalid,
  forbidden,
} from "./lib/guards";
import { logAudit, AUDIT_ACTIONS } from "./lib/audit";
import { loadEmployeeMap } from "./employees";
import {
  CAPABILITIES,
  ROLE_CAPABILITIES,
  ROLE_LABELS,
  ROLES,
  type Capability,
  type Role,
} from "./lib/permissions";
import {
  isBusinessEmail,
  isEmailAddress,
  normaliseEmail,
  welcomeEmail,
} from "./lib/email";
import { appLink, businessEmailDomain, queueEmail } from "./lib/mailer";
import { broadcast } from "./lib/notify";

const role = v.union(
  v.literal("employee"),
  v.literal("manager"),
  v.literal("hr"),
  v.literal("accounting"),
  v.literal("admin"),
);

/** Everyone plus their department and manager, for the admin employee table. */
export const employees = query({
  args: {},
  handler: async (ctx) => {
    await requireAnyCapability(ctx, ["employee.read", "role.manage"]);

    const all = await ctx.db.query("employees").collect();
    const departments = await ctx.db.query("departments").collect();
    const departmentNames = new Map(departments.map((d) => [d._id, d.name]));

    const managers = await loadEmployeeMap(ctx, all.map((e) => e.managerId));

    return all
      .map((employee) => ({
        _id: employee._id,
        employeeCode: employee.employeeCode,
        name: `${employee.firstName} ${employee.lastName}`,
        email: employee.email,
        jobTitle: employee.jobTitle,
        role: employee.role,
        status: employee.status,
        employmentType: employee.employmentType,
        hireDate: employee.hireDate,
        extraCapabilities: employee.extraCapabilities ?? [],
        departmentName: employee.departmentId
          ? (departmentNames.get(employee.departmentId) ?? null)
          : null,
        departmentId: employee.departmentId,
        managerName: employee.managerId
          ? (managers.get(employee.managerId)?.name ?? null)
          : null,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  },
});

/** The role/capability matrix rendered by Admin → Roles & Permissions. */
export const permissionMatrix = query({
  args: {},
  handler: async (ctx) => {
    await requireCapability(ctx, "role.manage");

    const all = await ctx.db.query("employees").collect();
    const counts = new Map<string, number>();
    for (const employee of all) {
      if (employee.status !== "active") continue;
      counts.set(employee.role, (counts.get(employee.role) ?? 0) + 1);
    }

    return {
      capabilities: CAPABILITIES as unknown as Capability[],
      roles: ROLES.map((r) => ({
        role: r,
        capabilities: ROLE_CAPABILITIES[r] as unknown as Capability[],
        employeeCount: counts.get(r) ?? 0,
      })),
    };
  },
});

export const changeRole = mutation({
  args: { employeeId: v.id("employees"), role },
  handler: async (ctx, args) => {
    const actor = await requireCapability(ctx, "role.manage");

    const target = await ctx.db.get(args.employeeId);
    if (!target) notFound("Employee");
    if (target.role === args.role) return { ok: true };

    // Removing your own admin rights would lock you out of undoing it.
    if (target._id === actor._id && args.role !== "admin") {
      forbidden("You cannot remove your own administrator role.");
    }

    // The system must never end up with no administrator.
    if (target.role === "admin" && args.role !== "admin") {
      const all = await ctx.db.query("employees").collect();
      const remainingAdmins = all.filter(
        (e) => e.role === "admin" && e.status === "active" && e._id !== target._id,
      );
      if (remainingAdmins.length === 0) {
        invalid("There must be at least one active administrator.");
      }
    }

    await ctx.db.patch(args.employeeId, { role: args.role });

    await logAudit(ctx, {
      actor,
      action: AUDIT_ACTIONS.ROLE_CHANGE,
      entityType: "employees",
      entityId: args.employeeId,
      severity: "critical",
      meta: { from: target.role, to: args.role, employee: target.email },
    });

    await broadcast(ctx, {
      title: "An access level changed",
      body: `${target.firstName} ${target.lastName} is now ${ROLE_LABELS[args.role as Role]}.`,
      href: "/admin",
      entityType: "employees",
      entityId: args.employeeId,
      actorId: actor._id,
    });

    return { ok: true };
  },
});

/**
 * Grants or revokes a single capability on top of an employee's role.
 *
 * The escape hatch for the real org chart: an accountant who also needs to
 * review their team's reports, without inventing a new role for one person.
 */
export const setCapability = mutation({
  args: {
    employeeId: v.id("employees"),
    capability: v.string(),
    granted: v.boolean(),
  },
  handler: async (ctx, args) => {
    const actor = await requireCapability(ctx, "role.manage");

    if (!(CAPABILITIES as readonly string[]).includes(args.capability)) {
      invalid("Unknown capability.");
    }

    const target = await ctx.db.get(args.employeeId);
    if (!target) notFound("Employee");

    const current = new Set(target.extraCapabilities ?? []);
    if (args.granted) {
      current.add(args.capability);
    } else {
      current.delete(args.capability);
    }

    await ctx.db.patch(args.employeeId, {
      extraCapabilities: Array.from(current),
    });

    await logAudit(ctx, {
      actor,
      action: args.granted
        ? AUDIT_ACTIONS.CAPABILITY_GRANT
        : AUDIT_ACTIONS.CAPABILITY_REVOKE,
      entityType: "employees",
      entityId: args.employeeId,
      severity: "critical",
      meta: { capability: args.capability, employee: target.email },
    });

    return { ok: true };
  },
});

export const setEmployeeStatus = mutation({
  args: {
    employeeId: v.id("employees"),
    status: v.union(
      v.literal("active"),
      v.literal("suspended"),
      v.literal("offboarded"),
    ),
  },
  handler: async (ctx, args) => {
    const actor = await requireCapability(ctx, "employee.write");

    const target = await ctx.db.get(args.employeeId);
    if (!target) notFound("Employee");

    if (target._id === actor._id && args.status !== "active") {
      forbidden("You cannot deactivate your own account.");
    }

    if (target.role === "admin" && args.status !== "active") {
      const all = await ctx.db.query("employees").collect();
      const remaining = all.filter(
        (e) => e.role === "admin" && e.status === "active" && e._id !== target._id,
      );
      if (remaining.length === 0) {
        invalid("There must be at least one active administrator.");
      }
    }

    await ctx.db.patch(args.employeeId, { status: args.status });

    await logAudit(ctx, {
      actor,
      action: AUDIT_ACTIONS.EMPLOYEE_STATUS_CHANGE,
      entityType: "employees",
      entityId: args.employeeId,
      severity: "critical",
      meta: { from: target.status, to: args.status, employee: target.email },
    });

    return { ok: true };
  },
});

export const createEmployee = mutation({
  args: {
    firstName: v.string(),
    lastName: v.string(),
    email: v.string(),
    jobTitle: v.string(),
    role,
    departmentId: v.optional(v.id("departments")),
    managerId: v.optional(v.id("employees")),
    employmentType: v.union(
      v.literal("full_time"),
      v.literal("part_time"),
      v.literal("contract"),
      v.literal("intern"),
    ),
    hireDate: v.number(),
    phone: v.optional(v.string()),
    location: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await requireCapability(ctx, "employee.write");

    /*
     * Registration is on the business email, always.
     *
     * That address is the company's channel to the person — meeting
     * invitations, the mail relay and everything else the system sends go to
     * it — and it is the identity they sign in with. A personal address would
     * quietly become both, so a bare local part is completed to the company
     * domain and anything else on another domain is refused outright.
     */
    const domain = businessEmailDomain();
    const entered = normaliseEmail(args.email);
    const email = entered.includes("@") ? entered : `${entered}@${domain}`;

    if (!isEmailAddress(email)) invalid("Enter a valid email address.");
    if (!isBusinessEmail(email, domain)) {
      invalid(
        `Employees are registered on their business email. Use an address at @${domain}.`,
      );
    }

    const duplicate = await ctx.db
      .query("employees")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique();
    if (duplicate) invalid("An employee with that email already exists.");

    // Only an admin can mint another admin.
    if (args.role === "admin" && actor.role !== "admin") {
      forbidden("Only an administrator can create another administrator.");
    }

    const all = await ctx.db.query("employees").collect();
    const employeeCode = `THT-${String(all.length + 1).padStart(3, "0")}`;

    const employeeId = await ctx.db.insert("employees", {
      employeeCode,
      firstName: args.firstName.trim(),
      lastName: args.lastName.trim(),
      email,
      phone: args.phone?.trim(),
      jobTitle: args.jobTitle.trim(),
      departmentId: args.departmentId,
      managerId: args.managerId,
      role: args.role,
      status: "active",
      employmentType: args.employmentType,
      hireDate: args.hireDate,
      location: args.location?.trim(),
    });

    await logAudit(ctx, {
      actor,
      action: AUDIT_ACTIONS.EMPLOYEE_CREATE,
      entityType: "employees",
      entityId: employeeId,
      severity: "warning",
      meta: { email, role: args.role },
    });

    // The new hire hears about their own account on the address they were
    // registered with, which is also the proof that the address works.
    const welcomeEmailId = await queueEmail(ctx, {
      to: email,
      content: welcomeEmail({
        firstName: args.firstName.trim(),
        businessEmail: email,
        employeeCode,
        jobTitle: args.jobTitle.trim(),
        roleLabel: ROLE_LABELS[args.role as Role],
        registeredBy: `${actor.firstName} ${actor.lastName}`,
        link: appLink("/login"),
      }),
      kind: "welcome",
      fromEmployeeId: actor._id,
    });

    // Onboarding is company news: everyone already on the system is told, which
    // is also how they learn the address to reach the new person on.
    await broadcast(ctx, {
      title: "A new employee was onboarded",
      body: `${args.firstName.trim()} ${args.lastName.trim()} joined as ${args.jobTitle.trim()} (${email}).`,
      href: "/admin",
      entityType: "employees",
      entityId: employeeId,
      actorId: actor._id,
    });

    return {
      employeeId,
      employeeCode,
      email,
      welcomeEmailQueued: welcomeEmailId !== null,
    };
  },
});

export const upsertDepartment = mutation({
  args: {
    departmentId: v.optional(v.id("departments")),
    name: v.string(),
    code: v.string(),
    description: v.optional(v.string()),
    headEmployeeId: v.optional(v.id("employees")),
    colorKey: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await requireCapability(ctx, "employee.write");

    if (!args.name.trim()) invalid("A department needs a name.");

    const fields = {
      name: args.name.trim(),
      code: args.code.trim().toUpperCase(),
      description: args.description?.trim(),
      headEmployeeId: args.headEmployeeId,
      colorKey: args.colorKey,
    };

    let departmentId = args.departmentId;
    if (departmentId) {
      await ctx.db.patch(departmentId, fields);
    } else {
      departmentId = await ctx.db.insert("departments", fields);
    }

    await logAudit(ctx, {
      actor,
      action: AUDIT_ACTIONS.DEPARTMENT_UPDATE,
      entityType: "departments",
      entityId: departmentId,
      severity: "info",
      meta: { name: fields.name },
    });

    return departmentId;
  },
});

/** Audit trail, newest first. */
export const auditLog = query({
  args: {
    severity: v.optional(
      v.union(v.literal("info"), v.literal("warning"), v.literal("critical")),
    ),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireCapability(ctx, "audit.read");

    const entries = args.severity
      ? await ctx.db
          .query("auditLogs")
          .withIndex("by_severity", (q) => q.eq("severity", args.severity!))
          .order("desc")
          .take(args.limit ?? 200)
      : await ctx.db.query("auditLogs").order("desc").take(args.limit ?? 200);

    const actors = await loadEmployeeMap(ctx, entries.map((e) => e.actorId));

    return entries.map((entry) => ({
      ...entry,
      actor: entry.actorId ? (actors.get(entry.actorId) ?? null) : null,
      meta: entry.meta ? (JSON.parse(entry.meta) as Record<string, unknown>) : null,
    }));
  },
});

/** System-wide counts for the admin overview. */
export const systemStats = query({
  args: {},
  handler: async (ctx) => {
    await requireAnyCapability(ctx, ["role.manage", "audit.read", "employee.write"]);

    const [employees, departments, tasks, tickets, audit] = await Promise.all([
      ctx.db.query("employees").collect(),
      ctx.db.query("departments").collect(),
      ctx.db.query("tasks").collect(),
      ctx.db.query("tickets").collect(),
      ctx.db.query("auditLogs").order("desc").take(100),
    ]);

    const byRole: Record<string, number> = {};
    for (const employee of employees) {
      if (employee.status !== "active") continue;
      byRole[employee.role] = (byRole[employee.role] ?? 0) + 1;
    }

    return {
      totalEmployees: employees.length,
      activeEmployees: employees.filter((e) => e.status === "active").length,
      suspended: employees.filter((e) => e.status === "suspended").length,
      departments: departments.length,
      byRole,
      openTasks: tasks.filter((t) => t.status !== "completed" && !t.archivedAt).length,
      openTickets: tickets.filter(
        (t) => t.status !== "resolved" && t.status !== "closed",
      ).length,
      criticalAuditEvents: audit.filter((a) => a.severity === "critical").length,
    };
  },
});

/** Active sessions for Settings → Sessions. */
export const mySessions = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireEmployee(ctx);
    if (!me.userId) return [];

    const sessions = await ctx.db
      .query("authSessions")
      .withIndex("userId", (q) => q.eq("userId", me.userId!))
      .collect();

    return sessions.map((session) => ({
      _id: session._id,
      creationTime: session._creationTime,
      expirationTime: session.expirationTime,
    }));
  },
});
