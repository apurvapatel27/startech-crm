// Who can open what. One table drives the sidebar, the proxy (route protection) and the
// page-level checks. The database enforces the same rules again with RLS
// (supabase/migrations/20261007000200_security.sql), so this file controls what people see,
// never what they can read.

import type { AppRole } from "@/lib/database.types"

export type Role = AppRole

export const ROLES: Role[] = ["admin", "sales_manager", "career_advisor", "lead_gen"]

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin",
  sales_manager: "Sales manager",
  career_advisor: "Career advisor",
  lead_gen: "Lead gen specialist",
}

export const ROLE_DESCRIPTION: Record<Role, string> = {
  admin: "Everything, including users and deleting leads.",
  sales_manager: "All leads, assigning, imports, reports, export and vendors.",
  career_advisor: "Calls and edits only the leads assigned to them.",
  lead_gen: "Imports leads and sees vendor quality. Read-only on their imports.",
}

/** Names on the login page role picker, and in its "wrong role" message. */
export const LOGIN_ROLE_LABEL: Record<Role, string> = {
  admin: "Admin",
  sales_manager: "Sales Manager",
  career_advisor: "Career Advisor",
  lead_gen: "Lead Specialist",
}

export const LOGIN_ROLE_HINT: Record<Role, string> = {
  admin: "Users, settings and every lead.",
  sales_manager: "Assigns leads and runs the team.",
  career_advisor: "Calls and follows up your leads.",
  lead_gen: "Imports lists and tracks vendors.",
}

export const isRole = (value: unknown): value is Role => typeof value === "string" && (ROLES as string[]).includes(value)

export type Area =
  | "dashboard"
  | "calls"
  | "pipeline"
  | "leads"
  | "import"
  | "import_history"
  | "reports"
  | "users"
  | "vendors"
  | "activity"
  | "integrations"
  | "styleguide"

const ACCESS: Record<Area, Role[]> = {
  dashboard: ["admin", "sales_manager", "career_advisor", "lead_gen"],
  calls: ["admin", "sales_manager", "career_advisor"],
  pipeline: ["admin", "sales_manager", "career_advisor"],
  leads: ["admin", "sales_manager", "career_advisor", "lead_gen"],
  import: ["admin", "sales_manager", "lead_gen"],
  import_history: ["admin", "sales_manager", "lead_gen"],
  reports: ["admin", "sales_manager", "career_advisor", "lead_gen"],
  users: ["admin"],
  vendors: ["admin", "sales_manager", "lead_gen"],
  activity: ["admin"],
  integrations: ["admin"],
  styleguide: ["admin"],
}

export const can = (role: Role | null | undefined, area: Area) => !!role && ACCESS[area].includes(role)

/** Actions inside pages that are not whole pages. */
const ACTIONS = {
  editLeads: ["admin", "sales_manager", "career_advisor"],
  logCalls: ["admin", "sales_manager", "career_advisor"],
  assign: ["admin", "sales_manager"],
  export: ["admin", "sales_manager"],
  deleteLeads: ["admin"],
  seeCallHistory: ["admin", "sales_manager", "career_advisor"],
  seeTeam: ["admin", "sales_manager"],
  undoAnyImport: ["admin", "sales_manager"],
  deleteVendors: ["admin"],
} satisfies Record<string, Role[]>

export type Action = keyof typeof ACTIONS

export const allowed = (role: Role | null | undefined, action: Action) =>
  !!role && (ACTIONS[action] as Role[]).includes(role)

/** Route prefixes in match order (most specific first). Paths not listed need only a session. */
const ROUTES: [prefix: string, area: Area][] = [
  ["/import/history", "import_history"],
  ["/import", "import"],
  ["/dashboard", "dashboard"],
  ["/calls", "calls"],
  ["/pipeline", "pipeline"],
  ["/leads", "leads"],
  ["/reports", "reports"],
  ["/settings/users", "users"],
  ["/settings/vendors", "vendors"],
  ["/settings/activity", "activity"],
  ["/settings/integrations", "integrations"],
  ["/styleguide", "styleguide"],
  ["/api/export", "leads"],
]

export function areaForPath(pathname: string): Area | null {
  for (const [prefix, area] of ROUTES) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) return area
  }
  return null
}

/** Where a role lands after signing in. */
export const homeFor = (role: Role) => (role === "career_advisor" ? "/calls" : "/dashboard")

/** First settings tab the role can open, or null when Settings is hidden. */
export function settingsHomeFor(role: Role) {
  if (can(role, "users")) return "/settings/users"
  if (can(role, "vendors")) return "/settings/vendors"
  return null
}
