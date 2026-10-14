import { expect, test } from "@playwright/test"

import { adminClient, authFile, state, USERS, type TestRole } from "./helpers"

// README screenshots: `README_SHOTS=1 E2E_BASE_URL=<staging URL> npx playwright test readme`.
// Seeds fictional leads and calls (555 numbers, example.org emails), gives the test users
// fictional names, saves docs/screenshots/<screen>-<theme>.png, then removes what it added.
// Never run it against production: everyone signed in there would see the sample leads.

const NAMES: Record<TestRole, string> = {
  admin: "Jordan Ellis",
  sales_manager: "Priya Sharma",
  career_advisor: "Rahul Khanna",
  career_advisor_b: "Ayesha Siddiqui",
  lead_gen: "Daniel Wilson",
  deactivate_me: "Marcus Lee",
  reset_me: "Elena Petrova",
  delete_me: "Sam Patel",
  profile_me: "Nora Haddad",
  rename_me: "Chris Morgan",
}

type Stage =
  | "new"
  | "attempting"
  | "callback"
  | "interested"
  | "consultation_booked"
  | "consultation_done"
  | "proposal_sent"
  | "payment_pending"
  | "enrolled"
  | "nurture"
  | "lost"
type Outcome = "no_answer" | "voicemail" | "busy" | "call_back" | "interested" | "consultation_booked" | "not_interested"

/** owner: a = Rahul (the advisor whose queue is shown), b = Ayesha. due: minutes from now. */
type Sample = {
  name: string
  uni: string
  role: string
  visa: string
  stage: Stage
  owner: "a" | "b" | null
  attempts: number
  due: number | null
  age: number
  market?: "Canada"
  linkedin?: boolean
  calledToday?: boolean
  note?: string
}

const SAMPLES: Sample[] = [
  { name: "Maya Chen", uni: "Northeastern University", role: "Data Analyst", visa: "F-1 OPT", stage: "interested", owner: "a", attempts: 3, due: -35, age: 9, linkedin: true, note: "Wants the Data Analyst track. Asked for the payment plan by email." },
  { name: "Arjun Mehta", uni: "University of Texas at Dallas", role: "Software Engineer", visa: "STEM OPT", stage: "callback", owner: "a", attempts: 2, due: -10, age: 6, calledToday: true },
  { name: "Sofia Ramirez", uni: "Arizona State University", role: "Business Analyst", visa: "F-1 OPT", stage: "consultation_booked", owner: "a", attempts: 2, due: -90, age: 8, linkedin: true },
  { name: "Daniel Okafor", uni: "Rutgers University", role: "Data Engineer", visa: "H-1B", stage: "new", owner: "a", attempts: 0, due: null, age: 1 },
  { name: "Kavya Reddy", uni: "Stevens Institute of Technology", role: "Java Full Stack Developer", visa: "F-1 OPT", stage: "new", owner: "a", attempts: 0, due: null, age: 1 },
  { name: "Lucas Silva", uni: "Illinois Institute of Technology", role: "DevOps Engineer", visa: "STEM OPT", stage: "attempting", owner: "a", attempts: 1, due: -240, age: 4 },
  { name: "Neha Kapoor", uni: "San Jose State University", role: "Data Scientist", visa: "F-1 OPT", stage: "attempting", owner: "a", attempts: 2, due: -60, age: 5, calledToday: true },
  { name: "Mateo Rossi", uni: "Drexel University", role: "Cloud Engineer", visa: "STEM OPT", stage: "new", owner: "a", attempts: 0, due: null, age: 0 },
  { name: "Fatima Khan", uni: "University at Buffalo", role: "Data Analyst", visa: "F-1 OPT", stage: "new", owner: "a", attempts: 0, due: null, age: 0 },
  { name: "Diego Morales", uni: "UC Irvine", role: "Frontend Developer", visa: "Green Card", stage: "callback", owner: "a", attempts: 1, due: 180, age: 3, calledToday: true },
  { name: "Lin Wei", uni: "Carnegie Mellon University", role: "Software Engineer", visa: "STEM OPT", stage: "interested", owner: "a", attempts: 2, due: 1500, age: 7, linkedin: true },
  { name: "Hannah Kim", uni: "Boston University", role: "Product Analyst", visa: "Green Card", stage: "proposal_sent", owner: "a", attempts: 4, due: 2900, age: 10 },
  { name: "Emily Zhang", uni: "New York University", role: "Machine Learning Engineer", visa: "STEM OPT", stage: "enrolled", owner: "a", attempts: 4, due: null, age: 10 },
  { name: "Omar Haddad", uni: "George Mason University", role: "Cybersecurity Analyst", visa: "F-1 OPT", stage: "payment_pending", owner: "b", attempts: 3, due: 1440, age: 9 },
  { name: "Grace Liu", uni: "Northeastern University", role: "Product Manager", visa: "STEM OPT", stage: "consultation_booked", owner: "b", attempts: 2, due: 1300, age: 6, calledToday: true },
  { name: "Aisha Bello", uni: "University of Houston", role: "QA Engineer", visa: "F-1 OPT", stage: "consultation_done", owner: "b", attempts: 3, due: 2000, age: 8 },
  { name: "Vikram Shah", uni: "Texas A&M University", role: "Data Engineer", visa: "H-1B", stage: "attempting", owner: "b", attempts: 2, due: -120, age: 4, calledToday: true },
  { name: "Samuel Adeyemi", uni: "University of Cincinnati", role: "Java Developer", visa: "F-1 OPT", stage: "interested", owner: "b", attempts: 2, due: -20, age: 5 },
  { name: "Isabella Costa", uni: "Florida International University", role: "Business Analyst", visa: "F-1 OPT", stage: "proposal_sent", owner: "b", attempts: 3, due: 3000, age: 9 },
  { name: "Kevin Tran", uni: "University of Washington", role: "Software Engineer", visa: "US Citizen", stage: "enrolled", owner: "b", attempts: 3, due: null, age: 10 },
  { name: "Rohan Gupta", uni: "Purdue University", role: "Salesforce Developer", visa: "H-4 EAD", stage: "nurture", owner: "b", attempts: 3, due: 10000, age: 10 },
  { name: "Tyler Brooks", uni: "Georgia State University", role: "Business Analyst", visa: "US Citizen", stage: "lost", owner: "b", attempts: 2, due: null, age: 7 },
  { name: "Chloe Martin", uni: "University of Toronto", role: "UX Designer", visa: "Canada PR", stage: "new", owner: null, attempts: 0, due: null, age: 0, market: "Canada" },
  { name: "Ananya Iyer", uni: "Stony Brook University", role: "Data Analyst", visa: "STEM OPT", stage: "new", owner: null, attempts: 0, due: null, age: 0 },
]

