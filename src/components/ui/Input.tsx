"use client";

import * as React from "react";
import { Label as LabelPrimitive } from "radix-ui";
import { cn } from "@/lib/cn";

const fieldBase = [
  "w-full rounded-[var(--radius-sm)] border border-line bg-inset text-fg",
  "placeholder:text-fg-subtle",
  "transition-[border-color,box-shadow] duration-[var(--dur-fast)]",
  "hover:border-line-strong",
  "focus:border-brand-500/60 focus:outline-none focus:ring-2 focus:ring-brand-500/25",
  "disabled:cursor-not-allowed disabled:opacity-50",
  "aria-[invalid=true]:border-bad/60 aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-bad/20",
];

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  /** Rendered inside the field on the left; the input is padded to clear it. */
  icon?: React.ReactNode;
  suffix?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  function Input({ className, icon, suffix, type = "text", ...props }, ref) {
    const input = (
      <input
        ref={ref}
        type={type}
        className={cn(
          fieldBase,
          "h-9 px-3 text-body",
          icon && "pl-9",
          suffix && "pr-9",
          className,
        )}
        {...props}
      />
    );

    if (!icon && !suffix) return input;

    return (
      <div className="relative">
        {icon && (
          <span
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle [&_svg]:size-4"
            aria-hidden
          >
            {icon}
          </span>
        )}
        {input}
        {suffix && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-fg-subtle [&_svg]:size-4">
            {suffix}
          </span>
        )}
      </div>
    );
  },
);

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className, rows = 4, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      className={cn(fieldBase, "resize-y px-3 py-2 text-body leading-relaxed", className)}
      {...props}
    />
  );
});

export const Label = React.forwardRef<
  React.ComponentRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root> & {
    required?: boolean;
  }
>(function Label({ className, required, children, ...props }, ref) {
  return (
    <LabelPrimitive.Root
      ref={ref}
      className={cn(
        "flex items-center gap-1 text-label font-medium text-fg-muted",
        className,
      )}
      {...props}
    >
      {children}
      {required && (
        <span className="text-bad" aria-hidden>
          *
        </span>
      )}
    </LabelPrimitive.Root>
  );
});

/**
 * Label + control + help/error in one block.
 *
 * Wiring `htmlFor`/`aria-describedby` here rather than at each call site is
 * what keeps every form in the app accessible by default instead of by
 * remembering.
 */
export function Field({
  label,
  htmlFor,
  required,
  hint,
  error,
  className,
  children,
}: {
  label?: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const hintId = hint && htmlFor ? `${htmlFor}-hint` : undefined;
  const errorId = error && htmlFor ? `${htmlFor}-error` : undefined;

  return (
    <div className={cn("space-y-1.5", className)}>
      {label && (
        <Label htmlFor={htmlFor} required={required}>
          {label}
        </Label>
      )}
      {React.isValidElement(children) && htmlFor
        ? React.cloneElement(children as React.ReactElement<Record<string, unknown>>, {
            id: htmlFor,
            "aria-describedby":
              [hintId, errorId].filter(Boolean).join(" ") || undefined,
            "aria-invalid": error ? true : undefined,
          })
        : children}
      {hint && !error && (
        <p id={hintId} className="text-meta text-fg-subtle">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-meta text-bad" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
