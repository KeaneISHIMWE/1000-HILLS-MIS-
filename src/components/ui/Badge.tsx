import * as React from "react";
import { cn } from "@/lib/cn";
import { toneSurface, toneBg } from "@/lib/tone";
import type { Tone } from "@convex/lib/domain";

export function Badge({
  tone = "idle",
  size = "md",
  dot = false,
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  tone?: Tone;
  size?: "sm" | "md";
  /** Leading dot — helps the status read at a glance in dense tables. */
  dot?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap",
        size === "sm" ? "px-2 py-0.5 text-eyebrow" : "px-2.5 py-1 text-meta",
        toneSurface[tone],
        className,
      )}
      {...props}
    >
      {dot && (
        <span
          className={cn("size-1.5 rounded-full", toneBg[tone])}
          aria-hidden
        />
      )}
      {children}
    </span>
  );
}

/** Numeric counter used on nav items and tabs. */
export function CountBadge({
  count,
  max = 99,
  tone = "brand",
  className,
}: {
  count: number;
  max?: number;
  tone?: Tone;
  className?: string;
}) {
  if (count <= 0) return null;
  return (
    <span
      className={cn(
        "inline-flex min-w-[1.125rem] items-center justify-center rounded-full px-1.5",
        "text-eyebrow font-medium tabular",
        tone === "brand"
          ? "bg-brand-500 text-fg-inverse"
          : cn(toneBg[tone], "text-fg-inverse"),
        className,
      )}
    >
      {count > max ? `${max}+` : count}
    </span>
  );
}
