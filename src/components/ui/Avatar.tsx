"use client";

import * as React from "react";
import { Avatar as AvatarPrimitive } from "radix-ui";
import { cn } from "@/lib/cn";
import { initials } from "@/lib/format";

const sizes = {
  xs: "size-6 text-[0.5625rem]",
  sm: "size-7 text-eyebrow",
  md: "size-9 text-meta",
  lg: "size-11 text-body",
  xl: "size-16 text-section",
} as const;

export type AvatarSize = keyof typeof sizes;

/**
 * Fallback tint is derived from the name, so the same person keeps the same
 * colour everywhere without storing one. Hues are spaced around the wheel but
 * kept desaturated — a wall of avatars should not compete with the brand.
 */
function hueFor(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) % 360;
  }
  return hash;
}

export function Avatar({
  name,
  src,
  size = "md",
  className,
  ring = false,
}: {
  name: string;
  src?: string | null;
  size?: AvatarSize;
  className?: string;
  ring?: boolean;
}) {
  const hue = React.useMemo(() => hueFor(name || "?"), [name]);

  return (
    <AvatarPrimitive.Root
      className={cn(
        "relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full",
        sizes[size],
        ring && "ring-2 ring-brand-500/40 ring-offset-2 ring-offset-base",
        className,
      )}
    >
      {src && (
        <AvatarPrimitive.Image
          src={src}
          alt={name}
          className="size-full object-cover"
        />
      )}
      <AvatarPrimitive.Fallback
        delayMs={src ? 300 : 0}
        className="flex size-full items-center justify-center font-medium"
        style={{
          backgroundColor: `hsl(${hue} 32% 22%)`,
          color: `hsl(${hue} 55% 78%)`,
        }}
      >
        {initials(name)}
      </AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  );
}

/** Overlapping avatars with a "+N" overflow chip. */
export function AvatarStack({
  people,
  max = 4,
  size = "sm",
  className,
}: {
  people: { name: string; src?: string | null }[];
  max?: number;
  size?: AvatarSize;
  className?: string;
}) {
  const shown = people.slice(0, max);
  const overflow = people.length - shown.length;

  return (
    <div className={cn("flex items-center", className)}>
      <div className="flex -space-x-2">
        {shown.map((person, i) => (
          <Avatar
            key={`${person.name}-${i}`}
            name={person.name}
            src={person.src}
            size={size}
            className="ring-2 ring-surface"
          />
        ))}
      </div>
      {overflow > 0 && (
        <span
          className={cn(
            "ml-2 text-meta text-fg-subtle tabular",
            size === "xs" && "text-eyebrow",
          )}
        >
          +{overflow}
        </span>
      )}
    </div>
  );
}
