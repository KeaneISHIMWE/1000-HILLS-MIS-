"use client";

import * as React from "react";
import { AlertTriangle } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "./Button";
import { Input } from "./Input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
} from "./Dialog";

/**
 * Confirmation gate for irreversible or outward-facing actions.
 *
 * `confirmText` adds a type-to-confirm step. It is reserved for the genuinely
 * destructive or financial — approving a payroll run, changing someone's role,
 * deleting a record — because if every confirmation demanded typing, people
 * would learn to type without reading.
 */
type ConfirmDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "primary";
  confirmText?: string;
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
};

export function ConfirmDialog(props: ConfirmDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {/* Radix unmounts the content when closed, so the typed-confirmation
          state below resets on its own. Clearing it from an effect instead
          would re-render the dialog an extra time on every close. */}
      <ConfirmDialogBody {...props} />
    </Dialog>
  );
}

function ConfirmDialogBody({
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "danger",
  confirmText,
  loading = false,
  onConfirm,
}: ConfirmDialogProps) {
  const [typed, setTyped] = React.useState("");
  const canConfirm = !confirmText || typed.trim() === confirmText;

  return (
    <>
      <DialogContent size="sm">
        <DialogHeader>
          <div className="flex items-start gap-3">
            <span
              className={cn(
                "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full",
                variant === "danger"
                  ? "bg-bad/12 text-bad"
                  : "bg-brand-500/12 text-brand-400",
              )}
              aria-hidden
            >
              <AlertTriangle className="size-4" />
            </span>
            <div className="space-y-1">
              <DialogTitle>{title}</DialogTitle>
              {description && <DialogDescription>{description}</DialogDescription>}
            </div>
          </div>
        </DialogHeader>

        {confirmText && (
          <DialogBody className="space-y-2">
            <p className="text-meta text-fg-muted">
              Type{" "}
              <span className="font-mono text-fg">{confirmText}</span> to confirm.
            </p>
            <Input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={confirmText}
              autoComplete="off"
              aria-label={`Type ${confirmText} to confirm`}
            />
          </DialogBody>
        )}

        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={variant}
            onClick={() => void onConfirm()}
            disabled={!canConfirm}
            loading={loading}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </>
  );
}
