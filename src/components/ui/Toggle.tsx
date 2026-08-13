"use client";

import * as React from "react";
import { Switch as SwitchPrimitive, Checkbox as CheckboxPrimitive, RadioGroup as RadioGroupPrimitive } from "radix-ui";
import { Check, Minus } from "lucide-react";
import { cn } from "@/lib/cn";

export function Switch({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        "peer inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full",
        "border border-line transition-colors duration-[var(--dur-fast)]",
        "data-[state=unchecked]:bg-white/[0.06]",
        "data-[state=checked]:border-brand-500/50 data-[state=checked]:bg-brand-500",
        "disabled:cursor-not-allowed disabled:opacity-45",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        className={cn(
          "pointer-events-none block size-3.5 rounded-full bg-fg shadow-sm",
          "transition-transform duration-[var(--dur-fast)] ease-[var(--ease-out-soft)]",
          "data-[state=unchecked]:translate-x-0.5",
          "data-[state=checked]:translate-x-[1.125rem] data-[state=checked]:bg-fg-inverse",
        )}
      />
    </SwitchPrimitive.Root>
  );
}

export function Checkbox({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      className={cn(
        "peer inline-flex size-4 shrink-0 items-center justify-center rounded-[4px]",
        "border border-line-strong bg-inset",
        "transition-colors duration-[var(--dur-fast)]",
        "hover:border-brand-500/50",
        "data-[state=checked]:border-brand-500 data-[state=checked]:bg-brand-500",
        "data-[state=indeterminate]:border-brand-500 data-[state=indeterminate]:bg-brand-500",
        "disabled:cursor-not-allowed disabled:opacity-45",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator className="text-fg-inverse">
        {props.checked === "indeterminate" ? (
          <Minus className="size-3" strokeWidth={3} />
        ) : (
          <Check className="size-3" strokeWidth={3} />
        )}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export const RadioGroup = RadioGroupPrimitive.Root;

export function RadioGroupItem({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof RadioGroupPrimitive.Item>) {
  return (
    <RadioGroupPrimitive.Item
      className={cn(
        "inline-flex size-4 shrink-0 items-center justify-center rounded-full",
        "border border-line-strong bg-inset",
        "transition-colors duration-[var(--dur-fast)]",
        "hover:border-brand-500/50",
        "data-[state=checked]:border-brand-500",
        "disabled:cursor-not-allowed disabled:opacity-45",
        className,
      )}
      {...props}
    >
      <RadioGroupPrimitive.Indicator className="size-1.5 rounded-full bg-brand-500" />
    </RadioGroupPrimitive.Item>
  );
}

/**
 * Checkbox/switch with its label as one clickable block. Used throughout
 * Settings, where a bare control beside loose text is easy to miss.
 */
export function ToggleField({
  id,
  label,
  description,
  checked,
  onCheckedChange,
  disabled,
  control = "switch",
  className,
}: {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  control?: "switch" | "checkbox";
  className?: string;
}) {
  const Control = control === "switch" ? Switch : Checkbox;

  return (
    <div className={cn("flex items-start gap-3", className)}>
      <Control
        id={id}
        checked={checked}
        onCheckedChange={(v) => onCheckedChange(Boolean(v))}
        disabled={disabled}
        className={control === "switch" ? "mt-0.5" : "mt-1"}
      />
      <label htmlFor={id} className="cursor-pointer select-none">
        <span className="block text-body text-fg">{label}</span>
        {description && (
          <span className="mt-0.5 block text-meta text-fg-subtle">{description}</span>
        )}
      </label>
    </div>
  );
}
