"use client";

import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";

const buttonVariants = cva(
  [
    "inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium",
    "rounded-[var(--radius-sm)] select-none",
    "transition-[background-color,border-color,color,box-shadow,transform]",
    "duration-[var(--dur-fast)] ease-[var(--ease-out-soft)]",
    "disabled:pointer-events-none disabled:opacity-45",
    "active:translate-y-px",
    "[&_svg]:shrink-0 [&_svg]:size-4",
  ],
  {
    variants: {
      variant: {
        // White text on #f69110 is ~2.4:1 and fails AA. Near-black is ~9:1 and
        // reads sharper on a dark canvas, so the primary button inverts.
        primary: [
          "bg-brand-500 text-fg-inverse",
          "hover:bg-brand-400 hover:shadow-[var(--glow-brand-soft)]",
          "active:bg-brand-600",
        ],
        secondary: [
          "bg-white/[0.06] text-fg border border-line",
          "hover:bg-white/[0.09] hover:border-line-strong",
        ],
        outline: [
          "border border-line text-fg bg-transparent",
          "hover:bg-white/[0.05] hover:border-line-strong",
        ],
        ghost: "text-fg-muted hover:bg-white/[0.06] hover:text-fg",
        danger: [
          "bg-bad/12 text-bad border border-bad/30",
          "hover:bg-bad/20 hover:border-bad/50",
        ],
        link: "text-brand-500 hover:text-brand-400 underline-offset-4 hover:underline px-0",
      },
      size: {
        sm: "h-8 px-3 text-meta",
        md: "h-9 px-3.5 text-body",
        lg: "h-11 px-5 text-body",
        icon: "size-9 p-0",
        "icon-sm": "size-8 p-0",
      },
      fullWidth: { true: "w-full" },
    },
    defaultVariants: { variant: "secondary", size: "md" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
  /** Rendered before the label; hidden while loading so width stays stable. */
  icon?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      className,
      variant,
      size,
      fullWidth,
      asChild = false,
      loading = false,
      icon,
      children,
      disabled,
      ...props
    },
    ref,
  ) {
    // `asChild` renders the caller's element (a Link, usually), which can only
    // take a single child — so the loading affordance is skipped there.
    if (asChild) {
      return (
        <Slot.Root
          className={cn(buttonVariants({ variant, size, fullWidth, className }))}
          ref={ref as React.Ref<HTMLElement>}
          {...props}
        >
          {children}
        </Slot.Root>
      );
    }

    return (
      <button
        ref={ref}
        className={cn(buttonVariants({ variant, size, fullWidth, className }))}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...props}
      >
        {loading ? <Loader2 className="animate-spin" aria-hidden /> : icon}
        {children}
      </button>
    );
  },
);

export { buttonVariants };
