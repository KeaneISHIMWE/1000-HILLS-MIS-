import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import {
  requireEmployee,
  requireCapability,
  can,
  forbidden,
  notFound,
  invalid,
} from "./lib/guards";
import { logAudit, AUDIT_ACTIONS } from "./lib/audit";
import { notify, broadcast } from "./lib/notify";
import { loadEmployeeMap } from "./employees";
import { CURRENCY } from "./lib/domain";

const deductionType = v.union(
  v.literal("tax"),
  v.literal("pension"),
  v.literal("insurance"),
  v.literal("loan"),
  v.literal("other"),
);

/**
 * Rwanda PAYE bands, monthly, in RWF.
 *
 * Progressive: each band applies only to the portion of income within it.
 * Kept here rather than in the seed so payroll runs stay reproducible and the
 * calculation is reviewable in one place.
 */
const PAYE_BANDS = [
  { upTo: 60_000, rate: 0 },
  { upTo: 100_000, rate: 0.2 },
  { upTo: Infinity, rate: 0.3 },
];

const PENSION_EMPLOYEE_RATE = 0.03;

export function calculatePaye(taxableIncome: number): number {
  let remaining = taxableIncome;
  let previousCeiling = 0;
  let tax = 0;

  for (const band of PAYE_BANDS) {
    if (remaining <= 0) break;
    const bandWidth = band.upTo - previousCeiling;
    const taxedHere = Math.min(remaining, bandWidth);
    tax += taxedHere * band.rate;
    remaining -= taxedHere;
    previousCeiling = band.upTo;
  }

  return Math.round(tax);
}

/* ------------------------------------------------------------ Own payslips */

/**
 * The signed-in employee's own payslips.
 *
 * Separate from `records` so that reading your own pay needs no elevated
 * capability and generates no audit noise — it is only *other people's*
 * compensation that is sensitive.
 */
export const myPayslips = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireCapability(ctx, "payroll.read.own");

    const records = await ctx.db
      .query("payrollRecords")
      .withIndex("by_employee", (q) => q.eq("employeeId", me._id))
      .collect();

    const periods = await Promise.all(
      records.map((record) => ctx.db.get(record.periodId)),
    );
    const periodMap = new Map(
      periods.filter((p): p is Doc<"payrollPeriods"> => Boolean(p)).map((p) => [p._id, p]),
    );

    return records
      .map((record) => ({
        ...record,
        period: periodMap.get(record.periodId) ?? null,
      }))
      // Draft runs are not yet real money; showing them would cause questions
      // about numbers that are still being edited.
      .filter((r) => r.period && r.period.status !== "draft")
      .sort((a, b) =>
        (b.period?.startDate ?? "").localeCompare(a.period?.startDate ?? ""),
      );
  },
});

/* ------------------------------------------------------------ Periods */

export const listPeriods = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireEmployee(ctx);

    // Everyone can see that a period exists and whether they have been paid;
    // only payroll roles see the amounts inside it.
    const periods = await ctx.db
      .query("payrollPeriods")
      .withIndex("by_start")
      .order("desc")
      .collect();

    const seesAll = can(me, "payroll.read.all");
    const records = await ctx.db.query("payrollRecords").collect();

    return periods
      .filter((period) => seesAll || period.status !== "draft")
      .map((period) => {
        const inPeriod = records.filter((r) => r.periodId === period._id);
        return {
          ...period,
          employeeCount: inPeriod.length,
          totalNet: seesAll
            ? inPeriod.reduce((sum, r) => sum + r.netPay, 0)
            : null,
          totalGross: seesAll
            ? inPeriod.reduce((sum, r) => sum + r.grossPay, 0)
            : null,
        };
      });
  },
});

/**
 * Every record in a period. Restricted to payroll roles and audited on access —
 * "who looked at salaries, and when" is the question that actually gets asked.
 */
export const periodRecords = query({
  args: { periodId: v.id("payrollPeriods") },
  handler: async (ctx, args) => {
    const me = await requireCapability(ctx, "payroll.read.all");

    const period = await ctx.db.get(args.periodId);
    if (!period) return null;

    const records = await ctx.db
      .query("payrollRecords")
      .withIndex("by_period", (q) => q.eq("periodId", args.periodId))
      .collect();

    const employees = await loadEmployeeMap(ctx, records.map((r) => r.employeeId));

    return {
      period,
      records: records
        .map((record) => ({
          ...record,
          employee: employees.get(record.employeeId) ?? null,
        }))
        .sort((a, b) => (a.employee?.name ?? "").localeCompare(b.employee?.name ?? "")),
      totals: {
        gross: records.reduce((sum, r) => sum + r.grossPay, 0),
        deductions: records.reduce((sum, r) => sum + r.totalDeductions, 0),
        net: records.reduce((sum, r) => sum + r.netPay, 0),
        count: records.length,
      },
      canWrite: can(me, "payroll.write"),
      canApprove: can(me, "payroll.approve"),
    };
  },
});

