import {
  ChartColumnIcon,
  HistoryIcon,
  LayoutDashboardIcon,
  PaletteIcon,
  PhoneCallIcon,
  SettingsIcon,
  SquareKanbanIcon,
  UploadIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react"

import { can, type Area, type Role } from "@/lib/roles"

export type NavItem = {
  href: string
  label: string
  icon: LucideIcon
  area: Area
  /** Shows the "calls due now" count badge. */
  countKey?: "callsDue"
  /** Other areas that also make the item visible (Settings shows for Users or Vendors). */
  alsoFor?: Area[]
}

export type NavSection = { label: string; items: NavItem[] }

const NAV: NavSection[] = [
  {
    label: "Overview",
    items: [{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboardIcon, area: "dashboard" }],
  },
  {
    label: "Calling",
    items: [
      { href: "/calls", label: "Today's calls", icon: PhoneCallIcon, area: "calls", countKey: "callsDue" },
      { href: "/pipeline", label: "Pipeline", icon: SquareKanbanIcon, area: "pipeline" },
    ],
  },
  {
    label: "Leads",
    items: [
      { href: "/leads", label: "All leads", icon: UsersIcon, area: "leads" },
      { href: "/import", label: "Import", icon: UploadIcon, area: "import" },
      { href: "/import/history", label: "Import history", icon: HistoryIcon, area: "import_history" },
    ],
  },
  {
    label: "Insights",
    items: [{ href: "/reports", label: "Reports", icon: ChartColumnIcon, area: "reports" }],
  },
  {
    label: "Admin",
    items: [
      { href: "/settings", label: "Settings", icon: SettingsIcon, area: "users", alsoFor: ["vendors"] },
      { href: "/styleguide", label: "Styleguide", icon: PaletteIcon, area: "styleguide" },
    ],
  },
]

/** The sidebar for one role: only pages the role can open, empty sections dropped. */
export function navFor(role: Role): NavSection[] {
  return NAV.map((section) => ({
    ...section,
    items: section.items
      .filter((item) => can(role, item.area) || item.alsoFor?.some((a) => can(role, a)))
      .map((item) => (role === "lead_gen" && item.href === "/leads" ? { ...item, label: "My imported leads" } : item)),
  })).filter((section) => section.items.length > 0)
}
