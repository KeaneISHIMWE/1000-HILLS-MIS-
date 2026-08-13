import { convexAuth } from "@convex-dev/auth/server";
import { Password } from "@convex-dev/auth/providers/Password";
import { ConvexError } from "convex/values";
import type { MutationCtx } from "./_generated/server";

/**
 * Convex Auth, password provider.
 *
 * There is deliberately no open sign-up. In an internal company system an
 * account is not something a visitor creates — it is provisioned by HR or an
 * administrator, who create the `employees` record first. The
 * `createOrUpdateUser` callback enforces that: a credential can only ever be
 * attached to an email that already has an employee record, and the resulting
 * `users` row is linked back to it immediately.
 *
 * That single rule is what stops the public sign-up form that ships with the
 * provider from becoming a way into company data.
 */
export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers: [
    Password({
      profile(params) {
        const name = params.name as string | undefined;
        // Convex `Value` has no `undefined`, so an absent name is omitted
        // rather than set to undefined.
        return {
          email: (params.email as string).trim().toLowerCase(),
          ...(name ? { name } : {}),
        };
      },
    }),
  ],

  callbacks: {
    async createOrUpdateUser(genericCtx, args) {
      // The callback is typed against `AnyDataModel`, which would make every
      // `ctx.db` result `any`. Narrowing here keeps the body fully typed.
      const ctx = genericCtx as unknown as MutationCtx;

      if (args.existingUserId) return args.existingUserId;

      const email = (args.profile.email as string | undefined)
        ?.trim()
        .toLowerCase();

      if (!email) {
        throw new ConvexError({
          code: "INVALID",
          message: "An email address is required.",
        });
      }

      const employee = await ctx.db
        .query("employees")
        .withIndex("by_email", (q) => q.eq("email", email))
        .unique();

      if (!employee) {
        // Deliberately vague: confirming whether an address belongs to staff
        // would let an outsider enumerate the company directory.
        throw new ConvexError({
          code: "FORBIDDEN",
          message:
            "This email is not registered. Contact your administrator to request access.",
        });
      }

      if (employee.status !== "active") {
        throw new ConvexError({
          code: "FORBIDDEN",
          message: "This account is not active. Contact your administrator.",
        });
      }

      const userId = await ctx.db.insert("users", {
        email,
        name: `${employee.firstName} ${employee.lastName}`,
      });

      await ctx.db.patch(employee._id, { userId });
      return userId;
    },
  },
});
