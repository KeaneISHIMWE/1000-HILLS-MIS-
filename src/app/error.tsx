"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/Button";

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
      <span
        className="mb-4 flex size-14 items-center justify-center rounded-full border border-line-subtle bg-white/[0.03] text-fg-subtle"
        aria-hidden
      >
        <AlertTriangle className="size-6" />
      </span>
      <h1 className="text-title text-fg">This workspace couldn’t load</h1>
      <p className="mt-2 max-w-md text-body text-fg-muted">
        Reload to try again, or return to the dashboard. Your session is still
        signed in.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Button variant="primary" onClick={reset}>
          Reload
        </Button>
        <Button variant="outline" onClick={() => (window.location.href = "/dashboard")}>
          Back
        </Button>
      </div>
    </div>
  );
}
