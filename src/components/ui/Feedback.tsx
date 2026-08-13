import * as React from "react";
import { Separator as SeparatorPrimitive } from "radix-ui";
import { cn } from "@/lib/cn";
import { Button } from "./Button";

export function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("skeleton", className)} {...props} />;
}

/** Rows of skeleton bars sized like a table, so loading does not shift layout. */
export function SkeletonTable({ rows = 6, columns = 4 }: { rows?: number; columns?: number }) {
  return (
    <div className="space-y-px" aria-hidden>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex items-center gap-4 px-4 py-3">
          {Array.from({ length: columns }).map((_, c) => (
            <Skeleton
              key={c}
              className="h-3.5"
              style={{ width: c === 0 ? "28%" : `${Math.max(10, 20 - c * 2)}%` }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function SkeletonCards({ count = 4 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-hidden>
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-[var(--radius-lg)] border border-line-subtle bg-surface p-5"
        >
          <Skeleton className="h-3 w-20" />
          <Skeleton className="mt-3 h-7 w-16" />
          <Skeleton className="mt-3 h-2.5 w-28" />
        </div>
      ))}
    </div>
  );
}

export function Separator({
  className,
  orientation = "horizontal",
  ...props
}: React.ComponentPropsWithoutRef<typeof SeparatorPrimitive.Root>) {
  return (
    <SeparatorPrimitive.Root
      orientation={orientation}
      className={cn(
        "shrink-0 bg-line-subtle",
        orientation === "horizontal" ? "h-px w-full" : "h-full w-px",
        className,
      )}
      {...props}
    />
  );
}

/**
 * Empty states carry weight in an app this size — a blank panel reads as
 * broken. Every list renders one with a reason and, where there is a sensible
 * next step, the action that resolves it.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  size = "md",
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: { label: string; onClick?: () => void; href?: string; icon?: React.ReactNode };
  className?: string;
  size?: "sm" | "md";
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        size === "sm" ? "px-4 py-10" : "px-6 py-16",
        className,
      )}
    >
      {icon && (
        <span
          className={cn(
            "mb-4 flex items-center justify-center rounded-full",
            "border border-line-subtle bg-white/[0.03] text-fg-subtle",
            size === "sm" ? "size-10 [&_svg]:size-4" : "size-14 [&_svg]:size-6",
          )}
          aria-hidden
        >
          {icon}
        </span>
      )}
      <h3 className={cn("text-fg", size === "sm" ? "text-body font-medium" : "text-card")}>
        {title}
      </h3>
      {description && (
        <p className="mt-1.5 max-w-sm text-meta text-fg-subtle">{description}</p>
      )}
      {action && (
        <Button
          variant="secondary"
          size="sm"
          className="mt-4"
          icon={action.icon}
          onClick={action.onClick}
          {...(action.href ? { asChild: true } : {})}
        >
          {action.href ? <a href={action.href}>{action.label}</a> : action.label}
        </Button>
      )}
    </div>
  );
}

/** Inline error for a panel whose query failed, without taking down the page. */
export function ErrorState({
  title = "Something went wrong",
  description,
  onRetry,
  className,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-[var(--radius-md)]",
        "border border-bad/25 bg-bad/[0.06] px-6 py-10 text-center",
        className,
      )}
      role="alert"
    >
      <h3 className="text-body font-medium text-fg">{title}</h3>
      {description && <p className="mt-1 text-meta text-fg-muted">{description}</p>}
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

/** Small "live" pulse used where Convex reactivity is visibly at work. */
export function LiveDot({ className, label }: { className?: string; label?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <span className="relative flex size-1.5" aria-hidden>
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-good opacity-60" />
        <span className="relative inline-flex size-1.5 rounded-full bg-good" />
      </span>
      {label && <span className="text-eyebrow uppercase text-fg-subtle">{label}</span>}
    </span>
  );
}
