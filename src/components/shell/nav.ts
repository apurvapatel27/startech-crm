import {
  ChartColumnIcon,
  PaletteIcon,
  PhoneCallIcon,
  SettingsIcon,
  SquareKanbanIcon,
  UploadIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react"

export type NavItem = {
  href: string
  label: string
  icon: LucideIcon
  /** Count badge, e.g. calls due now. */
  count?: number
}

export type NavSection = { label: string; items: NavItem[] }

export const NAV: NavSection[] = [
  {
    label: "Calling",
    items: [
      { href: "/calls", label: "Today's calls", icon: PhoneCallIcon, count: 9 },
      { href: "/pipeline", label: "Pipeline", icon: SquareKanbanIcon },
    ],
  },
  {
    label: "Leads",
    items: [
      { href: "/leads", label: "All leads", icon: UsersIcon },
      { href: "/import", label: "Import", icon: UploadIcon },
    ],
  },
  {
    label: "Insights",
    items: [{ href: "/reports", label: "Reports", icon: ChartColumnIcon }],
  },
  {
    label: "Admin",
    items: [
      { href: "/settings", label: "Settings", icon: SettingsIcon },
      { href: "/styleguide", label: "Styleguide", icon: PaletteIcon },
    ],
  },
]
