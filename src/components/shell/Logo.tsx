import * as React from "react";
import { cn } from "@/lib/cn";

/**
 * Purpose-built wordmark lockup.
 *
 * The corporate logo is a detailed raster mark with a baked-in white
 * background — it reads well on the marketing site but turns into a bright
 * rectangle on a near-black sidebar. This draws the identity as vector type
 * instead, so it stays crisp at 24px, inherits the brand orange from tokens,
 * and needs no image request. The raster mark is still used on the login screen
 * and as the favicon, where a white ground is fine.
 */
export function Logo({
  collapsed = false,
  className,
}: {
  collapsed?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      {!collapsed && (
        <div className="min-w-0 leading-none">
          <div className="flex items-baseline gap-1">
            <span className="text-[0.9375rem] font-semibold tracking-tight text-fg">
              1000 HILLS
            </span>
            <span className="text-[0.9375rem] font-semibold tracking-tight text-brand-500">
              IMS
            </span>
          </div>
          <span className="mt-1 block text-[0.5625rem] uppercase tracking-[0.14em] text-fg-subtle">
            Technology Ltd
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * The glyph: three ascending ridges for the thousand hills, cut by a horizon
 * line. Geometric rather than illustrative so it holds up small.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "relative flex size-8 shrink-0 items-center justify-center overflow-hidden",
        "rounded-[var(--radius-sm)] border border-brand-500/25",
        "bg-gradient-to-br from-brand-500/18 to-brand-700/5",
        className,
      )}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" className="size-5" fill="none">
        <path
          d="M2 17.5 L7.5 9 L11.5 15 L15 6.5 L22 17.5"
          stroke="currentColor"
          className="text-brand-500"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M2 20.5 H22"
          stroke="currentColor"
          className="text-brand-500/40"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}
