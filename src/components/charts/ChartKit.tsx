"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { cn } from "@/lib/cn";
import { CHART_COLORS, CHART_CHROME, chartColor } from "@/lib/tone";

/**
 * Charting built on the validated categorical palette.
 *
 * Shared rules applied here rather than per chart:
 *  - thin marks, recessive grid and axes, no chart junk
 *  - a legend whenever there are two or more series, so identity is never
 *    carried by colour alone
 *  - a tooltip on every plotted chart — an HTML chart is interactive by nature
 *  - tabular figures on all values so columns of numbers line up
 */

type SeriesKey = { key: string; label: string };

const axisProps = {
  stroke: CHART_CHROME.axis,
  tick: { fill: CHART_CHROME.tick, fontSize: 11 },
  tickLine: false,
  axisLine: false,
} as const;

function ChartTooltip({
  active,
  payload,
  label,
  formatter,
  labelFormatter,
}: {
  active?: boolean;
  payload?: { name?: string; dataKey?: string; value?: number; color?: string }[];
  label?: string | number;
  formatter?: (value: number, key: string) => string;
  labelFormatter?: (label: string | number) => string;
}) {
  if (!active || !payload?.length) return null;

  return (
    <div
      className={cn(
        "rounded-[var(--radius-sm)] border border-line bg-elevated px-3 py-2",
        "shadow-[var(--elev-3)]",
      )}
    >
      <p className="mb-1.5 text-eyebrow uppercase text-fg-subtle">
        {labelFormatter && label !== undefined ? labelFormatter(label) : label}
      </p>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div
            key={entry.dataKey ?? entry.name}
            className="flex items-center gap-2 text-meta"
          >
            <span
              className="size-2 shrink-0 rounded-[2px]"
              style={{ backgroundColor: entry.color }}
              aria-hidden
            />
            {/* Labels stay in text ink; the swatch carries identity. */}
            <span className="flex-1 text-fg-muted">{entry.name}</span>
            <span className="font-medium tabular text-fg">
              {formatter && entry.value !== undefined
                ? formatter(entry.value, String(entry.dataKey))
                : entry.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Legend({ series }: { series: SeriesKey[] }) {
  if (series.length < 2) return null;
  return (
    <ul className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
      {series.map((item, i) => (
        <li key={item.key} className="flex items-center gap-1.5">
          <span
            className="size-2 shrink-0 rounded-[2px]"
            style={{ backgroundColor: chartColor(i) }}
            aria-hidden
          />
          <span className="text-meta text-fg-muted">{item.label}</span>
        </li>
      ))}
    </ul>
  );
}

/** Accessible fallback so the data is never colour-only or chart-only. */
function DataTableFallback({
  data,
  series,
  xKey,
  caption,
}: {
  data: Record<string, string | number>[];
  series: SeriesKey[];
  xKey: string;
  caption: string;
}) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">{xKey}</th>
          {series.map((s) => (
            <th key={s.key} scope="col">
              {s.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {data.map((row, i) => (
          <tr key={i}>
            <th scope="row">{row[xKey]}</th>
            {series.map((s) => (
              <td key={s.key}>{row[s.key]}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* --------------------------------------------------------------- Area trend */

export function AreaTrend({
  data,
  series,
  xKey = "date",
  height = 240,
  formatX,
  formatValue,
  caption,
  className,
}: {
  data: Record<string, string | number>[];
  series: SeriesKey[];
  xKey?: string;
  height?: number;
  formatX?: (value: string | number) => string;
  formatValue?: (value: number, key: string) => string;
  caption: string;
  className?: string;
}) {
  const gradientId = React.useId();

  return (
    <div className={className}>
      <Legend series={series} />
      <ResponsiveContainer width="100%" height={height}>
        <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -18 }}>
          <defs>
            {series.map((item, i) => (
              <linearGradient
                key={item.key}
                id={`${gradientId}-${item.key}`}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" stopColor={chartColor(i)} stopOpacity={0.28} />
                <stop offset="100%" stopColor={chartColor(i)} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid
            stroke={CHART_CHROME.grid}
            vertical={false}
            strokeDasharray="0"
          />
          <XAxis
            dataKey={xKey}
            {...axisProps}
            tickFormatter={formatX}
            minTickGap={24}
          />
          <YAxis {...axisProps} width={44} allowDecimals={false} />
          <Tooltip
            cursor={{ stroke: CHART_CHROME.axis, strokeWidth: 1 }}
            content={
              <ChartTooltip formatter={formatValue} labelFormatter={formatX} />
            }
          />
          {series.map((item, i) => (
            <Area
              key={item.key}
              type="monotone"
              dataKey={item.key}
              name={item.label}
              stroke={chartColor(i)}
              strokeWidth={2}
              fill={`url(#${gradientId}-${item.key})`}
              activeDot={{ r: 4, strokeWidth: 2, stroke: CHART_CHROME.surface }}
              dot={false}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
      <DataTableFallback data={data} series={series} xKey={xKey} caption={caption} />
    </div>
  );
}

/* ---------------------------------------------------------------- Bar chart */

export function BarSeries({
  data,
  series,
  xKey = "label",
  height = 240,
  stacked = false,
  formatX,
  formatValue,
  caption,
  className,
  horizontal = false,
}: {
  data: Record<string, string | number>[];
  series: SeriesKey[];
  xKey?: string;
  height?: number;
  stacked?: boolean;
  formatX?: (value: string | number) => string;
  formatValue?: (value: number, key: string) => string;
  caption: string;
  className?: string;
  horizontal?: boolean;
}) {
  return (
    <div className={className}>
      <Legend series={series} />
      <ResponsiveContainer width="100%" height={height}>
        <BarChart
          data={data}
          layout={horizontal ? "vertical" : "horizontal"}
          margin={{ top: 4, right: 8, bottom: 0, left: horizontal ? 8 : -18 }}
          barGap={2}
          barCategoryGap={horizontal ? "22%" : "28%"}
        >
          <CartesianGrid
            stroke={CHART_CHROME.grid}
            vertical={horizontal}
            horizontal={!horizontal}
          />
          {horizontal ? (
            <>
              <XAxis type="number" {...axisProps} allowDecimals={false} />
              <YAxis
                type="category"
                dataKey={xKey}
                {...axisProps}
                width={128}
                tickFormatter={formatX}
              />
            </>
          ) : (
            <>
              <XAxis dataKey={xKey} {...axisProps} tickFormatter={formatX} />
              <YAxis {...axisProps} width={44} allowDecimals={false} />
            </>
          )}
          <Tooltip
            cursor={{ fill: "rgba(255,255,255,0.03)" }}
            content={
              <ChartTooltip formatter={formatValue} labelFormatter={formatX} />
            }
          />
          {series.map((item, i) => (
            <Bar
              key={item.key}
              dataKey={item.key}
              name={item.label}
              fill={chartColor(i)}
              stackId={stacked ? "stack" : undefined}
              // 4px rounded data-end, anchored flat to the baseline.
              radius={
                horizontal
                  ? stacked
                    ? 0
                    : [0, 4, 4, 0]
                  : stacked
                    ? 0
                    : [4, 4, 0, 0]
              }
              // 2px surface gap keeps stacked segments from reading as one mark.
              stroke={stacked ? CHART_CHROME.surface : undefined}
              strokeWidth={stacked ? 2 : 0}
              maxBarSize={horizontal ? 20 : 44}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
      <DataTableFallback data={data} series={series} xKey={xKey} caption={caption} />
    </div>
  );
}

/* --------------------------------------------------------------- Line chart */

export function LineSeries({
  data,
  series,
  xKey = "date",
  height = 220,
  formatX,
  formatValue,
  caption,
  className,
}: {
  data: Record<string, string | number>[];
  series: SeriesKey[];
  xKey?: string;
  height?: number;
  formatX?: (value: string | number) => string;
  formatValue?: (value: number, key: string) => string;
  caption: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <Legend series={series} />
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -18 }}>
          <CartesianGrid stroke={CHART_CHROME.grid} vertical={false} />
          <XAxis dataKey={xKey} {...axisProps} tickFormatter={formatX} minTickGap={24} />
          <YAxis {...axisProps} width={44} allowDecimals={false} />
          <Tooltip
            cursor={{ stroke: CHART_CHROME.axis, strokeWidth: 1 }}
            content={
              <ChartTooltip formatter={formatValue} labelFormatter={formatX} />
            }
          />
          {series.map((item, i) => (
            <Line
              key={item.key}
              type="monotone"
              dataKey={item.key}
              name={item.label}
              stroke={chartColor(i)}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, strokeWidth: 2, stroke: CHART_CHROME.surface }}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
      <DataTableFallback data={data} series={series} xKey={xKey} caption={caption} />
    </div>
  );
}

/* -------------------------------------------------------------- Donut chart */

export function DonutBreakdown({
  data,
  height = 200,
  centerLabel,
  centerValue,
  formatValue,
  caption,
  className,
}: {
  data: { label: string; value: number }[];
  height?: number;
  centerLabel?: string;
  centerValue?: string | number;
  formatValue?: (value: number) => string;
  caption: string;
  className?: string;
}) {
  const total = data.reduce((sum, d) => sum + d.value, 0);

  return (
    <div className={cn("flex flex-col gap-4 sm:flex-row sm:items-center", className)}>
      <div className="relative shrink-0" style={{ width: height, height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="label"
              innerRadius="64%"
              outerRadius="94%"
              paddingAngle={2}
              stroke={CHART_CHROME.surface}
              strokeWidth={2}
              startAngle={90}
              endAngle={-270}
            >
              {data.map((entry, i) => (
                <Cell key={entry.label} fill={chartColor(i)} />
              ))}
            </Pie>
            <Tooltip
              content={
                <ChartTooltip
                  formatter={(value) =>
                    formatValue ? formatValue(value) : String(value)
                  }
                />
              }
            />
          </PieChart>
        </ResponsiveContainer>
        {(centerValue !== undefined || centerLabel) && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[1.375rem] font-semibold tabular text-fg">
              {centerValue}
            </span>
            {centerLabel && (
              <span className="text-eyebrow uppercase text-fg-subtle">
                {centerLabel}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Direct-labelled legend doubles as the value readout. */}
      <ul className="min-w-0 flex-1 space-y-2">
        {data.map((entry, i) => (
          <li key={entry.label} className="flex items-center gap-2.5">
            <span
              className="size-2 shrink-0 rounded-[2px]"
              style={{ backgroundColor: chartColor(i) }}
              aria-hidden
            />
            <span className="min-w-0 flex-1 truncate text-meta text-fg-muted">
              {entry.label}
            </span>
            <span className="text-meta font-medium tabular text-fg">
              {formatValue ? formatValue(entry.value) : entry.value}
            </span>
            <span className="w-10 text-right text-eyebrow tabular text-fg-subtle">
              {total > 0 ? Math.round((entry.value / total) * 100) : 0}%
            </span>
          </li>
        ))}
      </ul>

      <table className="sr-only">
        <caption>{caption}</caption>
        <tbody>
          {data.map((entry) => (
            <tr key={entry.label}>
              <th scope="row">{entry.label}</th>
              <td>{entry.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------------------------------------------------------------- Sparkline */

export function Sparkline({
  data,
  dataKey = "value",
  colorIndex = 0,
  height = 36,
  className,
}: {
  data: Record<string, number>[];
  dataKey?: string;
  colorIndex?: number;
  height?: number;
  className?: string;
}) {
  return (
    <div className={className} aria-hidden>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
          <Line
            type="monotone"
            dataKey={dataKey}
            stroke={chartColor(colorIndex)}
            strokeWidth={2}
            dot={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export { CHART_COLORS };
