import * as React from "react";
import { cn } from "@/lib/cn";

/**
 * The base surface for nearly every panel in the app.
 *
 * `lit-edge` draws a 1px highlight along the top rather than adding a shadow —
 * on a near-black canvas a hairline reads as depth where a drop shadow just
 * looks like smudge.
 */
export function Card({
  className,
  interactive = false,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return (
    <div
      className={cn(
        "lit-edge rounded-[var(--radius-lg)] border border-line-subtle bg-surface",
        "shadow-[var(--elev-1)]",
        interactive && [
          "transition-[border-color,background-color,transform]",
          "duration-[var(--dur)] ease-[var(--ease-out-soft)]",
          "hover:border-line hover:bg-elevated",
        ],
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-4 px-5 pt-4 pb-3",
        className,
      )}
      {...props}
    />
  );
}

export function CardTitle({
  className,
  as: Comp = "h3",
  ...props
}: React.HTMLAttributes<HTMLHeadingElement> & { as?: React.ElementType }) {
  return (
    <Comp className={cn("text-card font-medium text-fg", className)} {...props} />
  );
}

export function CardDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-meta text-fg-muted", className)} {...props} />;
}

export function CardContent({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-5 pb-5", className)} {...props} />;
}

export function CardFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 border-t border-line-subtle px-5 py-3",
        className,
      )}
      {...props}
    />
  );
}

/** Small uppercase kicker above a title. */
export function Eyebrow({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn("text-eyebrow uppercase text-fg-subtle", className)}
      {...props}
    />
  );
}
