import type { Tone } from "@convex/lib/domain";

/**
 * One place that turns a semantic tone into classes.
 *
 * Every status pill, priority flag, progress bar and chart accent in the app
 * resolves its colour through here, which is what keeps "In Progress" the same
 * cyan on the Kanban board, the task table, the dashboard timeline and the
 * report list without any of them hard-coding a colour.
 */

export const toneSurface: Record<Tone, string> = {
  idle: "bg-idle/10 text-idle border-idle/25",
  active: "bg-active/10 text-active border-active/25",
  wait: "bg-wait/10 text-wait border-wait/25",
  good: "bg-good/10 text-good border-good/25",
  bad: "bg-bad/10 text-bad border-bad/25",
  brand: "bg-brand-500/12 text-brand-400 border-brand-500/30",
};

export const toneText: Record<Tone, string> = {
  idle: "text-idle",
  active: "text-active",
  wait: "text-wait",
  good: "text-good",
  bad: "text-bad",
  brand: "text-brand-400",
};

export const toneBg: Record<Tone, string> = {
  idle: "bg-idle",
  active: "bg-active",
  wait: "bg-wait",
  good: "bg-good",
  bad: "bg-bad",
  brand: "bg-brand-500",
};

export const toneBorder: Record<Tone, string> = {
  idle: "border-idle/30",
  active: "border-active/30",
  wait: "border-wait/30",
  good: "border-good/30",
  bad: "border-bad/30",
  brand: "border-brand-500/35",
};

/** Raw values, for canvas/SVG contexts that cannot take a class. */
export const toneHex: Record<Tone, string> = {
  idle: "#94a3b8",
  active: "#22d3ee",
  wait: "#a78bfa",
  good: "#34d399",
  bad: "#fb7185",
  brand: "#f69110",
};

/**
 * Categorical chart series, in fixed assignment order.
 *
 * These are NOT the status colours. Charting with emerald-vs-rose puts
 * "completed" and "overdue" at deutan ΔE 4.6 — indistinguishable to a
 * red/green-blind reader. These six were solved against the #0e1014 chart
 * surface and pass every check in the dataviz validator (worst adjacent pair
 * ΔE 11.2 deutan). Assign by index in order; never cycle past the end.
 */
export const CHART_COLORS = [
  "#c9761a",
  "#1c9daf",
  "#7552db",
  "#2e8711",
  "#ea4770",
  "#1c69e3",
] as const;

/**
 * A seventh series is a signal to aggregate, not to invent a hue — cycling
 * would repeat a colour and silently break identity, so this clamps instead.
 */
export function chartColor(index: number) {
  return CHART_COLORS[Math.min(index, CHART_COLORS.length - 1)];
}

/** Chart grid, axis and tooltip chrome — recessive by design. */
export const CHART_CHROME = {
  grid: "rgba(255,255,255,0.06)",
  axis: "rgba(255,255,255,0.10)",
  tick: "#6a7080",
  surface: "#0e1014",
} as const;
