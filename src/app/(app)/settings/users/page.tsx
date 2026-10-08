import type { Metadata } from "next"

import { ErrorCard } from "@/components/patterns/error-card"
import { requireArea } from "@/lib/session"
import { createAdminClient, createClient } from "@/lib/supabase/server"
import { UsersTable, type UserItem } from "./users-table"

export const metadata: Metadata = { title: "Users" }

async function loadUsers() {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, active, must_change_password, created_at, avatar_path")
    .is("deleted_at", null)
    .order("active", { ascending: false })
    .order("full_name")
  if (error) return { error, users: [] as UserItem[], now: Date.now() }

  // Last sign-in lives in Supabase Auth, readable only with the secret key.
  const lastSignIn = new Map<string, string | null>()
  const admin = createAdminClient()
  for (let page = 1; page <= 10; page++) {
    const res = await admin.auth.admin.listUsers({ page, perPage: 1000 })
    if (res.error) break
    for (const u of res.data.users) lastSignIn.set(u.id, u.last_sign_in_at ?? null)
    if (res.data.users.length < 1000) break
  }
  return { error: null, users: data.map((p) => ({ ...p, last_sign_in_at: lastSignIn.get(p.id) ?? null })), now: Date.now() }
}

export default async function UsersPage() {
  const session = await requireArea("users")
  const { error, users, now } = await loadUsers()
  if (error) return <ErrorCard what="the user list" />
  return <UsersTable users={users} me={session.userId} now={now} />
}
