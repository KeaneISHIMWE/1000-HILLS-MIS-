"use client";

import { AlertTriangle } from "lucide-react";
import "./globals.css";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="antialiased">
        <div className="flex min-h-screen flex-col items-center justify-center bg-base px-6 text-center">
          <span
            className="mb-4 flex size-14 items-center justify-center rounded-full border border-line-subtle bg-white/[0.03] text-fg-subtle"
            aria-hidden
          >
            <AlertTriangle className="size-6" />
          </span>
          <h1 className="text-title text-fg">Something went wrong</h1>
          <p className="mt-2 max-w-md text-body text-fg-muted">
            The application hit an unexpected error. Try again, or return to
            sign in.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center justify-center rounded-[var(--radius-sm)] bg-brand-500 px-4 py-2 text-sm font-medium text-fg-inverse"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.href = "/login";
              }}
              className="inline-flex items-center justify-center rounded-[var(--radius-sm)] border border-line px-4 py-2 text-sm font-medium text-fg"
            >
              Sign in
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
