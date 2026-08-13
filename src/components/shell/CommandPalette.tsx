"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { useQuery } from "convex/react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Search, CornerDownLeft, Plus } from "lucide-react";
import { api } from "@convex/_generated/api";
import { cn } from "@/lib/cn";
import { NAV_SECTIONS, NAV_FOOTER, type NavItem } from "@/lib/nav";
import { useCurrentEmployee } from "@/hooks/useCurrentEmployee";
import { TASK_STATUS_META } from "@convex/lib/domain";
import type { Capability } from "@convex/lib/permissions";

type QuickAction = {
  label: string;
  href: string;
  icon: React.ReactNode;
  capability?: Capability;
};

/**
 * Global command palette (Ctrl/Cmd-K).
 *
 * With thirteen modules, hunting through the sidebar is the slow path. This is
 * the fast one: every navigable destination plus live search across tasks,
 * customers and tickets. Search only runs once two characters are typed, so
 * opening the palette to jump somewhere costs no queries at all.
 */
export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const { canAny, can } = useCurrentEmployee();
  const [search, setSearch] = React.useState("");

  const term = search.trim();
  const results = useQuery(
    api.search.global,
    term.length >= 2 ? { term } : "skip",
  );

  function handleOpenChange(next: boolean) {
    if (!next) setSearch("");
    onOpenChange(next);
  }

  function go(href: string) {
    handleOpenChange(false);
    router.push(href);
  }

  const navItems: NavItem[] = [
    ...NAV_SECTIONS.flatMap((section) => section.items),
    ...NAV_FOOTER,
  ].filter((item) => !item.requires || canAny(item.requires));

  const quickActions: QuickAction[] = ([
    { label: "Create task", href: "/tasks?new=1", icon: <Plus /> },
    { label: "Submit report", href: "/reports/new", icon: <Plus /> },
    { label: "Request leave", href: "/leave?new=leave", icon: <Plus /> },
    { label: "Request remote work", href: "/leave?new=remote", icon: <Plus /> },
    {
      label: "New support ticket",
      href: "/support?new=1",
      icon: <Plus />,
    },
    {
      label: "Add customer",
      href: "/customers?new=1",
      icon: <Plus />,
      capability: "customer.write",
    },
  ] as QuickAction[]).filter((action) => !action.capability || can(action.capability));

  return (
    <DialogPrimitive.Root open={open} onOpenChange={handleOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[var(--overlay)] backdrop-blur-sm data-[state=open]:animate-fade-in" />
        <DialogPrimitive.Content
          className={cn(
            "fixed left-1/2 top-[12vh] z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2",
            "lit-edge overflow-hidden rounded-[var(--radius-lg)] border border-line",
            "bg-elevated shadow-[var(--elev-3)] data-[state=open]:animate-scale-in",
          )}
        >
          <DialogPrimitive.Title className="sr-only">
            Search and commands
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Search across tasks, customers and tickets, or jump to any section.
          </DialogPrimitive.Description>

          <Command shouldFilter={term.length < 2} loop className="w-full">
            <div className="flex items-center gap-3 border-b border-line-subtle px-4">
              <Search className="size-4 shrink-0 text-fg-subtle" />
              <Command.Input
                value={search}
                onValueChange={setSearch}
                placeholder="Search tasks, customers, tickets — or jump to a section…"
                className={cn(
                  "h-12 w-full bg-transparent text-body text-fg outline-none",
                  "placeholder:text-fg-subtle",
                )}
              />
              <kbd className="hidden shrink-0 rounded border border-line-subtle bg-white/[0.04] px-1.5 py-0.5 font-mono text-eyebrow text-fg-subtle sm:block">
                Esc
              </kbd>
            </div>

            <Command.List className="max-h-[22rem] overflow-y-auto p-2">
              <Command.Empty className="py-8 text-center text-meta text-fg-subtle">
                {term.length >= 2 && results === undefined
                  ? "Searching…"
                  : "No results found."}
              </Command.Empty>

              {term.length >= 2 && results && (
                <>
                  {results.tasks.length > 0 && (
                    <Group heading="Tasks">
                      {results.tasks.map((task) => (
                        <Item
                          key={task._id}
                          onSelect={() => go(`/tasks/${task._id}`)}
                          label={task.title}
                          meta={TASK_STATUS_META[task.status].label}
                        />
                      ))}
                    </Group>
                  )}
                  {results.customers.length > 0 && (
                    <Group heading="Customers">
                      {results.customers.map((customer) => (
                        <Item
                          key={customer._id}
                          onSelect={() => go(`/customers/${customer._id}`)}
                          label={customer.name}
                          meta={customer.type === "lead" ? "Lead" : "Customer"}
                        />
                      ))}
                    </Group>
                  )}
                  {results.tickets.length > 0 && (
                    <Group heading="Support">
                      {results.tickets.map((ticket) => (
                        <Item
                          key={ticket._id}
                          onSelect={() => go(`/support/${ticket._id}`)}
                          label={ticket.subject}
                          meta={ticket.ticketNumber}
                        />
                      ))}
                    </Group>
                  )}
                </>
              )}

              {term.length < 2 && (
                <>
                  <Group heading="Quick actions">
                    {quickActions.map((action) => (
                      <Item
                        key={action.href}
                        onSelect={() => go(action.href)}
                        label={action.label}
                        icon={action.icon}
                      />
                    ))}
                  </Group>

                  <Group heading="Go to">
                    {navItems.map((item) => {
                      const Icon = item.icon;
                      return (
                        <Item
                          key={item.href}
                          onSelect={() => go(item.href)}
                          label={item.label}
                          icon={<Icon />}
                        />
                      );
                    })}
                  </Group>
                </>
              )}
            </Command.List>
          </Command>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function Group({
  heading,
  children,
}: {
  heading: string;
  children: React.ReactNode;
}) {
  return (
    <Command.Group
      heading={heading}
      className={cn(
        "mb-1 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5",
        "[&_[cmdk-group-heading]]:text-eyebrow [&_[cmdk-group-heading]]:uppercase",
        "[&_[cmdk-group-heading]]:text-fg-subtle",
      )}
    >
      {children}
    </Command.Group>
  );
}

function Item({
  onSelect,
  label,
  meta,
  icon,
}: {
  onSelect: () => void;
  label: string;
  meta?: string;
  icon?: React.ReactNode;
}) {
  return (
    <Command.Item
      value={`${label} ${meta ?? ""}`}
      onSelect={onSelect}
      className={cn(
        "group flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)]",
        "px-2.5 py-2 text-body text-fg-muted",
        "data-[selected=true]:bg-white/[0.07] data-[selected=true]:text-fg",
        "[&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-fg-subtle",
      )}
    >
      {icon}
      <span className="flex-1 truncate">{label}</span>
      {meta && <span className="text-meta text-fg-subtle">{meta}</span>}
      <CornerDownLeft className="opacity-0 group-data-[selected=true]:opacity-100" />
    </Command.Item>
  );
}

/** Ctrl/Cmd-K anywhere in the app. */
export function useCommandPalette() {
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((current) => !current);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return { open, setOpen };
}
