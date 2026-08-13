import { ConvexError } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx, MutationCtx } from "../_generated/server";
import {
  type Capability,
  type Role,
  type Scope,
  hasCapability,
  resolveScope,
} from "./permissions";

export type AnyCtx = QueryCtx | MutationCtx;

/**
 * Server-side access control. Every query and mutation that touches business
 * data goes through here.
 *
 * The client mirrors `permissions.ts` to decide what to render, but that is a
 * convenience only — hiding a button is not access control. These guards are
 * the boundary, and they re-derive the caller's identity from the auth session
 * on every call rather than trusting anything in the arguments.
 */

export async function getCurrentEmployee(
  ctx: AnyCtx,
): Promise<Doc<"employees"> | null> {
  const userId = await getAuthUserId(ctx);
  if (!userId) return null;

  const employee = await ctx.db
    .query("employees")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .unique();

  // A suspended or offboarded person may still hold a valid session; they must
  // not keep read access to company data.
  if (!employee || employee.status !== "active") return null;
  return employee;
}

export async function requireEmployee(ctx: AnyCtx): Promise<Doc<"employees">> {
  const employee = await getCurrentEmployee(ctx);
  if (!employee) {
    throw new ConvexError({
      code: "UNAUTHENTICATED",
      message: "You must be signed in as an active employee.",
    });
  }
  return employee;
}

export async function requireCapability(
  ctx: AnyCtx,
  capability: Capability,
): Promise<Doc<"employees">> {
  const employee = await requireEmployee(ctx);
  if (!can(employee, capability)) {
    throw new ConvexError({
      code: "FORBIDDEN",
      message: `You do not have permission to perform this action (${capability}).`,
    });
  }
  return employee;
}

/** Passes if the caller holds any one of the capabilities. */
export async function requireAnyCapability(
  ctx: AnyCtx,
  capabilities: Capability[],
): Promise<Doc<"employees">> {
  const employee = await requireEmployee(ctx);
  if (!capabilities.some((c) => can(employee, c))) {
    throw new ConvexError({
      code: "FORBIDDEN",
      message: "You do not have permission to perform this action.",
    });
  }
  return employee;
}

export function can(employee: Doc<"employees">, capability: Capability): boolean {
  return hasCapability(
    employee.role as Role,
    capability,
    employee.extraCapabilities ?? [],
  );
}

export function scopeFor(
  employee: Doc<"employees">,
  own: Capability,
  team: Capability,
  all: Capability,
): Scope {
  return resolveScope(
    employee.role as Role,
    own,
    team,
    all,
    employee.extraCapabilities ?? [],
  );
}

export function forbidden(message = "You do not have access to this record."): never {
  throw new ConvexError({ code: "FORBIDDEN", message });
}

export function notFound(what = "Record"): never {
  throw new ConvexError({ code: "NOT_FOUND", message: `${what} not found.` });
}

export function invalid(message: string): never {
  throw new ConvexError({ code: "INVALID", message });
}

/**
 * Direct reports of `managerId`. Team scope is derived from the manager chain
 * stored on employees, never from a department id supplied by the caller.
 */
export async function getTeamEmployeeIds(
  ctx: AnyCtx,
  managerId: Id<"employees">,
): Promise<Id<"employees">[]> {
  const reports = await ctx.db
    .query("employees")
    .withIndex("by_manager", (q) => q.eq("managerId", managerId))
    .collect();
  return reports.filter((r) => r.status === "active").map((r) => r._id);
}

/** Direct reports plus the manager, for "my team" views that include self. */
export async function getTeamScopeIds(
  ctx: AnyCtx,
  employee: Doc<"employees">,
): Promise<Id<"employees">[]> {
  const team = await getTeamEmployeeIds(ctx, employee._id);
  return [employee._id, ...team];
}

/**
 * Whether `viewer` may see records belonging to `targetId`, given the reach the
 * viewer's role grants over that resource.
 */
export async function canViewEmployeeRecords(
  ctx: AnyCtx,
  viewer: Doc<"employees">,
  targetId: Id<"employees">,
  scope: Scope,
): Promise<boolean> {
  if (scope === "all") return true;
  if (scope === "none") return false;
  if (viewer._id === targetId) return true;
  if (scope === "own") return false;

  const target = await ctx.db.get(targetId);
  return target?.managerId === viewer._id;
}

export async function assertCanViewEmployeeRecords(
  ctx: AnyCtx,
  viewer: Doc<"employees">,
  targetId: Id<"employees">,
  scope: Scope,
): Promise<void> {
  if (!(await canViewEmployeeRecords(ctx, viewer, targetId, scope))) {
    forbidden("You do not have access to this employee's records.");
  }
}
