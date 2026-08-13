"use client";

import * as React from "react";
import { Tabs as TabsPrimitive } from "radix-ui";
import { cn } from "@/lib/cn";

export const Tabs = TabsPrimitive.Root;

export function TabsList({
  className,
  variant = "underline",
  ...props
}: React.ComponentPropsWithoutRef<typeof TabsPrimitive.List> & {
  variant?: "underline" | "pill";
}) {
  return (
    <TabsPrimitive.List
      data-variant={variant}
      className={cn(
        "flex items-center",
        variant === "underline"
          ? "gap-1 border-b border-line-subtle"
          : "gap-1 rounded-[var(--radius-md)] border border-line-subtle bg-inset p-1",
        className,
      )}
      {...props}
    />
  );
}

export function TabsTrigger({
  className,
  variant = "underline",
  ...props
}: React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger> & {
  variant?: "underline" | "pill";
}) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "inline-flex items-center gap-2 whitespace-nowrap font-medium",
        "text-fg-subtle transition-colors duration-[var(--dur-fast)]",
        "disabled:pointer-events-none disabled:opacity-45",
        "[&_svg]:size-4",
        variant === "underline"
          ? [
              "-mb-px border-b-2 border-transparent px-3 py-2.5 text-body",
              "hover:text-fg-muted",
              "data-[state=active]:border-brand-500 data-[state=active]:text-fg",
            ]
          : [
              "rounded-[var(--radius-sm)] px-3 py-1.5 text-meta",
              "hover:text-fg-muted",
              "data-[state=active]:bg-white/[0.07] data-[state=active]:text-fg",
            ],
        className,
      )}
      {...props}
    />
  );
}

export function TabsContent({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      className={cn("outline-none animate-fade-in", className)}
      {...props}
    />
  );
}

/**
 * Segmented control for switching how the same data is displayed — the Tasks
 * List/Kanban/Calendar switch, or Customers table/pipeline.
 *
 * Distinct from Tabs on purpose: tabs change *what* you are looking at,
 * a segmented control changes *how*.
 */
export function SegmentedControl<T extends string>({
  value,
  onValueChange,
  options,
  size = "md",
  className,
  "aria-label": ariaLabel,
}: {
  value: T;
  onValueChange: (value: T) => void;
  options: { value: T; label: string; icon?: React.ReactNode }[];
  size?: "sm" | "md";
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        "inline-flex items-center gap-0.5 rounded-[var(--radius-md)]",
        "border border-line-subtle bg-inset p-0.5",
        className,
      )}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onValueChange(option.value)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] font-medium",
              "transition-colors duration-[var(--dur-fast)]",
              "[&_svg]:size-3.5",
              size === "sm" ? "px-2 py-1 text-eyebrow" : "px-2.5 py-1.5 text-meta",
              selected
                ? "bg-white/[0.08] text-fg shadow-[var(--elev-1)]"
                : "text-fg-subtle hover:text-fg-muted",
            )}
          >
            {option.icon}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
