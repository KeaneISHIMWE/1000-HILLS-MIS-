"use client";

import { useQuery } from "convex/react";
import { useCallback, useMemo } from "react";
import { api } from "@convex/_generated/api";
import {
  hasCapability,
  hasAnyCapability,
  type Capability,
  type Role,
} from "@convex/lib/permissions";

/**
 * The signed-in employee, plus capability helpers for conditional rendering.
 *
 * `can()` here decides what to *show*. It shares its rule table with the server
 * (`convex/lib/permissions.ts`) so the two never disagree, but the server checks
 * again on every call — this hook is presentation, not protection.
 */
export function useCurrentEmployee() {
  const employee = useQuery(api.employees.current);

  const can = useCallback(
    (capability: Capability) =>
      hasCapability(
        employee?.role as Role | undefined,
        capability,
        employee?.extraCapabilities ?? [],
      ),
    [employee],
  );

  const canAny = useCallback(
    (capabilities: Capability[]) =>
      hasAnyCapability(
        employee?.role as Role | undefined,
        capabilities,
        employee?.extraCapabilities ?? [],
      ),
    [employee],
  );

  return useMemo(
    () => ({
      employee,
      /** `undefined` while the query is in flight — distinct from "signed out". */
      isLoading: employee === undefined,
      role: employee?.role as Role | undefined,
      can,
      canAny,
    }),
    [employee, can, canAny],
  );
}
