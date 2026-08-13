import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { notify } from "./lib/notify";

/**
 * Password reset request from the signed-out login screen.
 *
 * This is a public mutation by necessity, so it is written to give away
 * nothing: it always returns the same value, and the caller cannot tell whether
 * the address matched an employee. Notifications go to HR and administrators,
 * who reset the password from Admin.
 */
export const requestPasswordReset = mutation({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const email = args.email.trim().toLowerCase();

    const employee = await ctx.db
      .query("employees")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique();

    if (employee && employee.status === "active") {
      const staff = await ctx.db.query("employees").collect();
      const recipients = staff
        .filter((e) => e.status === "active" && (e.role === "admin" || e.role === "hr"))
        .map((e) => e._id);

      if (recipients.length > 0) {
        await notify(ctx, {
          to: recipients,
          type: "ticket_created",
          title: "Password reset requested",
          body: `${employee.firstName} ${employee.lastName} (${employee.email}) has requested a password reset.`,
          href: `/admin?tab=employees&employee=${employee._id}`,
          entityType: "employees",
          entityId: employee._id,
          excludeActor: false,
        });
      }
    }

    // Identical response either way.
    return { ok: true };
  },
});
