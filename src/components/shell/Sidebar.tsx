"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen, HelpCircle } from "lucide-react";
import { cn } from "@/lib/cn";
import { NAV_SECTIONS, NAV_FOOTER, isNavItemActive, type NavItem } from "@/lib/nav";
import { useCurrentEmployee } from "@/hooks/useCurrentEmployee";
import { Tooltip } from "@/components/ui/Menu";
import { CountBadge } from "@/components/ui/Badge";
import { Logo } from "./Logo";

export function Sidebar({
  collapsed,
  onToggleCollapsed,
  unreadNotifications = 0,
  unreadMail = 0,
  unreadChat = 0,
  className,
  onNavigate,
}: {
  collapsed: boolean;
  onToggleCollapsed?: () => void;
  unreadNotifications?: number;
  unreadMail?: number;
  unreadChat?: number;
  className?: string;
  /** Lets the mobile drawer close itself when a link is followed. */
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const { canAny, isLoading } = useCurrentEmployee();

  /** Counts live beside the route they belong to rather than in each list. */
  const badges: Record<string, number> = {
    "/notifications": unreadNotifications,
    "/mail": unreadMail,
    "/chat": unreadChat,
  };

  const visible = React.useCallback(
    (item: NavItem) => !item.requires || canAny(item.requires),
    [canAny],
  );

  return (
    <nav
      aria-label="Main navigation"
      className={cn(
        "flex h-full flex-col border-r border-line-subtle bg-surface",
        className,
      )}
    >
      {/* Brand */}
      <div
        className={cn(
          "flex h-(--spacing-topbar) shrink-0 items-center border-b border-line-subtle",
          collapsed ? "justify-center px-3" : "justify-between px-4",
        )}
      >
        <Link
          href="/dashboard"
          onClick={onNavigate}
          className="rounded-[var(--radius-sm)]"
          aria-label="1000 Hills IMS — Dashboard"
        >
          <Logo collapsed={collapsed} />
        </Link>
        {!collapsed && onToggleCollapsed && (
          <button
            type="button"
            onClick={onToggleCollapsed}
            className={cn(
              "hidden lg:flex size-7 items-center justify-center rounded-[var(--radius-sm)]",
              "text-fg-subtle transition-colors hover:bg-white/[0.06] hover:text-fg",
            )}
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose className="size-4" />
          </button>
        )}
      </div>

      {/* Sections */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden py-3">
        {isLoading ? (
          <div className="space-y-1 px-3" aria-hidden>
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="skeleton h-8" />
            ))}
          </div>
        ) : (
          NAV_SECTIONS.map((section) => {
            const items = section.items.filter(visible);
            if (items.length === 0) return null;

            return (
              <div key={section.id} className="mb-4 last:mb-0">
                {section.label && !collapsed && (
                  <div className="mb-1.5 px-4 text-eyebrow uppercase text-fg-subtle">
                    {section.label}
                  </div>
                )}
                {section.label && collapsed && (
                  <div className="mx-3 mb-2 h-px bg-line-subtle" aria-hidden />
                )}
                <ul className="space-y-0.5 px-2">
                  {items.map((item) => (
                    <li key={item.href}>
                      <SidebarLink
                        item={item}
                        active={isNavItemActive(item, pathname)}
                        collapsed={collapsed}
                        onNavigate={onNavigate}
                        badge={badges[item.href]}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            );
          })
        )}
      </div>

      {/* Footer */}
      <div className="shrink-0 border-t border-line-subtle px-2 py-2">
        <ul className="space-y-0.5">
          {NAV_FOOTER.filter(visible).map((item) => (
            <li key={item.href}>
              <SidebarLink
                item={item}
                active={isNavItemActive(item, pathname)}
                collapsed={collapsed}
                onNavigate={onNavigate}
                badge={badges[item.href]}
              />
            </li>
          ))}
          <li>
            <SidebarLink
              item={{ label: "Help", href: "/support?new=1", icon: HelpCircle }}
              active={false}
              collapsed={collapsed}
              onNavigate={onNavigate}
            />
          </li>
        </ul>

        {collapsed && onToggleCollapsed && (
          <div className="mt-1 flex justify-center">
            <Tooltip content="Expand sidebar" side="right">
              <button
                type="button"
                onClick={onToggleCollapsed}
                className={cn(
                  "flex size-9 items-center justify-center rounded-[var(--radius-sm)]",
                  "text-fg-subtle transition-colors hover:bg-white/[0.06] hover:text-fg",
                )}
                aria-label="Expand sidebar"
              >
                <PanelLeftOpen className="size-4" />
              </button>
            </Tooltip>
          </div>
        )}
      </div>
    </nav>
  );
}

function SidebarLink({
  item,
  active,
  collapsed,
  onNavigate,
  badge,
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  onNavigate?: () => void;
  badge?: number;
}) {
  const Icon = item.icon;

  const link = (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex items-center rounded-[var(--radius-sm)]",
        "text-body transition-colors duration-[var(--dur-fast)]",
        collapsed ? "h-9 w-full justify-center" : "h-9 gap-3 px-3",
        active
          ? "bg-brand-500/[0.10] text-fg"
          : "text-fg-muted hover:bg-white/[0.05] hover:text-fg",
      )}
    >
      {/* Active rail — the one piece of neon in the navigation. */}
      {active && (
        <span
          className={cn(
            "absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r-full bg-brand-500",
            "shadow-[0_0_8px_rgba(246,145,16,0.6)]",
          )}
          aria-hidden
        />
      )}
      <Icon
        className={cn(
          "size-[1.125rem] shrink-0 transition-colors",
          active ? "text-brand-500" : "text-fg-subtle group-hover:text-fg-muted",
        )}
      />
      {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
      {!collapsed && badge !== undefined && badge > 0 && <CountBadge count={badge} />}
      {collapsed && badge !== undefined && badge > 0 && (
        <span
          className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-brand-500"
          aria-hidden
        />
      )}
    </Link>
  );

  if (!collapsed) return link;

  return (
    <Tooltip
      content={
        badge !== undefined && badge > 0 ? `${item.label} (${badge})` : item.label
      }
      side="right"
    >
      {link}
    </Tooltip>
  );
}
