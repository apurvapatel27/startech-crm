// Creates the first Admin from ADMIN_EMAIL and ADMIN_PASSWORD. Safe to run again: once that
// Admin has signed in, reruns leave the account alone. Pass --reset to make it an active Admin
// again with ADMIN_PASSWORD as a temporary password (the way back in if you are locked out).
//
//   node --env-file=.env.local scripts/seed-admin.mjs [--reset]
//
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY. Optional ADMIN_NAME (default "Admin").
// The Admin is asked to choose a new password at first sign-in.

import { createClient } from "@supabase/supabase-js"

const need = (name) => {
  const value = process.env[name]?.trim()
  if (!value) {
    console.error(`✗ ${name} is not set.`)
    process.exit(1)
  }
  return value
}

const url = need("NEXT_PUBLIC_SUPABASE_URL")
const secret = need("SUPABASE_SECRET_KEY")
const email = need("ADMIN_EMAIL").toLowerCase()
const password = need("ADMIN_PASSWORD")
const name = process.env.ADMIN_NAME?.trim() || "Admin"

if (password.length < 10 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
  console.error("✗ ADMIN_PASSWORD needs at least 10 characters with a letter and a number.")
  process.exit(1)
}

const supabase = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } })

async function findUser() {
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw error
    const hit = data.users.find((u) => u.email?.toLowerCase() === email)
    if (hit) return hit
    if (data.users.length < 1000) return null
  }
  return null
}

const existing = await findUser()
if (existing?.last_sign_in_at && !process.argv.includes("--reset")) {
  console.log(`✓ ${email} has already signed in; left as is. Run with --reset to reset its password.`)
  process.exit(0)
}
let userId
if (existing) {
  const { error } = await supabase.auth.admin.updateUserById(existing.id, {
    password,
    ban_duration: "none",
    app_metadata: { ...existing.app_metadata, role: "admin", must_change_password: true },
  })
  if (error) throw error
  userId = existing.id
  console.log(`→ ${email} already exists; made it an active Admin and reset the password.`)
} else {
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: name },
    app_metadata: { role: "admin", must_change_password: true },
  })
  if (error) throw error
  userId = data.user.id
  console.log(`→ Created ${email}.`)
}

const { error: profileError } = await supabase
  .from("profiles")
  .update({ role: "admin", active: true, must_change_password: true })
  .eq("id", userId)
if (profileError) throw profileError

console.log("✓ Admin ready. Sign in with ADMIN_EMAIL and ADMIN_PASSWORD; you'll be asked to set a new password.")