const AREAS = ["617", "646", "312", "214", "415", "857", "469", "408"]
const slug = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, ".")
const phoneOf = (i: number) => `+1${AREAS[i % AREAS.length]}55501${String(20 + i).padStart(2, "0")}`
const emailOf = (s: Sample) => `${slug(s.name)}@example.org`

/** The last call's outcome for a lead in this stage; earlier calls didn't connect. */
const LAST_OUTCOME: Record<Stage, Outcome> = {
  new: "no_answer",
  attempting: "voicemail",
  callback: "call_back",
  interested: "interested",
  consultation_booked: "consultation_booked",
  consultation_done: "interested",
  proposal_sent: "interested",
  payment_pending: "interested",
  enrolled: "interested",
  nurture: "call_back",
  lost: "not_interested",
}
const CALL_NOTES: Partial<Record<Outcome, string>> = {
  interested: "Good fit. Went through the program and the placement timeline.",
  call_back: "Busy at work, asked us to call back.",
  consultation_booked: "Booked a consultation with the career team.",
  not_interested: "Already accepted an offer.",
}

const SCREENS: { name: string; role: TestRole | null; path: () => string; ready: string }[] = [
  { name: "login", role: null, path: () => "/login", ready: "main h1, h1" },
  { name: "dashboard", role: "sales_manager", path: () => "/dashboard", ready: "main h1" },
  { name: "calls", role: "career_advisor", path: () => "/calls", ready: "main h1" },
  { name: "pipeline", role: "sales_manager", path: () => "/pipeline", ready: "main h1" },
  { name: "lead-drawer", role: "sales_manager", path: () => `/leads/${leadIds[0]}`, ready: "[data-testid=lead-name]" },
]

const leadIds: string[] = []