/**
 * Records the fact that someone opened a payroll period.
 *
 * A query cannot write, so the audit entry is logged by the client calling this
 * immediately after opening the view. It is intentionally cheap and idempotent.
 */
export const logPayrollAccess = mutation({
  args: { periodId: v.id("payrollPeriods") },
  handler: async (ctx, args) => {
    const actor = await requireCapability(ctx, "payroll.read.all");
    await logAudit(ctx, {
      actor,
      action: AUDIT_ACTIONS.PAYROLL_VIEW_ALL,
      entityType: "payrollPeriods",
      entityId: args.periodId,
      severity: "warning",
    });
    return { ok: true };
  },
});

export const createPeriod = mutation({
  args: {
    label: v.string(),
    startDate: v.string(),
    endDate: v.string(),
    payDate: v.string(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await requireCapability(ctx, "payroll.write");

    if (args.endDate < args.startDate) {
      invalid("The period end cannot be before its start.");
    }

    const periodId = await ctx.db.insert("payrollPeriods", {
      label: args.label.trim(),
      startDate: args.startDate,
      endDate: args.endDate,
      payDate: args.payDate,
      status: "draft",
      currency: CURRENCY,
      createdBy: actor._id,
      note: args.note?.trim(),
    });

    await logAudit(ctx, {
      actor,
      action: AUDIT_ACTIONS.PAYROLL_PERIOD_CREATE,
      entityType: "payrollPeriods",
      entityId: periodId,
      severity: "warning",
      meta: { label: args.label },
    });

    return periodId;
  },
});

/**
 * Generates a draft record per active employee from their salary profile.
 *
 * Attendance in the window drives the pro-rata: unpaid absences reduce gross,
 * while approved leave and remote days count as worked. Statutory deductions
 * are computed here rather than entered by hand so a run is reproducible.
 */
export const generateRecords = mutation({
  args: { periodId: v.id("payrollPeriods") },
  handler: async (ctx, args) => {
    const actor = await requireCapability(ctx, "payroll.write");

    const period = await ctx.db.get(args.periodId);
    if (!period) notFound("Payroll period");
    if (period.status !== "draft") {
      invalid("Records can only be generated while the period is a draft.");
    }

    const existing = await ctx.db
      .query("payrollRecords")
      .withIndex("by_period", (q) => q.eq("periodId", args.periodId))
      .collect();
    await Promise.all(existing.map((record) => ctx.db.delete(record._id)));

    const employees = await ctx.db.query("employees").collect();
    const active = employees.filter((e) => e.status === "active");

    const profiles = await ctx.db.query("salaryProfiles").collect();
    const profileMap = new Map(profiles.map((p) => [p.employeeId, p]));

    const attendance = await ctx.db.query("attendance").collect();

    let created = 0;

    for (const employee of active) {
      const profile = profileMap.get(employee._id);
      if (!profile) continue;

      const inWindow = attendance.filter(
        (record) =>
          record.employeeId === employee._id &&
          record.date >= period.startDate &&
          record.date <= period.endDate,
      );

      const worked = inWindow.filter(
        (r) =>
          r.status === "present" ||
          r.status === "late" ||
          r.status === "remote" ||
          r.status === "leave",
      ).length;
      const absent = inWindow.filter((r) => r.status === "absent").length;
      const totalDays = worked + absent;

      // Only pro-rate when there is attendance data; otherwise pay in full
      // rather than silently docking someone with no records.
      const ratio = totalDays > 0 ? worked / totalDays : 1;
      const baseSalary = Math.round(profile.baseSalary * ratio);

      const transport = Math.round(profile.baseSalary * 0.1);
      const allowances = [{ label: "Transport allowance", amount: transport }];
      const grossPay = baseSalary + transport;

      const pension = Math.round(baseSalary * PENSION_EMPLOYEE_RATE);
      const paye = calculatePaye(grossPay - pension);

      const deductions = [
        { label: "PAYE", amount: paye, type: "tax" as const },
        { label: "RSSB pension (3%)", amount: pension, type: "pension" as const },
      ];

      const totalDeductions = deductions.reduce((sum, d) => sum + d.amount, 0);

      await ctx.db.insert("payrollRecords", {
        periodId: args.periodId,
        employeeId: employee._id,
        baseSalary,
        allowances,
        deductions,
        grossPay,
        totalDeductions,
        netPay: grossPay - totalDeductions,
        currency: period.currency,
        daysWorked: worked,
        note: absent > 0 ? `${absent} unpaid absence(s) in period` : undefined,
      });

      created += 1;
    }

    await ctx.db.patch(args.periodId, { status: "processing" });

    await logAudit(ctx, {
      actor,
      action: AUDIT_ACTIONS.PAYROLL_RECORD_UPDATE,
      entityType: "payrollPeriods",
      entityId: args.periodId,
      severity: "critical",
      meta: { generated: created },
    });

    return { created };
  },
});

export const updateRecord = mutation({
  args: {
    recordId: v.id("payrollRecords"),
    allowances: v.optional(
      v.array(v.object({ label: v.string(), amount: v.number() })),
    ),
    deductions: v.optional(
      v.array(
        v.object({
          label: v.string(),
          amount: v.number(),
          type: deductionType,
        }),
      ),
    ),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await requireCapability(ctx, "payroll.write");

    const record = await ctx.db.get(args.recordId);
    if (!record) notFound("Payroll record");

    const period = await ctx.db.get(record.periodId);
    // Once approved, the numbers are what people were told they would be paid.
    if (period && (period.status === "approved" || period.status === "paid")) {
      invalid("This period is locked and can no longer be edited.");
    }

    const allowances = args.allowances ?? record.allowances;
    const deductions = args.deductions ?? record.deductions;

    if (allowances.some((a) => a.amount < 0) || deductions.some((d) => d.amount < 0)) {
      invalid("Amounts cannot be negative.");
    }

    const grossPay =
      record.baseSalary + allowances.reduce((sum, a) => sum + a.amount, 0);
    const totalDeductions = deductions.reduce((sum, d) => sum + d.amount, 0);

    if (totalDeductions > grossPay) {
      invalid("Deductions cannot exceed gross pay.");
    }

    await ctx.db.patch(args.recordId, {
      allowances,
      deductions,
      grossPay,
      totalDeductions,
      netPay: grossPay - totalDeductions,
      note: args.note ?? record.note,
    });

    await logAudit(ctx, {
      actor,
      action: AUDIT_ACTIONS.PAYROLL_RECORD_UPDATE,
      entityType: "payrollRecords",
      entityId: args.recordId,
      severity: "critical",
    });

    return { ok: true };
  },
});

export const approvePeriod = mutation({
  args: { periodId: v.id("payrollPeriods") },
  handler: async (ctx, args) => {
    const actor = await requireCapability(ctx, "payroll.approve");

    const period = await ctx.db.get(args.periodId);
    if (!period) notFound("Payroll period");
    if (period.status !== "processing") {
      invalid("Only a period being processed can be approved.");
    }

    // Approving a run you created yourself removes the second pair of eyes
    // that makes approval meaningful.
    if (period.createdBy === actor._id) {
      forbidden(
        "A payroll run must be approved by someone other than the person who created it.",
      );
    }

    await ctx.db.patch(args.periodId, {
      status: "approved",
      approvedBy: actor._id,
      approvedAt: Date.now(),
    });

    await logAudit(ctx, {
      actor,
      action: AUDIT_ACTIONS.PAYROLL_PERIOD_APPROVE,
      entityType: "payrollPeriods",
      entityId: args.periodId,
      severity: "critical",
      meta: { label: period.label },
    });

    return { ok: true };
  },
});

export const markPaid = mutation({
  args: { periodId: v.id("payrollPeriods") },
  handler: async (ctx, args) => {
    const actor = await requireCapability(ctx, "payroll.approve");

    const period = await ctx.db.get(args.periodId);
    if (!period) notFound("Payroll period");
    if (period.status !== "approved") {
      invalid("Only an approved period can be marked as paid.");
    }

    await ctx.db.patch(args.periodId, { status: "paid", paidAt: Date.now() });

    const records = await ctx.db
      .query("payrollRecords")
      .withIndex("by_period", (q) => q.eq("periodId", args.periodId))
      .collect();

    /*
     * Everyone in the run is told they have been paid, but without a link:
     * Payroll is a Finance page now, so the payslip itself comes from the
     * Finance Officer rather than from a route the reader cannot open.
     */
    await notify(ctx, {
      to: records.map((r) => r.employeeId),
      type: "payroll_published",
      title: "You have been paid",
      body: `${period.label} has been paid. Your payslip is available from the Finance Officer.`,
      entityType: "payrollPeriods",
      entityId: args.periodId,
      actorId: actor._id,
      excludeActor: false,
    });

    // No figures: the announcement says a run closed, not what it contained.
    await broadcast(ctx, {
      title: "A payroll run was paid",
      body: `${period.label} — ${records.length} employee${records.length === 1 ? "" : "s"}.`,
      href: `/payroll/${args.periodId}`,
      entityType: "payrollPeriods",
      entityId: args.periodId,
      actorId: actor._id,
      requires: "payroll.read.all",
    });

    await logAudit(ctx, {
      actor,
      action: AUDIT_ACTIONS.PAYROLL_PERIOD_PAY,
      entityType: "payrollPeriods",
      entityId: args.periodId,
      severity: "critical",
      meta: { label: period.label, employees: records.length },
    });

    return { ok: true };
  },
});

/* ------------------------------------------------------- Salary profiles */

export const salaryProfiles = query({
  args: {},
  handler: async (ctx) => {
    await requireCapability(ctx, "payroll.read.all");

    const profiles = await ctx.db.query("salaryProfiles").collect();
    const employees = await loadEmployeeMap(ctx, profiles.map((p) => p.employeeId));

    return profiles
      .map((profile) => ({
        ...profile,
        employee: employees.get(profile.employeeId) ?? null,
      }))
      .filter((p) => p.employee !== null);
  },
});

export const setSalaryProfile = mutation({
  args: {
    employeeId: v.id("employees"),
    baseSalary: v.number(),
    effectiveFrom: v.number(),
    bankName: v.optional(v.string()),
    bankAccountLast4: v.optional(v.string()),
    taxId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await requireCapability(ctx, "payroll.write");

    if (args.baseSalary < 0) invalid("Salary cannot be negative.");

    const existing = await ctx.db
      .query("salaryProfiles")
      .withIndex("by_employee", (q) => q.eq("employeeId", args.employeeId))
      .unique();

    const fields = {
      employeeId: args.employeeId,
      baseSalary: args.baseSalary,
      currency: CURRENCY,
      effectiveFrom: args.effectiveFrom,
      bankName: args.bankName?.trim(),
      // Only the last four digits are ever stored — the full account number is
      // not needed by this system, so it is not collected.
      bankAccountLast4: args.bankAccountLast4?.trim().slice(-4),
      taxId: args.taxId?.trim(),
      updatedBy: actor._id,
    };

    if (existing) {
      await ctx.db.patch(existing._id, fields);
    } else {
      await ctx.db.insert("salaryProfiles", fields);
    }

    await logAudit(ctx, {
      actor,
      action: AUDIT_ACTIONS.SALARY_PROFILE_UPDATE,
      entityType: "salaryProfiles",
      entityId: args.employeeId,
      severity: "critical",
    });

    return { ok: true };
  },
});

/** Cost summary for the payroll dashboard. */
export const summary = query({
  args: {},
  handler: async (ctx) => {
    await requireCapability(ctx, "payroll.read.all");

    const [periods, records, profiles] = await Promise.all([
      ctx.db.query("payrollPeriods").collect(),
      ctx.db.query("payrollRecords").collect(),
      ctx.db.query("salaryProfiles").collect(),
    ]);

    const paid = periods.filter((p) => p.status === "paid");
    const latest = paid.sort((a, b) => b.startDate.localeCompare(a.startDate))[0];
    const latestRecords = latest
      ? records.filter((r) => r.periodId === latest._id)
      : [];

    return {
      periods: periods.length,
      pendingApproval: periods.filter((p) => p.status === "processing").length,
      monthlyCost: profiles.reduce((sum, p) => sum + p.baseSalary, 0),
      latestPeriodLabel: latest?.label ?? null,
      latestNetTotal: latestRecords.reduce((sum, r) => sum + r.netPay, 0),
      latestEmployeeCount: latestRecords.length,
      onPayroll: profiles.length,
    };
  },
});
