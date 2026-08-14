"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useConvexAuth, useQuery } from "convex/react";
import { Tooltip as TooltipPrimitive } from "radix-ui";
import { api } from "@convex/_generated/api";
import { cn } from "@/lib/cn";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { CommandPalette, useCommandPalette } from "./CommandPalette";
import { Sheet, SheetContent } from "@/components/ui/Sheet";

const COLLAPSE_KEY = "1000hills-ims:sidebar-collapsed";

/**
 * Application frame: sidebar, top bar, command palette and mobile drawer.
 *
 * The collapsed state is persisted to localStorage and read in a layout effect
 * rather than during render — reading it during render would mismatch the
 * server-rendered HTML and cause a hydration error, and reading it in a normal
 * effect would let the expanded sidebar paint first and visibly snap shut.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);
  const { open: commandOpen, setOpen: setCommandOpen } = useCommandPalette();
  const router = useRouter();
  const { isAuthenticated, isLoading } = useConvexAuth();

  React.useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isAuthenticated, isLoading, router]);
  const unreadCount =
    useQuery(api.notifications.unreadCount, isAuthenticated ? {} : "skip") ?? 0;
  const unreadMail =
    useQuery(api.mail.unreadCount, isAuthenticated ? {} : "skip") ?? 0;
  const unreadChat =
    useQuery(api.chat.unreadCount, isAuthenticated ? {} : "skip") ?? 0;

  React.useLayoutEffect(() => {
    // localStorage is unavailable during SSR, so the stored preference can only
    // be applied after mount. A layout effect applies it before paint, so the
    // sidebar never visibly snaps from expanded to collapsed.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (window.localStorage.getItem(COLLAPSE_KEY) === "true") setCollapsed(true);
  }, []);

  function toggleCollapsed() {
    setCollapsed((current) => {
      const next = !current;
      window.localStorage.setItem(COLLAPSE_KEY, String(next));
      return next;
    });
  }

  if (isLoading || !isAuthenticated) {
    return <div className="min-h-screen bg-base" />;
  }

  return (
    <TooltipPrimitive.Provider delayDuration={300} skipDelayDuration={200}>
      <div className="min-h-screen bg-base">
        {/* Desktop sidebar */}
        <aside
          className={cn(
            "fixed inset-y-0 left-0 z-40 hidden lg:block",
            "transition-[width] duration-[var(--dur-slow)] ease-[var(--ease-out-soft)]",
            collapsed ? "w-(--spacing-sidebar-collapsed)" : "w-(--spacing-sidebar)",
          )}
        >
          <Sidebar
            collapsed={collapsed}
            onToggleCollapsed={toggleCollapsed}
            unreadNotifications={unreadCount}
            unreadMail={unreadMail}
            unreadChat={unreadChat}
          />
        </aside>

        {/* Mobile drawer */}
        <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
          <SheetContent side="left" className="p-0" showClose={false}>
            <Sidebar
              collapsed={false}
              unreadNotifications={unreadCount}
              unreadMail={unreadMail}
              unreadChat={unreadChat}
              onNavigate={() => setMobileNavOpen(false)}
              className="border-r-0"
            />
          </SheetContent>
        </Sheet>

        <div
          className={cn(
            "flex min-h-screen flex-col",
            "transition-[padding] duration-[var(--dur-slow)] ease-[var(--ease-out-soft)]",
            collapsed
              ? "lg:pl-(--spacing-sidebar-collapsed)"
              : "lg:pl-(--spacing-sidebar)",
          )}
        >
          <Topbar
            onOpenMobileNav={() => setMobileNavOpen(true)}
            onOpenCommand={() => setCommandOpen(true)}
            unreadNotifications={unreadCount}
          />

          <main className="flex-1 px-4 py-5 sm:px-6 lg:px-8">
            <div className="mx-auto w-full max-w-[100rem]">{children}</div>
          </main>
        </div>

        <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} />
      </div>
    </TooltipPrimitive.Provider>
  );
}
