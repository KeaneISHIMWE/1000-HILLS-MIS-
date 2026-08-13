import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

type Severity = "info" | "warning" | "critical";

/**
 * Append-only audit trail, surfaced in Admin → Audit Log.
 *
 * Written for anything a reviewer would want to reconstruct after the fact:
 * payroll access, role changes, permission grants and employee record edits.
 * Reads of other people's compensation are logged too — not just writes — since
 * "who looked at salaries" is the question that actually gets asked.
 */
export async function logAudit(
  ctx: MutationCtx,
  args: {
    actor: Doc<"employees"> | null;
    action: string;
    entityType?: string;
    entityId?: string | Id<string & never>;
    severity?: Severity;
    meta?: Record<string, unknown>;
  },
): Promise<void> {
  await ctx.db.insert("auditLogs", {
    actorId: args.actor?._id,
    action: args.action,
    entityType: args.entityType,
    entityId: args.entityId ? String(args.entityId) : undefined,
    severity: args.severity ?? "info",
    meta: args.meta ? JSON.stringify(args.meta) : undefined,
  });
}

export const AUDIT_ACTIONS = {
  PAYROLL_VIEW_ALL: "payroll.view_all",
  PAYROLL_VIEW_RECORD: "payroll.view_record",
  PAYROLL_PERIOD_CREATE: "payroll.period_create",
  PAYROLL_PERIOD_APPROVE: "payroll.period_approve",
  PAYROLL_PERIOD_PAY: "payroll.period_pay",
  PAYROLL_RECORD_UPDATE: "payroll.record_update",
  SALARY_PROFILE_UPDATE: "payroll.salary_profile_update",
  ROLE_CHANGE: "admin.role_change",
  CAPABILITY_GRANT: "admin.capability_grant",
  CAPABILITY_REVOKE: "admin.capability_revoke",
  EMPLOYEE_CREATE: "admin.employee_create",
  EMPLOYEE_UPDATE: "admin.employee_update",
  EMPLOYEE_STATUS_CHANGE: "admin.employee_status_change",
  ATTENDANCE_EDIT: "attendance.manual_edit",
  DEPARTMENT_UPDATE: "admin.department_update",
  LOGIN_SUCCESS: "auth.login",
} as const;
