import {
  format,
  formatDistanceToNowStrict,
  isThisYear,
  isToday,
  isTomorrow,
  isYesterday,
  differenceInCalendarDays,
} from "date-fns";
import { CURRENCY } from "@convex/lib/domain";

/** Dates are stored as epoch millis; day-keyed rows use "yyyy-MM-dd" strings. */
export type Timestamp = number;

export function toDayKey(date: Date | number): string {
  return format(typeof date === "number" ? new Date(date) : date, "yyyy-MM-dd");
}

export function fromDayKey(key: string): Date {
  // Parsed as local midnight; `new Date("2026-08-10")` would parse as UTC and
  // shift the day backwards for anyone west of Greenwich.
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function formatDate(value: Timestamp | Date | string | undefined | null) {
  if (value == null) return "—";
  const date = normalize(value);
  return format(date, isThisYear(date) ? "d MMM" : "d MMM yyyy");
}

export function formatFullDate(value: Timestamp | Date | string | undefined | null) {
  if (value == null) return "—";
  return format(normalize(value), "EEEE, d MMMM yyyy");
}

export function formatDateTime(value: Timestamp | Date | string | undefined | null) {
  if (value == null) return "—";
  const date = normalize(value);
  return format(date, isThisYear(date) ? "d MMM, HH:mm" : "d MMM yyyy, HH:mm");
}

export function formatTime(value: Timestamp | Date | string | undefined | null) {
  if (value == null) return "—";
  return format(normalize(value), "HH:mm");
}

/** "Today", "Tomorrow", "Yesterday", else a short date. Used on cards and rows. */
export function formatRelativeDay(value: Timestamp | Date | string | undefined | null) {
  if (value == null) return "—";
  const date = normalize(value);
  if (isToday(date)) return "Today";
  if (isTomorrow(date)) return "Tomorrow";
  if (isYesterday(date)) return "Yesterday";
  return formatDate(date);
}

/** "3h ago", "2d ago" — for activity feeds and timestamps. */
export function formatAgo(value: Timestamp | Date | string | undefined | null) {
  if (value == null) return "—";
  return `${formatDistanceToNowStrict(normalize(value), { addSuffix: false })} ago`;
}

/**
 * Due-date urgency, so overdue and imminent work can be styled consistently
 * everywhere it appears.
 */
export function dueState(due: Timestamp | undefined | null, completed = false) {
  if (due == null) return { label: "No due date", tone: "idle" as const, days: null };
  const days = differenceInCalendarDays(new Date(due), new Date());
  if (completed) return { label: formatRelativeDay(due), tone: "good" as const, days };
  if (days < 0)
    return {
      label: `Overdue by ${Math.abs(days)}d`,
      tone: "bad" as const,
      days,
    };
  if (days === 0) return { label: "Due today", tone: "brand" as const, days };
  if (days === 1) return { label: "Due tomorrow", tone: "brand" as const, days };
  if (days <= 3) return { label: `Due in ${days}d`, tone: "wait" as const, days };
  return { label: formatDate(due), tone: "idle" as const, days };
}

export function formatCurrency(
  amount: number | undefined | null,
  currency: string = CURRENCY,
  options: { compact?: boolean } = {},
) {
  if (amount == null) return "—";
  return new Intl.NumberFormat("en-RW", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
    notation: options.compact ? "compact" : "standard",
  }).format(amount);
}

export function formatNumber(value: number | undefined | null, compact = false) {
  if (value == null) return "—";
  return new Intl.NumberFormat("en-US", {
    notation: compact ? "compact" : "standard",
    maximumFractionDigits: compact ? 1 : 0,
  }).format(value);
}

export function formatPercent(value: number | undefined | null, decimals = 0) {
  if (value == null) return "—";
  return `${value.toFixed(decimals)}%`;
}

/** Minutes → "7h 45m", for worked hours on attendance. */
export function formatDuration(minutes: number | undefined | null) {
  if (minutes == null) return "—";
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function initials(name: string | undefined | null) {
  if (!name) return "??";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "??";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function fullName(
  employee: { firstName?: string; lastName?: string } | undefined | null,
) {
  if (!employee) return "Unknown";
  return [employee.firstName, employee.lastName].filter(Boolean).join(" ") || "Unknown";
}

/** Time-of-day greeting for the dashboard. */
export function greeting(date = new Date()) {
  const h = date.getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export function pluralize(count: number, singular: string, plural?: string) {
  return count === 1 ? singular : (plural ?? `${singular}s`);
}

function normalize(value: Timestamp | Date | string): Date {
  if (value instanceof Date) return value;
  if (typeof value === "number") return new Date(value);
  // Day keys must not go through Date's UTC string parsing.
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return fromDayKey(value);
  return new Date(value);
}
