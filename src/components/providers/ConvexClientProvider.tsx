"use client";

import { ConvexAuthNextjsProvider } from "@convex-dev/auth/nextjs";
import { ConvexReactClient } from "convex/react";
import { useMemo, type ReactNode } from "react";

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
  const convex = useMemo(() => {
    if (!convexUrl) return null;
    return new ConvexReactClient(convexUrl, {
      // Queries stay subscribed briefly after unmount, so navigating back to a
      // page renders from cache instead of flashing skeletons.
      unsavedChangesWarning: false,
    });
  }, [convexUrl]);

  if (!convex) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-base px-6 text-center">
        <p className="text-body text-fg-muted">
          This app is not connected to its backend yet. Set{" "}
          <code className="text-fg">NEXT_PUBLIC_CONVEX_URL</code> and reload.
        </p>
      </div>
    );
  }

  return (
    <ConvexAuthNextjsProvider client={convex}>{children}</ConvexAuthNextjsProvider>
  );
}
