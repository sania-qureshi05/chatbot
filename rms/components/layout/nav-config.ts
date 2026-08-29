import {
  LayoutDashboard,
  Grid3x3,
  ShoppingCart,
  ListOrdered,
  ChefHat,
  UtensilsCrossed,
  Package,
  Truck,
  Receipt,
  Users,
  BarChart3,
  ScrollText,
  Settings as SettingsIcon,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { RoleName } from "@/lib/generated/prisma/enums";

export type NavItem = {
  key: string;
  label: string;
  href: string;
  icon: LucideIcon;
  /** Omit for "every role that can be signed in at all" (Owner + Manager, in this build). */
  roles?: RoleName[];
};

export type NavGroup = {
  label: string;
  items: NavItem[];
};

/** Matches 07-ui-ux-system.md's navigation architecture, reconciled with what
 * 08-page-specifications.md actually documents as real pages: one Reports page (not
 * three separate Reports/Sales/Performance routes), Suppliers+Purchases combined into
 * one page (per this build's milestone sequence, "M14 (Suppliers folded in)"), and no
 * Customers/Reservations nav entry since Milestone 16 is explicitly skipped for this
 * build. Settings itself is Owner-only per 03-user-roles.md; Channel mapping sits
 * under the same group but stays open to Manager too, per 07's own note. */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: "",
    items: [{ key: "dashboard", label: "Dashboard", href: "/dashboard", icon: LayoutDashboard }],
  },
  {
    label: "Operations",
    items: [
      { key: "tables", label: "Tables", href: "/tables", icon: Grid3x3 },
      { key: "pos", label: "POS", href: "/pos", icon: ShoppingCart },
      { key: "orders", label: "Orders", href: "/orders", icon: ListOrdered },
      { key: "kitchen", label: "Kitchen", href: "/kitchen", icon: ChefHat },
    ],
  },
  {
    label: "Management",
    items: [
      { key: "menu", label: "Menu", href: "/menu", icon: UtensilsCrossed },
      { key: "inventory", label: "Inventory", href: "/inventory", icon: Package },
      { key: "purchases", label: "Suppliers & Purchases", href: "/purchases", icon: Truck },
      { key: "expenses", label: "Expenses", href: "/expenses", icon: Receipt },
      { key: "staff", label: "Staff", href: "/staff", icon: Users },
    ],
  },
  {
    label: "Analytics",
    items: [
      { key: "reports", label: "Reports", href: "/reports", icon: BarChart3 },
      { key: "audit", label: "Audit log", href: "/audit-log", icon: ScrollText },
    ],
  },
  {
    label: "Settings",
    items: [
      {
        key: "settings",
        label: "Settings",
        href: "/settings",
        icon: SettingsIcon,
        roles: ["OWNER"],
      },
      { key: "mapping", label: "Channel mapping", href: "/settings/channel-mapping", icon: Zap },
    ],
  },
];

/** Nav items the given role can see at all — a UX convenience only. Every route those
 * links point to still enforces its own access server-side. */
export function getVisibleNavGroups(role: RoleName): NavGroup[] {
  return NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.roles || item.roles.includes(role)),
  })).filter((group) => group.items.length > 0);
}