test.describe("README screenshots", () => {
  test.skip(!process.env.README_SHOTS, "Set README_SHOTS=1 to take the README screenshots")
  test.skip(/\/\/startech-crm\.vercel\.app/.test(process.env.E2E_BASE_URL ?? ""), "Never seed sample leads on production")

  test.beforeAll(async () => {
    const db = adminClient()
    const { users } = state()
    for (const [role, name] of Object.entries(NAMES)) await db.from("profiles").update({ full_name: name }).eq("id", users[role as TestRole])

    // Only the sample leads should show: the shared E2E leads go now (teardown would remove them anyway).
    await db.from("leads").delete().like("full_name", "E2E %")
    await removeSamples()

    const vendor = await db.from("vendors").insert({ name: "GradPipeline", cost_per_lead_usd: 4.5 }).select("id").single()
    if (vendor.error) throw new Error(`Couldn't add the sample vendor: ${vendor.error.message}`)
    const vendorId = vendor.data.id

    const now = Date.now()
    const ago = (days: number, hours = 0) => new Date(now - days * 86_400_000 - hours * 3_600_000).toISOString()
    const owner = (o: Sample["owner"]) => (o === "a" ? users.career_advisor : o === "b" ? users.career_advisor_b : null)

    for (const [i, s] of SAMPLES.entries()) {
      const lastCall = s.attempts ? (s.calledToday ? ago(0, 1 + (i % 4)) : ago(Math.max(1, Math.floor(s.age / 3)), i % 5)) : null
      const { data: lead, error } = await db
        .from("leads")
        .insert({
          full_name: s.name,
          phone_e164: phoneOf(i),
          email: emailOf(s),
          linkedin_url: s.linkedin ? `https://www.linkedin.com/in/${slug(s.name).replace(".", "-")}-sample` : null,
          university: s.uni,
          target_role: s.role,
          visa_status: s.visa,
          market: s.market ?? "USA",
          timezone: s.market ? "America/Toronto" : "America/New_York",
          stage: s.stage,
          owner_id: owner(s.owner),
          vendor_id: vendorId,
          attempts: s.attempts,
          last_called_at: lastCall,
          next_follow_up_at: s.due === null ? null : new Date(now + s.due * 60_000).toISOString(),
          notes: s.note ?? null,
          created_at: ago(s.age, 2 + (i % 6)),
        })
        .select("id")
        .single()
      if (error) throw new Error(`Couldn't seed ${s.name}: ${error.message}`)
      leadIds.push(lead.id)

      // The insert logged the stage just now; date it to the last call so the trends spread out.
      await db
        .from("stage_history")
        .update({ changed_at: lastCall ?? ago(s.age, 2) })
        .eq("lead_id", lead.id)

      const calls = Array.from({ length: s.attempts }, (_, k) => {
        const last = k === s.attempts - 1
        const outcome: Outcome = last ? LAST_OUTCOME[s.stage] : k % 2 ? "voicemail" : "no_answer"
        const connected = !["no_answer", "voicemail", "busy"].includes(outcome)
        return {
          lead_id: lead.id,
          user_id: owner(s.owner),
          started_at: last ? lastCall : ago(s.age - k * Math.max(1, Math.floor(s.age / (s.attempts + 1))), 3 + k),
          duration_sec: connected ? 240 + ((i * 97) % 600) : outcome === "voicemail" ? 35 : 0,
          outcome,
          note: last ? (CALL_NOTES[outcome] ?? null) : null,
        }
      })
      if (calls.length) {
        const res = await db.from("calls").insert(calls)
        if (res.error) throw new Error(`Couldn't log calls for ${s.name}: ${res.error.message}`)
      }
    }
  })

  test.afterAll(removeSamples)

  for (const screen of SCREENS) {
    for (const mode of ["light", "dark"] as const) {
      test(`${screen.name} ${mode}`, async ({ browser }) => {
        const context = await browser.newContext({
          storageState: screen.role ? authFile(screen.role) : { cookies: [], origins: [] },
          viewport: { width: 1440, height: 900 },
          colorScheme: mode,
        })
        const page = await context.newPage()
        await page.goto(screen.path())
        await expect(page.locator(screen.ready).first()).toBeVisible()
        await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {})
        await page.waitForTimeout(1200)
        await page.screenshot({ path: `docs/screenshots/${screen.name}-${mode}.png` })
        await context.close()
      })
    }
  }
})

/** Deletes the sample leads (calls and stage history go with them) and their audit rows. */
async function removeSamples() {
  const db = adminClient()
  const { data } = await db
    .from("leads")
    .select("id")
    .in("email", SAMPLES.map(emailOf))
  const ids = (data ?? []).map((l) => l.id)
  if (ids.length) {
    await db.from("leads").delete().in("id", ids)
    await db.from("audit_log").delete().eq("entity", "lead").in("entity_id", ids)
    await db.from("audit_log").delete().eq("entity", "call").in("details->>lead_id", ids)
  }
  // The sample vendor is the one without a creator (people always create theirs signed in).
  const { data: vendors } = await db.from("vendors").select("id").eq("name", "GradPipeline").is("created_by", null)
  const vendorIds = (vendors ?? []).map((v) => v.id)
  if (vendorIds.length) {
    await db.from("vendors").delete().in("id", vendorIds)
    await db.from("audit_log").delete().eq("entity", "vendor").in("entity_id", vendorIds)
  }
  leadIds.length = 0
}
