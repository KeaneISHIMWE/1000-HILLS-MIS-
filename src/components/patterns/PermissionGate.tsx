"use client";

import * as React from "react";
import { Lock } from "lucide-react";
import { useCurrentEmployee } from "@/hooks/useCurrentEmployee";
import { EmptyState } from "@/components/ui/Feedback";
import type { Capability } from "@convex/lib/permissions";

/**
 * Hides UI the current role has no use for.
 *
 * This is decluttering, not security. The matching Convex function refuses the
 * call regardless of what the client renders, so removing this component would
 * expose empty screens — never data.
 */
export function PermissionGate({
  capability,
  anyOf,
  children,
  fallback = null,
}: {
  capability?: Capability;
  anyOf?: Capability[];
  children: React.ReactNode;
  fallback?: React.ReactNode;
}) {
  const { can, canAny, isLoading } = useCurrentEmployee();

  if (isLoading) return null;

  const allowed = capability ? can(capability) : anyOf ? canAny(anyOf) : true;
  return <>{allowed ? children : fallback}</>;
}

/**
 * Whole-page guard. Unlike `PermissionGate` this explains the refusal rather
 * than rendering nothing — arriving at a blank page from a bookmark or a shared
 * link is confusing in a way that "you do not have access" is not.
 */
export function RestrictedPage({
  capability,
  anyOf,
  children,
  title = "Restricted area",
  description = "You do not have permission to view this section. Contact your administrator if you believe this is a mistake.",
}: {
  capability?: Capability;
  anyOf?: Capability[];
  children: React.ReactNode;
  title?: string;
  description?: string;
}) {
  const { can, canAny, isLoading } = useCurrentEmployee();

  if (isLoading) return null;

  const allowed = capability ? can(capability) : anyOf ? canAny(anyOf) : true;

  if (!allowed) {
    return (
      <EmptyState
        icon={<Lock />}
        title={title}
        description={description}
        className="rounded-[var(--radius-lg)] border border-line-subtle bg-surface"
      />
    );
  }

  return <>{children}</>;
}

/**
 * Masks a sensitive value behind an explicit reveal.
 *
 * Used for salary figures and bank details. Someone with payroll access still
 * should not have another person's net pay sitting on screen while they share
 * it in a meeting, so the default state is hidden and revealing is a decision.
 */
export function SensitiveValue({
  value,
  masked = "••••••",
  className,
  onReveal,
}: {
  value: React.ReactNode;
  masked?: string;
  className?: string;
  /** Fires once per reveal — the caller writes the audit entry. */
  onReveal?: () => void;
}) {
  const [revealed, setRevealed] = React.useState(false);

  function reveal() {
    setRevealed(true);
    onReveal?.();
  }

  if (revealed) return <span className={className}>{value}</span>;

  return (
    <button
      type="button"
      onClick={reveal}
      className={`inline-flex items-center gap-1.5 text-fg-subtle transition-colors hover:text-fg-muted ${className ?? ""}`}
      aria-label="Reveal hidden value"
    >
      <Lock className="size-3" aria-hidden />
      <span className="font-mono tracking-widest">{masked}</span>
    </button>
  );
}
