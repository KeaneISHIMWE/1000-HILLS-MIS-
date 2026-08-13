import type { Capability } from "@convex/lib/permissions";
import {
  LayoutDashboard,
  CheckSquare,
  FileText,
  CalendarClock,
  Wallet,
  Building2,
  Megaphone,
  Users,
  CalendarDays,
  Target,
  LifeBuoy,
  Bell,
  Mail,
  MessagesSquare,
  Settings,
  ShieldCheck,
  CircleUser,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Item is hidden unless the user holds at least one of these. */
  requires?: Capability[];
  /** Matches child routes, e.g. /tasks/[id] keeps Tasks active. */
  matchPrefix?: boolean;
};

export type NavSection = {
  id: string;
  label?: string;
  items: NavItem[];
};

/**
 * Drives the sidebar, the command palette and the mobile drawer from one place —
 * adding a module means adding one entry here.
 */
export const NAV_SECTIONS: NavSection[] = [
  {
    id: "overview",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      {
        label: "Tasks",
        href: "/tasks",
        icon: CheckSquare,
        matchPrefix: true,
      },
    ],
  },
  {
    id: "communication",
    label: "Communication",
    items: [
      {
        label: "Mail",
        href: "/mail",
        icon: Mail,
        matchPrefix: true,
      },
      {
        label: "Chat",
        href: "/chat",
        icon: MessagesSquare,
        matchPrefix: true,
      },
    ],
  },
  {
    id: "work",
    label: "Work",
    items: [
      {
        label: "Reports",
        href: "/reports",
        icon: FileText,
        matchPrefix: true,
      },
      { label: "Attendance", href: "/attendance", icon: CalendarClock },
      {
        label: "Leave & Remote Work",
        href: "/leave",
        icon: CalendarDays,
        matchPrefix: true,
      },
      { label: "Goals", href: "/goals", icon: Target, matchPrefix: true },
    ],
  },
  {
    // Both entries are held by Operations only, except Payroll which Finance
    // also holds. No other portal renders this section at all.
    id: "business",
    label: "Business",
    items: [
      {
        label: "Customers",
        href: "/customers",
        icon: Building2,
        matchPrefix: true,
        requires: ["customer.read"],
      },
      {
        label: "Payroll",
        href: "/payroll",
        icon: Wallet,
        matchPrefix: true,
        requires: ["payroll.read.all"],
      },
    ],
  },
  {
    id: "company",
    label: "Company",
    items: [
      {
        label: "Announcements",
        href: "/announcements",
        icon: Megaphone,
        matchPrefix: true,
      },
      {
        label: "Meetings",
        href: "/meetings",
        icon: Users,
        matchPrefix: true,
      },
      {
        label: "Enquiries & Support",
        href: "/support",
        icon: LifeBuoy,
        matchPrefix: true,
      },
    ],
  },
];

/** Pinned to the bottom of the sidebar, below the scroll region. */
export const NAV_FOOTER: NavItem[] = [
  { label: "Notifications", href: "/notifications", icon: Bell },
  {
    label: "Administration",
    href: "/admin",
    icon: ShieldCheck,
    matchPrefix: true,
    requires: ["role.manage", "employee.write", "audit.read"],
  },
  { label: "Settings", href: "/settings", icon: Settings, matchPrefix: true },
  { label: "Profile", href: "/profile", icon: CircleUser },
];

export function isNavItemActive(item: NavItem, pathname: string): boolean {
  if (item.matchPrefix) {
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  }
  return pathname === item.href;
}
