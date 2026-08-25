import { v } from "convex/values";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { createAccount, modifyAccountCredentials } from "@convex-dev/auth/server";
import type { Id } from "./_generated/dataModel";
import { normaliseEmail } from "./lib/email";
import type { Role } from "./lib/permissions";

/**
 * First-run provisioning, for a deployment with no people in it yet.
 *
 * There is no open sign-up (see `auth.ts`), which is the right rule and also a
 * bootstrapping problem: a fresh production deployment has no employee record,
 * so nobody can sign in to create one. This is the way in — run from an operator's
 * machine against the deployment, never reachable from the client:
 *
 *   npx convex run --prod setup:provisionAdmin '{"email":"…","password":"…"}'
 *
 * The same command rotates a password: if the account already exists its
 * credential is replaced rather than a second one created. Until there is a
 * password-issuing screen in Administration, this is how a lost password is
 * reset for anyone.
 */

/**
 * Sets employment status by email, for records an operator has to reach before
 * anybody can sign in to reach them.
 *
 * The reason this exists: a deployment seeded with demo data has accounts whose
 * password is in source control. Suspending them stops `requireEmployee` from
 * resolving, so those credentials reach no data, and the record is kept rather
 * than deleted so the history stays intact and the change is reversible.
 *
 *   npx convex run --prod setup:setStatusByEmail \
 *     '{"emails":["…"],"status":"suspended"}'
 */
export const setStatusByEmail = internalMutation({
  args: {
    emails: v.array(v.string()),
    status: v.union(
      v.literal("active"),
      v.literal("suspended"),
      v.literal("offboarded"),
    ),
  },
  handler: async (ctx, args) => {
    const changed: string[] = [];
    const missing: string[] = [];

    for (const raw of args.emails) {
      const email = normaliseEmail(raw);
      const employee = await ctx.db
        .query("employees")
        .withIndex("by_email", (q) => q.eq("email", email))
        .unique();

      if (!employee) {
        missing.push(email);
        continue;
      }

      if (employee.status !== args.status) {
        await ctx.db.patch(employee._id, { status: args.status });
      }
      changed.push(`${employee.employeeCode} ${email}`);
    }

    return { status: args.status, changed, missing };
  },
});

/** Writes the employee record, adopting one that is already there. */
export const ensureEmployee = internalMutation({
  args: {
    email: v.string(),
    firstName: v.string(),
    lastName: v.string(),
    jobTitle: v.string(),
    role: v.union(
      v.literal("employee"),
      v.literal("manager"),
      v.literal("hr"),
      v.literal("accounting"),
      v.literal("admin"),
    ),
    departmentCode: v.optional(v.string()),
    departmentName: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const email = normaliseEmail(args.email);

    let departmentId: Id<"departments"> | undefined;
    if (args.departmentCode) {
      const code = args.departmentCode.toUpperCase();
      const existing = await ctx.db
        .query("departments")
        .withIndex("by_code", (q) => q.eq("code", code))
        .unique();

      departmentId =
        existing?._id ??
        (await ctx.db.insert("departments", {
          code,
          name: args.departmentName ?? code,
          colorKey: "chart-1",
        }));
    }

    const existing = await ctx.db
      .query("employees")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        firstName: args.firstName,
        lastName: args.lastName,
        jobTitle: args.jobTitle,
        role: args.role,
        status: "active",
        ...(departmentId ? { departmentId } : {}),
      });

      return {
        employeeId: existing._id,
        employeeCode: existing.employeeCode,
        hasAccount: existing.userId !== undefined,
        created: false,
      };
    }

    const all = await ctx.db.query("employees").collect();
    const employeeCode = `1HT-${String(all.length + 1).padStart(3, "0")}`;

    const employeeId = await ctx.db.insert("employees", {
      employeeCode,
      firstName: args.firstName,
      lastName: args.lastName,
      email,
      jobTitle: args.jobTitle,
      departmentId,
      role: args.role,
      status: "active",
      employmentType: "full_time",
      hireDate: Date.now(),
      location: "Kigali HQ",
    });

    if (departmentId) {
      const department = await ctx.db.get(departmentId);
      if (department && !department.headEmployeeId) {
        await ctx.db.patch(departmentId, { headEmployeeId: employeeId });
      }
    }

    return { employeeId, employeeCode, hasAccount: false, created: true };
  },
});

