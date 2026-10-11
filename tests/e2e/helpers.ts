import { readFileSync } from "node:fs"
import path from "node:path"

import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import type { Page } from "@playwright/test"

// Test users, one per role (plus one the Admin deactivates). Every seeded lead's name starts
// with "E2E " so teardown can remove exactly what the tests created.

export type TestRole = "admin" | "sales_manager" | "career_advisor" | "career_advisor_b" | "lead_gen" | "deactivate_me" | "reset_me" | "delete_me" | "profile_me" | "rename_me"

export const USERS: Record<TestRole, { email: string; name: string; role: "admin" | "sales_manager" | "career_advisor" | "lead_gen" }> = {
  admin: { email: "e2e-admin@example.com", name: "E2E Admin", role: "admin" },
  sales_manager: { email: "e2e-manager@example.com", name: "E2E Manager", role: "sales_manager" },
  career_advisor: { email: "e2e-advisor-a@example.com", name: "E2E Advisor A", role: "career_advisor" },
  career_advisor_b: { email: "e2e-advisor-b@example.com", name: "E2E Advisor B", role: "career_advisor" },
  lead_gen: { email: "e2e-leadgen@example.com", name: "E2E Lead Gen", role: "lead_gen" },
  deactivate_me: { email: "e2e-deactivate@example.com", name: "E2E Deactivate Me", role: "career_advisor" },
  reset_me: { email: "e2e-reset@example.com", name: "E2E Reset Me", role: "career_advisor" },
  delete_me: { email: "e2e-delete@example.com", name: "E2E Delete Me", role: "career_advisor" },
  profile_me: { email: "e2e-profile@example.com", name: "E2E Profile Me", role: "career_advisor" },
  rename_me: { email: "e2e-rename@example.com", name: "E2E Rename Me", role: "lead_gen" },
}

export const LEADS = {
  alpha: { full_name: "E2E Lead Alpha", phone_e164: "+16175550111", owner: "career_advisor" as TestRole },
  bravo: {
    full_name: "E2E Lead Bravo",
    phone_e164: "+16175550122",
    linkedin_url: "https://www.linkedin.com/in/e2e-lead-bravo",
    owner: "career_advisor_b" as TestRole,
  },
  delta: { full_name: "E2E Lead Delta", phone_e164: "+16175550144", owner: "delete_me" as TestRole },
  charlie: { full_name: "E2E Lead Charlie", email: "charlie@e2e.example.com", owner: "career_advisor" as TestRole, importedBy: "lead_gen" as TestRole },
}

export type SeedState = {
  password: string
  users: Record<TestRole, string>
  leads: Record<keyof typeof LEADS, string>
}

export const STATE_FILE = path.join(__dirname, ".state.json")
export const authFile = (role: TestRole) => path.join(__dirname, ".auth", `${role}.json`)

export const state = (): SeedState => JSON.parse(readFileSync(STATE_FILE, "utf8"))

function need(name: string) {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set (put it in .env.e2e or .env.local).`)
  return value
}

export const adminClient = () =>
  createClient(need("NEXT_PUBLIC_SUPABASE_URL"), need("SUPABASE_SECRET_KEY"), { auth: { persistSession: false, autoRefreshToken: false } })

/** A browser-equivalent API client (publishable key) signed in as a test user. */
export async function apiAs(role: TestRole): Promise<SupabaseClient> {
  const client = createClient(need("NEXT_PUBLIC_SUPABASE_URL"), need("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { error } = await client.auth.signInWithPassword({ email: USERS[role].email, password: state().password })
  if (error) throw error
  return client
}

export const ROLE_LABEL = { admin: "Admin", sales_manager: "Sales Manager", career_advisor: "Career Advisor", lead_gen: "Lead Specialist" } as const
export type DbRole = keyof typeof ROLE_LABEL

/** Picks a role card on the login page. */
export const pickRole = (page: Page, role: DbRole) =>
  page.getByTestId("role-picker").getByText(ROLE_LABEL[role], { exact: true }).click()

/**
 * Signs in through the login page. The role card defaults to the test user's real role.
 * `remember` sets the "Remember me" box; left out, the box stays as the device last had it.
 */
export async function signIn(page: Page, email: string, password: string, role?: DbRole, { remember }: { remember?: boolean } = {}) {
  await page.goto("/login")
  await page.locator('[data-testid="login-form"][data-hydrated="true"]').waitFor()
  const pick = role ?? Object.values(USERS).find((u) => u.email === email)?.role
  if (!pick) throw new Error(`No role for ${email}`)
  await pickRole(page, pick)
  await page.locator("#email").fill(email)
  await page.locator("#password").fill(password)
  if (remember !== undefined) await page.getByRole("checkbox", { name: "Remember me" }).setChecked(remember)
  await page.getByRole("button", { name: /^sign in$/i }).click()
}

/** Removes everything the tests created. Safe to run when nothing exists. */
export async function cleanUp(admin: SupabaseClient) {
  // Every test account uses an e2e-…@example.com address (also after a test changes it).
  const { data: profiles } = await admin.from("profiles").select("id").like("email", "e2e-%@example.com")
  const ids = (profiles ?? []).map((p) => p.id)
  for (const id of ids) {
    const { data: files } = await admin.storage.from("profile-images").list(id)
    if (files?.length) await admin.storage.from("profile-images").remove(files.map((f) => `${id}/${f.name}`))
  }
  await admin.from("sheet_syncs").delete().like("list_name", "E2E %")
  // Calls Zoom's webhook logged on test leads have no user to clean up by.
  const { data: leads } = await admin.from("leads").select("id").like("full_name", "E2E %")
  const leadIds = (leads ?? []).map((l) => l.id)
  if (leadIds.length) await admin.from("audit_log").delete().eq("entity", "call").in("details->>lead_id", leadIds)
  await admin.from("leads").delete().like("full_name", "E2E %")
  if (ids.length) await admin.from("import_batches").delete().in("imported_by", ids)
  await admin.from("vendors").delete().like("name", "E2E %")
  for (const id of ids) await admin.auth.admin.deleteUser(id)
  // Audit entries by or about test users, leads and vendors (the deletes above add some too).
  // Before the profiles go: their audit rows would lose user_id.
  if (ids.length) {
    await admin.from("audit_log").delete().in("user_id", ids)
    await admin.from("audit_log").delete().in("entity_id", ids)
  }
  // Deleting an auth user leaves its profile as a "(removed)" tombstone; test users go entirely.
  if (ids.length) await admin.from("profiles").delete().in("id", ids)
  await admin.from("audit_log").delete().like("details->>name", "E2E %")
  await admin.from("audit_log").delete().like("details->>email", "e2e-%@example.com")
}
