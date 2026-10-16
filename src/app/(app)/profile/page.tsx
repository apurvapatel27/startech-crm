import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { PageHeader } from "@/components/shell/page-header"
import { formatPhone } from "@/lib/phone"
import { profileImageUrl } from "@/lib/profile-images"
import { allowed } from "@/lib/roles"
import { getSession } from "@/lib/session"
import { ProfileEditor } from "./profile-editor"

export const metadata: Metadata = { title: "My profile" }

export default async function ProfilePage() {
  const session = await getSession()
  if (!session) redirect("/login")
  const p = session.profile
  return (
    <>
      <PageHeader title="My profile" breadcrumbs={[{ label: "Account" }, { label: "My profile" }]} />
      <ProfileEditor
        // Remount after a save so the form shows what was stored (e.g. the formatted phone).
        key={`${p.full_name}|${p.phone}|${p.zoom_caller_id}|${p.avatar_path}|${p.cover_path}`}
        profile={{
          id: p.id,
          name: p.full_name,
          phone: p.phone ? formatPhone(p.phone) : "",
          // Only for people who call; null hides the field.
          zoomCallerId: allowed(p.role, "logCalls") ? (p.zoom_caller_id ? formatPhone(p.zoom_caller_id) : "") : null,
          email: p.email,
          role: p.role,
          avatarUrl: profileImageUrl(p.avatar_path),
          coverUrl: profileImageUrl(p.cover_path),
        }}
        companyCallerId={process.env.NEXT_PUBLIC_ZOOM_CALLER_ID || null}
      />
    </>
  )
}
