import { redirect } from "next/navigation"

import { AppShell } from "@/components/shell/app-shell"
import { profileImageUrl } from "@/lib/profile-images"
import { can } from "@/lib/roles"
import { getSession } from "@/lib/session"
import { createClient } from "@/lib/supabase/server"

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const session = await getSession()
  if (!session) redirect("/login")
  if (!session.profile.active) redirect("/auth/signout?reason=deactivated")
  if (session.profile.must_change_password) redirect("/set-password")

  const { profile } = session
  let callsDue: number | undefined
  if (can(profile.role, "calls")) {
    const supabase = await createClient()
    const { data } = await supabase.rpc("dashboard_kpis", {
      p_owner_id: profile.role === "career_advisor" ? profile.id : null,
    })
    callsDue = data?.calls_due_now
  }

  return (
    <AppShell
      user={{
        id: profile.id,
        name: profile.full_name,
        email: profile.email,
        role: profile.role,
        avatarUrl: profileImageUrl(profile.avatar_path),
        coverUrl: profileImageUrl(profile.cover_path),
        theme: profile.theme,
        sidebarCollapsed: profile.sidebar_collapsed,
        zoomCallerId: profile.zoom_caller_id,
      }}
      callsDue={callsDue}
    >
      {children}
    </AppShell>
  )
}
