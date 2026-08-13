"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, TrendingUp, TrendingDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { toneText, toneBg } from "@/lib/tone";
import type { Tone } from "@convex/lib/domain";

/**
 * The dashboard metric tile.
 *
 * Deliberately restrained: one number, one label, one optional trend. The
 * temptation with a synthwave palette is to give every tile a glow and a
 * gradient, at which point eight tiles compete and none of them communicate.
 * Colour is carried by the small icon chip only; the number itself stays
 * neutral so the row scans as data rather than decoration.
 */
export function StatCard({
  label,
  value,
  sublabel,
  icon,
  tone = "brand",
  trend,
  href,
  loading = false,
  className,
}: {
  label: string;
  value: React.ReactNode;
  sublabel?: string;
  icon?: React.ReactNode;
  tone?: Tone;
  trend?: { value: number; label?: string };
  href?: string;
  loading?: boolean;
  className?: string;
}) {
  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className="text-meta text-fg-muted">{label}</span>
        {icon && (
          <span
            className={cn(
              "flex size-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)]",
              "[&_svg]:size-3.5",
              tone === "brand"
                ? "bg-brand-500/12 text-brand-400"
                : cn(
                    toneText[tone],
                    tone === "idle" && "bg-idle/10",
                    tone === "active" && "bg-active/10",
                    tone === "wait" && "bg-wait/10",
                    tone === "good" && "bg-good/10",
                    tone === "bad" && "bg-bad/10",
                  ),
            )}
            aria-hidden
          >
            {icon}
          </span>
        )}
      </div>

      <div className="mt-3 flex items-baseline gap-2">
        {loading ? (
          <span className="skeleton h-7 w-16" />
        ) : (
          <span className="text-[1.75rem] font-semibold leading-none tracking-tight tabular text-fg">
            {value}
          </span>
        )}
        {trend && !loading && (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 text-meta font-medium tabular",
              trend.value >= 0 ? "text-good" : "text-bad",
            )}
          >
            {trend.value >= 0 ? (
              <TrendingUp className="size-3" />
            ) : (
              <TrendingDown className="size-3" />
            )}
            {Math.abs(trend.value)}%
          </span>
        )}
      </div>

      {(sublabel || trend?.label) && (
        <p className="mt-1.5 text-meta text-fg-subtle">
          {sublabel ?? trend?.label}
        </p>
      )}

      {href && (
        <ArrowUpRight
          className={cn(
            "absolute right-4 bottom-4 size-3.5 text-fg-subtle opacity-0",
            "transition-opacity duration-[var(--dur)] group-hover:opacity-100",
          )}
          aria-hidden
        />
      )}
    </>
  );

  const classes = cn(
    "lit-edge group relative rounded-[var(--radius-lg)] border border-line-subtle",
    "bg-surface p-4 shadow-[var(--elev-1)]",
    href && [
      "transition-[border-color,background-color] duration-[var(--dur)]",
      "hover:border-line hover:bg-elevated",
    ],
    className,
  );

  if (href) {
    return (
      <Link href={href} className={classes}>
        {content}
      </Link>
    );
  }

  return <div className={classes}>{content}</div>;
}

/** Compact label/value pair for detail pages and side panels. */
export function StatItem({
  label,
  value,
  tone,
  className,
}: {
  label: string;
  value: React.ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-eyebrow uppercase text-fg-subtle">{label}</dt>
      <dd
        className={cn(
          "mt-1 truncate text-body tabular",
          tone ? toneText[tone] : "text-fg",
        )}
      >
        {value}
      </dd>
    </div>
  );
}

/** Horizontal mini-bar used inside cards to break a total into parts. */
export function MiniDistribution({
  items,
  className,
}: {
  items: { label: string; value: number; tone: Tone }[];
  className?: string;
}) {
  const total = items.reduce((sum, i) => sum + i.value, 0);

  return (
    <div className={cn("space-y-2", className)}>
      {items.map((item) => (
        <div key={item.label} className="flex items-center gap-2.5">
          <span className={cn("size-1.5 shrink-0 rounded-full", toneBg[item.tone])} />
          <span className="flex-1 truncate text-meta text-fg-muted">{item.label}</span>
          <span className="text-meta font-medium tabular text-fg">{item.value}</span>
          <span className="w-9 text-right text-eyebrow tabular text-fg-subtle">
            {total > 0 ? Math.round((item.value / total) * 100) : 0}%
          </span>
        </div>
      ))}
    </div>
  );
}
