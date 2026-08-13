import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import type { NotificationType } from "./domain";
import { hasCapability, type Capability, type Role } from "./permissions";

/**
 * Notification fan-out.
 *
 * Called from inside the mutation that caused the event, so the state change and
 * its notifications commit in the same transaction — a task can never end up
 * assigned without the assignee being told, and a rolled-back mutation never
 * leaves an orphan notification behind.
 *
 * Delivery is Convex's reactivity: the recipient's `useQuery` re-runs the moment
 * the row lands. There is no queue, socket or polling loop to keep alive.
 */
export async function notify(
  ctx: MutationCtx,
  args: {
    to: Id<"employees"> | Id<"employees">[];
    type: NotificationType;
    title: string;
    body?: string;
    href?: string;
    entityType?: string;
    entityId?: string;
    actorId?: Id<"employees">;
    /** Skip notifying the actor about their own action. Defaults to true. */
    excludeActor?: boolean;
  },
): Promise<void> {
  const recipients = Array.from(
    new Set(Array.isArray(args.to) ? args.to : [args.to]),
  ).filter((id) => (args.excludeActor ?? true ? id !== args.actorId : true));

  await Promise.all(
    recipients.map((employeeId) =>
      ctx.db.insert("notifications", {
        employeeId,
        type: args.type,
        title: args.title,
        body: args.body,
        href: args.href,
        entityType: args.entityType,
        entityId: args.entityId,
        actorId: args.actorId,
        // `readAt` is deliberately left undefined rather than null so the
        // `by_employee_read` index can range-scan unread rows.
      }),
    ),
  );
}

/**
 * Everyone onboarded on the system, i.e. every active employee record.
 *
 * "Onboarded" is exactly `status === "active"`: a person who has been registered
 * but suspended or offboarded is no longer told what the company is doing.
 */
export async function getWorkforce(
  ctx: MutationCtx,
): Promise<Doc<"employees">[]> {
  const employees = await ctx.db.query("employees").collect();
  return employees.filter((employee) => employee.status === "active");
}

/**
 * Company-wide announcement of something that happened in the system.
 *
 * Every worker onboarded on the system is told about the work going on around
 * them — a task created, a report reviewed, a meeting scheduled, someone joining.
 * These land as `system_activity` so the tray can keep them apart from the
 * notifications that are addressed to the reader personally.
 *
 * @param requires restricts the fan-out to people who hold this capability.
 *   Used for the two modules that are not company-wide: an update to a customer
 *   or a payroll run is broadcast to the roles that can open those pages, and to
 *   nobody else. Announcing the content of a page somebody cannot read would
 *   leak it in the notification body — the restriction is the point of the page
 *   restriction in the first place.
 */
export async function broadcast(
  ctx: MutationCtx,
  args: {
    title: string;
    body?: string;
    href?: string;
    entityType?: string;
    entityId?: string;
    actorId?: Id<"employees">;
    requires?: Capability;
    /** Defaults to true — nobody needs telling about their own action. */
    excludeActor?: boolean;
  },
): Promise<number> {
  const workforce = await getWorkforce(ctx);

  const recipients = workforce.filter((employee) => {
    if ((args.excludeActor ?? true) && employee._id === args.actorId) return false;
    if (!args.requires) return true;
    return hasCapability(
      employee.role as Role,
      args.requires,
      employee.extraCapabilities ?? [],
    );
  });

  await notify(ctx, {
    to: recipients.map((employee) => employee._id),
    type: "system_activity",
    title: args.title,
    body: args.body,
    href: args.href,
    entityType: args.entityType,
    entityId: args.entityId,
    actorId: args.actorId,
    excludeActor: args.excludeActor,
  });

  return recipients.length;
}

/**
 * The people who should hear about an employee's submissions: their manager,
 * plus anyone whose role reviews company-wide (HR for leave, etc.).
 */
export async function getApproverIds(
  ctx: MutationCtx,
  employeeId: Id<"employees">,
  options: { includeHr?: boolean } = {},
): Promise<Id<"employees">[]> {
  const employee = await ctx.db.get(employeeId);
  if (!employee) return [];

  const ids: Id<"employees">[] = [];
  if (employee.managerId) ids.push(employee.managerId);

  if (options.includeHr) {
    const hr = await ctx.db
      .query("employees")
      .withIndex("by_role", (q) => q.eq("role", "hr"))
      .collect();
    ids.push(...hr.filter((e) => e.status === "active").map((e) => e._id));
  }

  return Array.from(new Set(ids));
}
