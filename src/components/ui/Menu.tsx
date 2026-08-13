"use client";

import * as React from "react";
import { DropdownMenu as Menu, Popover as PopoverPrimitive, Tooltip as TooltipPrimitive } from "radix-ui";
import { Check, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

/* ------------------------------------------------------------------ Dropdown */

export const DropdownMenu = Menu.Root;
export const DropdownMenuTrigger = Menu.Trigger;
export const DropdownMenuGroup = Menu.Group;
export const DropdownMenuSub = Menu.Sub;
export const DropdownMenuRadioGroup = Menu.RadioGroup;

const panelClasses = [
  "z-50 min-w-[11rem] overflow-hidden rounded-[var(--radius-md)]",
  "border border-line bg-elevated p-1 shadow-[var(--elev-3)]",
  "data-[state=open]:animate-scale-in",
];

const itemClasses = [
  "relative flex cursor-pointer select-none items-center gap-2 rounded-[var(--radius-sm)]",
  "px-2.5 py-1.5 text-body text-fg-muted outline-none",
  "transition-colors duration-[var(--dur-fast)]",
  "focus:bg-white/[0.07] focus:text-fg data-[highlighted]:bg-white/[0.07] data-[highlighted]:text-fg",
  "data-[disabled]:pointer-events-none data-[disabled]:opacity-45",
  "[&_svg]:size-4 [&_svg]:shrink-0",
];

export function DropdownMenuContent({
  className,
  sideOffset = 6,
  align = "end",
  ...props
}: React.ComponentPropsWithoutRef<typeof Menu.Content>) {
  return (
    <Menu.Portal>
      <Menu.Content
        sideOffset={sideOffset}
        align={align}
        className={cn(panelClasses, className)}
        {...props}
      />
    </Menu.Portal>
  );
}

export function DropdownMenuItem({
  className,
  destructive = false,
  ...props
}: React.ComponentPropsWithoutRef<typeof Menu.Item> & { destructive?: boolean }) {
  return (
    <Menu.Item
      className={cn(
        itemClasses,
        destructive && "text-bad focus:bg-bad/12 focus:text-bad data-[highlighted]:bg-bad/12 data-[highlighted]:text-bad",
        className,
      )}
      {...props}
    />
  );
}

export function DropdownMenuCheckboxItem({
  className,
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof Menu.CheckboxItem>) {
  return (
    <Menu.CheckboxItem className={cn(itemClasses, "pl-8", className)} {...props}>
      <span className="absolute left-2.5 flex size-4 items-center justify-center">
        <Menu.ItemIndicator>
          <Check className="size-3.5 text-brand-500" />
        </Menu.ItemIndicator>
      </span>
      {children}
    </Menu.CheckboxItem>
  );
}

export function DropdownMenuRadioItem({
  className,
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof Menu.RadioItem>) {
  return (
    <Menu.RadioItem className={cn(itemClasses, "pl-8", className)} {...props}>
      <span className="absolute left-2.5 flex size-4 items-center justify-center">
        <Menu.ItemIndicator>
          <span className="size-1.5 rounded-full bg-brand-500" />
        </Menu.ItemIndicator>
      </span>
      {children}
    </Menu.RadioItem>
  );
}

export function DropdownMenuLabel({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof Menu.Label>) {
  return (
    <Menu.Label
      className={cn("px-2.5 py-1.5 text-eyebrow uppercase text-fg-subtle", className)}
      {...props}
    />
  );
}

export function DropdownMenuSeparator({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof Menu.Separator>) {
  return (
    <Menu.Separator className={cn("-mx-1 my-1 h-px bg-line-subtle", className)} {...props} />
  );
}

export function DropdownMenuSubTrigger({
  className,
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof Menu.SubTrigger>) {
  return (
    <Menu.SubTrigger className={cn(itemClasses, className)} {...props}>
      {children}
      <ChevronRight className="ml-auto size-3.5" />
    </Menu.SubTrigger>
  );
}

export function DropdownMenuSubContent({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof Menu.SubContent>) {
  return (
    <Menu.Portal>
      <Menu.SubContent className={cn(panelClasses, className)} {...props} />
    </Menu.Portal>
  );
}

/* ------------------------------------------------------------------- Popover */

export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;
export const PopoverAnchor = PopoverPrimitive.Anchor;
export const PopoverClose = PopoverPrimitive.Close;

export function PopoverContent({
  className,
  sideOffset = 8,
  align = "end",
  ...props
}: React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        sideOffset={sideOffset}
        align={align}
        className={cn(
          "z-50 rounded-[var(--radius-md)] border border-line bg-elevated",
          "shadow-[var(--elev-3)] outline-none data-[state=open]:animate-scale-in",
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}

/* ------------------------------------------------------------------- Tooltip */

export const TooltipProvider = TooltipPrimitive.Provider;

/**
 * Single-call tooltip. Collapsed sidebar items and icon-only buttons rely on
 * this, so it takes the label as a prop instead of composing four elements.
 */
export function Tooltip({
  content,
  children,
  side = "right",
  align = "center",
  delay = 300,
  disabled = false,
  shortcut,
}: {
  content: React.ReactNode;
  children: React.ReactNode;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  delay?: number;
  disabled?: boolean;
  shortcut?: string;
}) {
  if (disabled) return <>{children}</>;

  return (
    <TooltipPrimitive.Root delayDuration={delay}>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          align={align}
          sideOffset={8}
          className={cn(
            "z-50 flex items-center gap-2 rounded-[var(--radius-sm)]",
            "border border-line bg-elevated px-2.5 py-1.5",
            "text-meta text-fg shadow-[var(--elev-2)]",
            "data-[state=delayed-open]:animate-fade-in",
          )}
        >
          {content}
          {shortcut && (
            <kbd className="rounded border border-line-subtle bg-white/[0.05] px-1 font-mono text-eyebrow text-fg-subtle">
              {shortcut}
            </kbd>
          )}
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}
