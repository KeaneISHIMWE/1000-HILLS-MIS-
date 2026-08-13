"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { toneBg, toneText, toneHex } from "@/lib/tone";
import type { Tone } from "@convex/lib/domain";

export function ProgressBar({
  value,
  tone = "brand",
  size = "md",
  showValue = false,
  label,
  className,
}: {
  /** 0–100. Clamped, so a bad server value cannot overflow the track. */
  value: number;
  tone?: Tone;
  size?: "sm" | "md" | "lg";
  showValue?: boolean;
  label?: string;
  className?: string;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));

  return (
    <div className={cn("space-y-1.5", className)}>
      {(label || showValue) && (
        <div className="flex items-baseline justify-between gap-2">
          {label && <span className="text-meta text-fg-muted">{label}</span>}
          {showValue && (
            <span className={cn("text-meta font-medium tabular", toneText[tone])}>
              {pct}%
            </span>
          )}
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
        className={cn(
          "w-full overflow-hidden rounded-full bg-white/[0.06]",
          size === "sm" ? "h-1" : size === "lg" ? "h-2.5" : "h-1.5",
        )}
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-[var(--dur-slow)] ease-[var(--ease-out-soft)]",
            toneBg[tone],
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

/**
 * Radial progress for goals and key results.
 *
 * Drawn as a plain SVG rather than pulled from a chart library — it is one arc,
 * and the library version would ship a renderer to draw a circle.
 */
export function ProgressRing({
  value,
  size = 72,
  strokeWidth = 6,
  tone = "brand",
  label,
  sublabel,
  className,
}: {
  value: number;
  size?: number;
  strokeWidth?: number;
  tone?: Tone;
  label?: string;
  sublabel?: string;
  className?: string;
}) {
  const pct = Math.max(0, Math.min(100, value));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;

  return (
    <div
      className={cn("relative inline-flex items-center justify-center", className)}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        className="-rotate-90"
        role="img"
        aria-label={`${label ?? "Progress"}: ${Math.round(pct)}%`}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.07)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={toneHex[tone]}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-[var(--dur-slow)] ease-[var(--ease-out-soft)]"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-body font-semibold tabular text-fg">
          {Math.round(pct)}%
        </span>
        {sublabel && (
          <span className="text-eyebrow text-fg-subtle">{sublabel}</span>
        )}
      </div>
    </div>
  );
}

/** Multi-segment bar — e.g. task status distribution in one row. */
export function StackedBar({
  segments,
  className,
  height = 8,
}: {
  segments: { value: number; tone: Tone; label: string }[];
  className?: string;
  height?: number;
}) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  if (total === 0) {
    return (
      <div
        className={cn("w-full rounded-full bg-white/[0.06]", className)}
        style={{ height }}
      />
    );
  }

  return (
    <div
      className={cn("flex w-full overflow-hidden rounded-full bg-white/[0.06]", className)}
      style={{ height }}
    >
      {segments
        .filter((s) => s.value > 0)
        .map((segment) => (
          <div
            key={segment.label}
            className={cn(toneBg[segment.tone], "transition-[width] duration-[var(--dur-slow)]")}
            style={{ width: `${(segment.value / total) * 100}%` }}
            title={`${segment.label}: ${segment.value}`}
          />
        ))}
    </div>
  );
}
