"use client";

import { Toaster } from "sonner";

/**
 * Toasts themed onto our surface tokens rather than sonner's defaults, so
 * confirmations read as part of the application instead of a bolted-on library.
 */
export function ToastProvider() {
  return (
    <Toaster
      position="bottom-right"
      duration={4000}
      gap={10}
      offset={20}
      toastOptions={{
        classNames: {
          toast:
            "!bg-elevated !border !border-line !text-fg !rounded-[var(--radius-md)] !shadow-[var(--elev-3)] !text-body !font-sans",
          title: "!text-fg !font-medium",
          description: "!text-fg-muted !text-meta",
          actionButton:
            "!bg-brand-500 !text-fg-inverse !rounded-[var(--radius-sm)] !font-medium",
          cancelButton: "!bg-white/6 !text-fg-muted !rounded-[var(--radius-sm)]",
          success: "[&_[data-icon]]:!text-good",
          error: "[&_[data-icon]]:!text-bad",
          warning: "[&_[data-icon]]:!text-brand-500",
          info: "[&_[data-icon]]:!text-active",
        },
      }}
    />
  );
}
