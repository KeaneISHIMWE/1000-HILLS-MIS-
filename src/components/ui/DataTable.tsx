"use client";

import * as React from "react";
import { ChevronDown, ChevronUp, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { SkeletonTable } from "./Feedback";

export type Column<T> = {
  id: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  /** The identifying column — becomes the card title in card mode. */
  primary?: boolean;
  align?: "left" | "right" | "center";
  width?: string;
  /** Hidden at and below this breakpoint in table mode. */
  hideBelow?: "sm" | "md" | "lg" | "xl";
  /** Omitted from the card layout — useful for redundant or noisy columns. */
  hideInCards?: boolean;
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
};

const hideBelowClasses = {
  sm: "hidden sm:table-cell",
  md: "hidden md:table-cell",
  lg: "hidden lg:table-cell",
  xl: "hidden xl:table-cell",
} as const;

/**
 * The table used by Tasks, Reports, Customers, Payroll, Support and Admin.
 *
 * Below `md` it reflows each row into a stacked card rather than forcing a
 * horizontal scroll — a 7-column payroll table on a phone is unreadable, and
 * shrinking the text to fit is worse than restructuring it.
 */
export function DataTable<T>({
  data,
  columns,
  getRowId,
  onRowClick,
  loading = false,
  empty,
  responsive = "scroll",
  density = "default",
  className,
  caption,
  rowClassName,
}: {
  data: T[];
  columns: Column<T>[];
  getRowId: (row: T) => string;
  onRowClick?: (row: T) => void;
  loading?: boolean;
  empty?: React.ReactNode;
  responsive?: "scroll" | "cards";
  density?: "default" | "compact";
  className?: string;
  caption?: string;
  rowClassName?: (row: T) => string | undefined;
}) {
  const [sort, setSort] = React.useState<{ id: string; dir: "asc" | "desc" } | null>(
    null,
  );

  const sorted = React.useMemo(() => {
    if (!sort) return data;
    const column = columns.find((c) => c.id === sort.id);
    if (!column?.sortValue) return data;
    const factor = sort.dir === "asc" ? 1 : -1;
    // Copy first — sorting the prop array in place would mutate the query result.
    return [...data].sort((a, b) => {
      const av = column.sortValue!(a);
      const bv = column.sortValue!(b);
      if (av === bv) return 0;
      return (av < bv ? -1 : 1) * factor;
    });
  }, [data, sort, columns]);

  function toggleSort(id: string) {
    setSort((current) => {
      if (current?.id !== id) return { id, dir: "asc" };
      if (current.dir === "asc") return { id, dir: "desc" };
      return null;
    });
  }

  if (loading) {
    return (
      <div className={className}>
        <SkeletonTable columns={Math.min(columns.length, 5)} />
      </div>
    );
  }

  if (sorted.length === 0 && empty) {
    return <div className={className}>{empty}</div>;
  }

  const rowPadding = density === "compact" ? "py-2" : "py-3";

  return (
    <div className={className}>
      {/* Table — from md up, or always when responsive="scroll". */}
      <div
        className={cn(
          "w-full overflow-x-auto",
          responsive === "cards" && "hidden md:block",
        )}
      >
        <table className="w-full border-collapse text-body">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr className="border-b border-line-subtle">
              {columns.map((column) => (
                <th
                  key={column.id}
                  scope="col"
                  style={column.width ? { width: column.width } : undefined}
                  className={cn(
                    "px-4 pb-2.5 pt-3 text-eyebrow font-medium uppercase text-fg-subtle",
                    column.align === "right"
                      ? "text-right"
                      : column.align === "center"
                        ? "text-center"
                        : "text-left",
                    column.hideBelow && hideBelowClasses[column.hideBelow],
                  )}
                  aria-sort={
                    sort?.id === column.id
                      ? sort.dir === "asc"
                        ? "ascending"
                        : "descending"
                      : column.sortable
                        ? "none"
                        : undefined
                  }
                >
                  {column.sortable && column.sortValue ? (
                    <button
                      type="button"
                      onClick={() => toggleSort(column.id)}
                      className={cn(
                        "inline-flex items-center gap-1 uppercase transition-colors",
                        "hover:text-fg-muted",
                        column.align === "right" && "flex-row-reverse",
                      )}
                    >
                      {column.header}
                      {sort?.id === column.id ? (
                        sort.dir === "asc" ? (
                          <ChevronUp className="size-3 text-brand-500" />
                        ) : (
                          <ChevronDown className="size-3 text-brand-500" />
                        )
                      ) : (
                        <ChevronsUpDown className="size-3 opacity-50" />
                      )}
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((row) => (
              <tr
                key={getRowId(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                role={onRowClick ? "button" : undefined}
                onKeyDown={
                  onRowClick
                    ? (e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onRowClick(row);
                        }
                      }
                    : undefined
                }
                className={cn(
                  "border-b border-line-subtle transition-colors duration-[var(--dur-fast)]",
                  "last:border-0",
                  onRowClick && "cursor-pointer hover:bg-white/[0.025]",
                  rowClassName?.(row),
                )}
              >
                {columns.map((column) => (
                  <td
                    key={column.id}
                    className={cn(
                      "px-4 align-middle",
                      rowPadding,
                      column.align === "right"
                        ? "text-right"
                        : column.align === "center"
                          ? "text-center"
                          : "text-left",
                      column.hideBelow && hideBelowClasses[column.hideBelow],
                    )}
                  >
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Cards — below md, when responsive="cards". */}
      {responsive === "cards" && (
        <div className="space-y-2 md:hidden">
          {sorted.map((row) => {
            const primary = columns.find((c) => c.primary) ?? columns[0];
            const rest = columns.filter(
              (c) => c.id !== primary.id && !c.hideInCards,
            );

            return (
              <div
                key={getRowId(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                role={onRowClick ? "button" : undefined}
                onKeyDown={
                  onRowClick
                    ? (e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onRowClick(row);
                        }
                      }
                    : undefined
                }
                className={cn(
                  "rounded-[var(--radius-md)] border border-line-subtle bg-surface p-3.5",
                  onRowClick && "cursor-pointer active:bg-elevated",
                  rowClassName?.(row),
                )}
              >
                <div className="mb-2.5">{primary.cell(row)}</div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                  {rest.map((column) => (
                    <div key={column.id} className="min-w-0">
                      <dt className="text-eyebrow uppercase text-fg-subtle">
                        {column.header}
                      </dt>
                      <dd className="mt-0.5 truncate text-meta text-fg-muted">
                        {column.cell(row)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
