import { randomBytes } from "node:crypto"
import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"

import { chromium, type FullConfig } from "@playwright/test"

import { adminClient, authFile, cleanUp, LEADS, signIn, STATE_FILE, USERS, type SeedState, type TestRole } from "./helpers"

// Creates one user per role and a few leads, then signs each role in once and saves the session.
export default async function globalSetup(config: FullConfig) {
  const admin = adminClient()
  await cleanUp(admin)

  const password = `E2e-${randomBytes(9).toString("base64url")}9`
  const users = {} as Record<TestRole, string>
  for (const [key, u] of Object.entries(USERS) as [TestRole, (typeof USERS)[TestRole]][]) {
    const { data, error } = await admin.auth.admin.createUser({
      email: u.email,
      password,
      email_confirm: true,
      user_metadata: { full_name: u.name },
      app_metadata: { role: u.role, must_change_password: false },
    })
    if (error) throw new Error(`Couldn't create ${u.email}: ${error.message}`)
    users[key] = data.user.id
  }

  const leads = {} as SeedState["leads"]
  for (const [key, l] of Object.entries(LEADS) as [keyof typeof LEADS, (typeof LEADS)[keyof typeof LEADS]][]) {
    const { data, error } = await admin
      .from("leads")
      .insert({
        full_name: l.full_name,
        phone_e164: "phone_e164" in l ? l.phone_e164 : null,
        email: "email" in l ? l.email : null,
        linkedin_url: "linkedin_url" in l ? l.linkedin_url : null,
        owner_id: users[l.owner],
        imported_by: "importedBy" in l ? users[l.importedBy] : null,
        timezone: "America/New_York",
        market: "USA",
      })
      .select("id")
      .single()
    if (error) throw new Error(`Couldn't seed ${l.full_name}: ${error.message}`)
    leads[key] = data.id
  }

  const seed: SeedState = { password, users, leads }
  writeFileSync(STATE_FILE, JSON.stringify(seed, null, 2))

  const baseURL = config.projects[0]!.use.baseURL!
  mkdirSync(path.dirname(authFile("admin")), { recursive: true })
  const browser = await chromium.launch()
  for (const role of ["admin", "sales_manager", "career_advisor", "lead_gen", "profile_me"] as TestRole[]) {
    const page = await browser.newPage({ baseURL })
    await signIn(page, USERS[role].email, password)
    await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30_000 })
    await page.context().storageState({ path: authFile(role) })
    await page.close()
  }
  await browser.close()
}
