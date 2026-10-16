import "server-only"

import { redirect } from "next/navigation"
import { cache } from "react"

import type { ProfileRow } from "@/lib/database.types"
import { allowed, can, type Action, type Area } from "@/lib/roles"
import { createClient } from "@/lib/supabase/server"

export type Session = {
  userId: string
  email: string
  profile: Pick<ProfileRow, "id" | "full_name" | "email" | "role" | "active" | "must_change_password" | "phone" | "zoom_caller_id" | "avatar_path" | "cover_path" | "theme" | "sidebar_collapsed">
}

/** The signed-in user and their profile, verified with Supabase Auth. Cached per request. */
export const getSession = cache(async (): Promise<Session | null> => {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const claims = data?.claims
  if (!claims?.sub) return null
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, active, must_change_password, phone, zoom_caller_id, avatar_path, cover_path, theme, sidebar_collapsed")
    .eq("id", claims.sub)
    .maybeSingle()
  if (!profile) return null
  return { userId: claims.sub, email: (claims.email as string | undefined) ?? profile.email, profile }
})

/**
 * Page guard (the proxy does the same check first). Signed-out users go to /login,
 * deactivated users are signed out, and a role without access sees the No access page.
 */
export async function requireArea(area: Area): Promise<Session> {
  const session = await getSession()
  if (!session) redirect("/login")
  if (!session.profile.active) redirect("/auth/signout?reason=deactivated")
  if (session.profile.must_change_password) redirect("/set-password")
  if (!can(session.profile.role, area)) redirect("/no-access")
  return session
}

/**
 * Server Function guard: Server Functions are plain POST requests, so every one checks the
 * caller again. Throws instead of redirecting so the client shows an error.
 */
export async function requireAction(action: Action | Area): Promise<Session> {
  const session = await getSession()
  if (!session || !session.profile.active) throw new ActionError("Your session has ended. Sign in again.")
  const role = session.profile.role
  const ok = isArea(action) ? can(role, action) : allowed(role, action)
  if (!ok) throw new ActionError("Your role can't do that.")
  return session
}

/** A message for the person using the app; `field` is the id of the form control it's about, when there is one. */
export class ActionError extends Error {
  field?: string
  constructor(message: string, field?: string) {
    super(message)
    this.field = field
  }
}

const AREAS = new Set<string>([
  "dashboard",
  "calls",
  "pipeline",
  "leads",
  "import",
  "import_history",
  "reports",
  "users",
  "vendors",
  "activity",
  "integrations",
  "styleguide",
])
const isArea = (value: string): value is Area => AREAS.has(value)
