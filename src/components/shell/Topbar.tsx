"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthActions } from "@convex-dev/auth/react";
import {
  Menu as MenuIcon,
  Search,
  Bell,
  LogOut,
  User,
  Settings as SettingsIcon,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { fullName } from "@/lib/format";
import { ROLE_LABELS, type Role } from "@convex/lib/permissions";
import { useCurrentEmployee } from "@/hooks/useCurrentEmployee";
import { Avatar } from "@/components/ui/Avatar";
import { CountBadge } from "@/components/ui/Badge";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/Menu";
import { NotificationPopover } from "./NotificationPopover";

export function Topbar({
  onOpenMobileNav,
  onOpenCommand,
  unreadNotifications = 0,
}: {
  onOpenMobileNav: () => void;
  onOpenCommand: () => void;
  unreadNotifications?: number;
}) {
  const router = useRouter();
  const { signOut } = useAuthActions();
  const { employee } = useCurrentEmployee();

  async function handleSignOut() {
    await signOut();
    router.push("/login");
  }

  return (
    <header
      className={cn(
        "sticky top-0 z-30 flex h-(--spacing-topbar) shrink-0 items-center gap-3",
        "border-b border-line-subtle bg-base/80 px-4 backdrop-blur-md",
      )}
    >
      <button
        type="button"
        onClick={onOpenMobileNav}
        className={cn(
          "flex size-8 items-center justify-center rounded-[var(--radius-sm)] lg:hidden",
          "text-fg-muted transition-colors hover:bg-white/[0.06] hover:text-fg",
        )}
        aria-label="Open navigation"
      >
        <MenuIcon className="size-[1.125rem]" />
      </button>

      {/* Command palette trigger. Doubles as the global search affordance so
          there is one place to look for anything, rather than a search box per
          module. */}
      <button
        type="button"
        onClick={onOpenCommand}
        className={cn(
          "group flex h-8 flex-1 items-center gap-2.5 rounded-[var(--radius-sm)]",
          "border border-line-subtle bg-inset px-3 text-left",
          "transition-colors duration-[var(--dur-fast)] hover:border-line",
          "max-w-md",
        )}
      >
        <Search className="size-3.5 shrink-0 text-fg-subtle" />
        <span className="flex-1 truncate text-meta text-fg-subtle">
          Search or jump to…
        </span>
        <kbd
          className={cn(
            "hidden shrink-0 rounded border border-line-subtle bg-white/[0.04]",
            "px-1.5 py-0.5 font-mono text-eyebrow text-fg-subtle sm:block",
          )}
        >
          Ctrl K
        </kbd>
      </button>

      <div className="ml-auto flex items-center gap-1">
        <NotificationPopover unreadCount={unreadNotifications}>
          <button
            type="button"
            className={cn(
              "relative flex size-8 items-center justify-center rounded-[var(--radius-sm)]",
              "text-fg-muted transition-colors hover:bg-white/[0.06] hover:text-fg",
            )}
            aria-label={
              unreadNotifications > 0
                ? `Notifications (${unreadNotifications} unread)`
                : "Notifications"
            }
          >
            <Bell className="size-[1.125rem]" />
            {unreadNotifications > 0 && (
              <span className="absolute -right-0.5 -top-0.5">
                <CountBadge count={unreadNotifications} />
              </span>
            )}
          </button>
        </NotificationPopover>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="ml-1 rounded-full transition-opacity hover:opacity-85"
              aria-label="Account menu"
            >
              <Avatar
                name={fullName(employee)}
                size="sm"
                src={employee?.avatarUrl}
              />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="min-w-56">
            <DropdownMenuLabel className="normal-case">
              <div className="flex items-center gap-2.5 py-1">
                <Avatar
                  name={fullName(employee)}
                  size="md"
                  src={employee?.avatarUrl}
                />
                <div className="min-w-0">
                  <div className="truncate text-body text-fg">
                    {fullName(employee)}
                  </div>
                  <div className="truncate text-meta text-fg-subtle">
                    {employee ? ROLE_LABELS[employee.role as Role] : "—"}
                  </div>
                </div>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/profile">
                <User />
                Profile
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/settings">
                <SettingsIcon />
                Settings
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/settings?tab=security">
                <ShieldCheck />
                Security
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem destructive onSelect={() => void handleSignOut()}>
              <LogOut />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

/**
 * Standard page heading. Every route renders one so the answer to "where am I,
 * and what can I do here" is always in the same place.
 */
export function PageHeader({
  title,
  description,
  breadcrumb,
  actions,
  children,
  className,
  glow = true,
}: {
  title: string;
  description?: string;
  breadcrumb?: { label: string; href?: string }[];
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  /** The single ambient glow permitted per viewport. */
  glow?: boolean;
}) {
  return (
    <div className={cn("relative", className)}>
      {glow && (
        <div
          className="ambient-glow -left-24 -top-32 size-96 rounded-full"
          aria-hidden
        />
      )}
      <div className="relative flex flex-col gap-3 pb-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          {breadcrumb && breadcrumb.length > 0 && (
            <nav aria-label="Breadcrumb" className="mb-1.5">
              <ol className="flex items-center gap-1.5 text-meta text-fg-subtle">
                {breadcrumb.map((crumb, i) => (
                  <li key={`${crumb.label}-${i}`} className="flex items-center gap-1.5">
                    {i > 0 && <span aria-hidden>/</span>}
                    {crumb.href ? (
                      <Link
                        href={crumb.href}
                        className="transition-colors hover:text-fg-muted"
                      >
                        {crumb.label}
                      </Link>
                    ) : (
                      <span className="text-fg-muted">{crumb.label}</span>
                    )}
                  </li>
                ))}
              </ol>
            </nav>
          )}
          <h1 className="truncate text-title text-fg">{title}</h1>
          {description && (
            <p className="mt-1 max-w-2xl text-body text-fg-muted">{description}</p>
          )}
        </div>
        {actions && (
          <div className="flex shrink-0 items-center gap-2">{actions}</div>
        )}
      </div>
      {children}
    </div>
  );
}