type ProvisionResult = {
  email: string;
  employeeCode: string;
  action: "employee_and_account_created" | "account_created" | "password_rotated";
};

/**
 * Creates the employee record and attaches a password credential to it.
 *
 * An action rather than a mutation because hashing the secret is not available
 * in a mutation context — the same reason `seed.ts` is split the way it is.
 *
 * The return type is annotated rather than inferred: the handler calls a
 * function from its own module through `internal`, and TypeScript cannot infer
 * through that cycle.
 */
export const provisionAdmin = internalAction({
  args: {
    email: v.string(),
    password: v.string(),
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
    jobTitle: v.optional(v.string()),
    role: v.optional(v.string()),
    departmentCode: v.optional(v.string()),
    departmentName: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<ProvisionResult> => {
    const email = normaliseEmail(args.email);
    if (!email.includes("@")) {
      throw new Error("Pass a full email address.");
    }
    if (args.password.length < 8) {
      throw new Error("The password must be at least 8 characters.");
    }

    const role = (args.role ?? "admin") as Role;
    const firstName = args.firstName ?? "Aline";
    const lastName = args.lastName ?? "Uwase";

    const employee = await ctx.runMutation(internal.setup.ensureEmployee, {
      email,
      firstName,
      lastName,
      jobTitle: args.jobTitle ?? "Operations Officer",
      role:
        role === "employee" ||
        role === "manager" ||
        role === "hr" ||
        role === "accounting" ||
        role === "admin"
          ? role
          : "admin",
      departmentCode: args.departmentCode ?? "EXEC",
      departmentName: args.departmentName ?? "Executive",
    });

    const name = `${firstName} ${lastName}`;

    if (employee.hasAccount) {
      // Rotation: replace the secret on the existing credential rather than
      // creating a second account for the same address.
      await modifyAccountCredentials(ctx, {
        provider: "password",
        account: { id: email, secret: args.password },
      });

      return {
        email,
        employeeCode: employee.employeeCode,
        action: "password_rotated" as const,
      };
    }

    await createAccount(ctx, {
      provider: "password",
      account: { id: email, secret: args.password },
      profile: { email, name },
    });

    return {
      email,
      employeeCode: employee.employeeCode,
      action: employee.created
        ? ("employee_and_account_created" as const)
        : ("account_created" as const),
    };
  },
});

export const employeeAuthState = internalQuery({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const email = normaliseEmail(args.email);
    const employee = await ctx.db
      .query("employees")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique();

    if (!employee) return null;

    return {
      email: employee.email,
      name: `${employee.firstName} ${employee.lastName}`,
      hasAccount: employee.userId !== undefined,
    };
  },
});

/**
 * Replaces the password on an existing employee without rewriting their
 * record. Use this when `provisionAdmin` would clobber name, role or
 * department just to rotate a secret.
 */
export const rotatePassword = internalAction({
  args: {
    email: v.string(),
    password: v.string(),
  },
  handler: async (ctx, args) => {
    const email = normaliseEmail(args.email);
    if (args.password.length < 8) {
      throw new Error("The password must be at least 8 characters.");
    }

    const employee = await ctx.runQuery(internal.setup.employeeAuthState, {
      email,
    });
    if (!employee) {
      throw new Error("No employee exists for that email.");
    }

    if (employee.hasAccount) {
      await modifyAccountCredentials(ctx, {
        provider: "password",
        account: { id: email, secret: args.password },
      });
      return { email, action: "password_rotated" as const };
    }

    await createAccount(ctx, {
      provider: "password",
      account: { id: email, secret: args.password },
      profile: { email, name: employee.name },
    });
    return { email, action: "account_created" as const };
  },
});
