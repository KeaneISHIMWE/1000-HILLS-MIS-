import { action, internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
import { createAccount } from "@convex-dev/auth/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import type { Role } from "./lib/permissions";

/**
 * Demo data for evaluating the system — one signed-in identity per role.
 *
 * There is no open sign-up (see `auth.ts`), so a demo account cannot be made
 * from the login page: the `employees` record has to exist first, and only then
 * can a credential be attached to it. That ordering is the whole reason this
 * lives in an action rather than a mutation — `createAccount` needs an action
 * context, while the employee rows it depends on must be written in a mutation.
 *
 * Safe to re-run: every step is keyed off the employee's email, so a second run
 * adopts what is already there instead of creating duplicates.
 *
 *   bun run seed
 */

/** Shared across all five accounts — this is demo data, not a real credential. */
export const DEMO_PASSWORD = "Demo1000Hills!";

const DEPARTMENTS = [
  { code: "EXEC", name: "Executive", colorKey: "chart-1" },
  { code: "ENG", name: "Engineering", colorKey: "chart-2" },
  { code: "PC", name: "People & Culture", colorKey: "chart-3" },
  { code: "FIN", name: "Finance", colorKey: "chart-4" },
] as const;

type DemoAccount = {
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
  jobTitle: string;
  employeeCode: string;
  department: (typeof DEPARTMENTS)[number]["code"];
  /** Employee code of this person's manager, resolved after all rows exist. */
  managerCode?: string;
  location: string;
};

/**
 * Ordered so the manager exists before the employee that reports to them.
 * `managerCode` is deliberately sparse — only the `employee` row has a manager,
 * which is what makes `manager`'s `.team`-scoped capabilities visibly different
 * from `employee`'s `.own` scope when you sign in as each.
 */
const ACCOUNTS: DemoAccount[] = [
  {
    email: "admin@1000hillsenergy.com",
    firstName: "Aline",
    lastName: "Uwase",
    // Operations Officer: the role carries full system access, and is the only
    // portal that reaches both Customers and Payroll.
    role: "admin",
    jobTitle: "Operations Officer",
    employeeCode: "1HT-001",
    department: "EXEC",
    location: "Kigali HQ",
  },
  {
    email: "hr@1000hillsenergy.com",
    firstName: "Claudine",
    lastName: "Mukamana",
    role: "hr",
    jobTitle: "Head of People & Culture",
    employeeCode: "1HT-002",
    department: "PC",
    location: "Kigali HQ",
  },
  {
    email: "accounting@1000hillsenergy.com",
    firstName: "Eric",
    lastName: "Habimana",
    role: "accounting",
    jobTitle: "Finance Officer",
    employeeCode: "1HT-003",
    department: "FIN",
    location: "Kigali HQ",
  },
  {
    email: "manager@1000hillsenergy.com",
    firstName: "Patrick",
    lastName: "Nshimiyimana",
    role: "manager",
    jobTitle: "Engineering Manager",
    employeeCode: "1HT-004",
    department: "ENG",
    location: "Kigali HQ",
  },
  {
    email: "employee@1000hillsenergy.com",
    firstName: "Sandrine",
    lastName: "Ingabire",
    role: "employee",
    jobTitle: "Software Engineer",
    employeeCode: "1HT-005",
    department: "ENG",
    managerCode: "1HT-004",
    location: "Kigali HQ",
  },
];

/**
 * Writes departments and employee rows, and reports which ones still need a
 * password credential. Returns the work list for the action rather than doing
 * it here, because credential hashing is not available in a mutation.
 */
export const provision = internalMutation({
  args: {},
  returns: v.array(
    v.object({
      email: v.string(),
      name: v.string(),
      role: v.string(),
      needsAccount: v.boolean(),
    }),
  ),
  handler: async (ctx) => {
    const departmentIds = new Map<string, Id<"departments">>();

    for (const dept of DEPARTMENTS) {
      const existing = await ctx.db
        .query("departments")
        .withIndex("by_code", (q) => q.eq("code", dept.code))
        .unique();

      departmentIds.set(
        dept.code,
        existing?._id ??
          (await ctx.db.insert("departments", {
            code: dept.code,
            name: dept.name,
            colorKey: dept.colorKey,
          })),
      );
    }

    const hireDate = Date.now();
    const employeeIds = new Map<string, Id<"employees">>();
    const result = [];

    for (const account of ACCOUNTS) {
      const existing = await ctx.db
        .query("employees")
        .withIndex("by_email", (q) => q.eq("email", account.email))
        .unique();

      // Re-running the seed reconciles the job title of an existing row, so a
      // deployment seeded before the Operations Officer rename picks it up
      // without hand-editing the database.
      if (existing && existing.jobTitle !== account.jobTitle) {
        await ctx.db.patch(existing._id, { jobTitle: account.jobTitle });
      }

      const employeeId =
        existing?._id ??
        (await ctx.db.insert("employees", {
          employeeCode: account.employeeCode,
          firstName: account.firstName,
          lastName: account.lastName,
          email: account.email,
          jobTitle: account.jobTitle,
          departmentId: departmentIds.get(account.department),
          role: account.role,
          status: "active",
          employmentType: "full_time",
          hireDate,
          location: account.location,
        }));

      employeeIds.set(account.employeeCode, employeeId);

      result.push({
        email: account.email,
        name: `${account.firstName} ${account.lastName}`,
        role: account.role,
        // A linked `userId` is the marker that a credential already exists —
        // `createOrUpdateUser` sets it at the moment the account is created.
        needsAccount: existing?.userId === undefined,
      });
    }

    // Second pass: manager links, now that every row has an id.
    for (const account of ACCOUNTS) {
      if (!account.managerCode) continue;
      const employeeId = employeeIds.get(account.employeeCode);
      const managerId = employeeIds.get(account.managerCode);
      if (employeeId && managerId) {
        await ctx.db.patch(employeeId, { managerId });
      }
    }

    // Department heads, so the org chart is not empty on first look.
    const heads: Record<string, string> = {
      EXEC: "1HT-001",
      PC: "1HT-002",
      FIN: "1HT-003",
      ENG: "1HT-004",
    };
    for (const [code, employeeCode] of Object.entries(heads)) {
      const departmentId = departmentIds.get(code);
      const headEmployeeId = employeeIds.get(employeeCode);
      if (departmentId && headEmployeeId) {
        await ctx.db.patch(departmentId, { headEmployeeId });
      }
    }

    return result;
  },
});

export const run = action({
  args: {},
  returns: v.string(),
  handler: async (ctx): Promise<string> => {
    const accounts = await ctx.runMutation(internal.seed.provision, {});

    let created = 0;
    let skipped = 0;

    for (const account of accounts) {
      if (!account.needsAccount) {
        skipped++;
        continue;
      }
      await createAccount(ctx, {
        provider: "password",
        account: { id: account.email, secret: DEMO_PASSWORD },
        profile: { email: account.email, name: account.name },
      });
      created++;
    }

    const lines = accounts.map(
      (a) => `  ${a.role.padEnd(11)} ${a.email}`,
    );

    return [
      `Demo accounts ready — ${created} created, ${skipped} already existed.`,
      `Password for all accounts: ${DEMO_PASSWORD}`,
      ...lines,
    ].join("\n");
  },
});
