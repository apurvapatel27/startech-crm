import { expect, test } from "@playwright/test"

import { autoMap } from "../../src/lib/import-fields"
import { cleanRow, looksLikeName, missingReason, nameColumnProblems, nameStats } from "../../src/lib/import-row"
import { contactPatch, CRM_COLUMNS, crmColumns, findHeader, planRows, resolveMapping, statusCells, toSavedMapping, writeBack, type LinkedLead } from "../../src/lib/sheets/plan"
import { parseForm, syncInput, tabInput } from "../../src/lib/sheets/sync-input"
import { clearTab, readTab, sheetIds, tabTitle, writeCells } from "./google"
import { adminClient, apiAs, authFile, state } from "./helpers"

// Google Sheet sync. The planner (what each row means, what goes back to the sheet) is tested
// directly; the page, the protected cron route and the role checks against the app; and, when
// E2E_SHEET_URL points to a sheet shared with the service account, a real round trip.

const LEAD_ID = "11111111-2222-4333-8444-555555555555"
const GONE_ID = "99999999-2222-4333-8444-555555555555"

test.describe("Sheet sync planner", () => {
  const headers = ["Name", "Phone", "Email", "LinkedIn", "University", "Notes"]
  const mapping = autoMap(headers)

  test("finds the header under title rows and maps saved columns by name", () => {
    const grid = [["Spring leads"], [], headers, ["A", "6175550161"]]
    expect(findHeader(grid)).toEqual({ headerIndex: 2, headers })
    const saved = toSavedMapping(headers, mapping)
    expect(saved).toMatchObject({ full_name: "Name", phone: "Phone", email: "Email", linkedin: "LinkedIn", university: "University", notes: "Notes" })

    // Columns can move; a renamed column is reported missing.
    const moved = ["Email", "phone", "Name", "Uni"]
    const { mapping: m, missing } = resolveMapping(moved, saved)
    expect([m.email, m.phone, m.full_name, m.university]).toEqual([0, 1, 2, null])
    expect(missing.sort()).toEqual(["LinkedIn", "Notes", "University"])
  })

  test("adds the CRM columns after the last header, and finds them when they're there", () => {
    expect(crmColumns(headers)).toEqual({
      index: { "CRM ID": 6, "CRM Stage": 7, "CRM Last outcome": 8, "CRM Owner": 9, "CRM Next follow-up": 10 },
      added: [...CRM_COLUMNS],
    })
    expect(crmColumns([...headers, "crm id", "CRM Stage"]).added).toEqual(["CRM Last outcome", "CRM Owner", "CRM Next follow-up"])
  })

  test("plans new, linked, duplicate, removed and blank rows", () => {
    const { index: crm } = crmColumns(headers)
    const row = (cells: string[], id = "") => {
      const r = [...cells, ...Array(6 - cells.length).fill("")]
      r[crm["CRM ID"]] = id
      return r
    }
    const lead: LinkedLead = {
      id: LEAD_ID,
      full_name: "Ana Old",
      phone_e164: "+16175550161",
      email: "ana@e2e.example.com",
      linkedin_url: null,
      university: "MIT",
    }
    const grid = [
      headers,
      // Linked: sheet wins for a changed name, LinkedIn is cleaned, an empty email doesn't clear it.
      row(["Ana New", "(617) 555-0161", "", "linkedin.com/in/ana-e2e/?trk=x", "MIT"], LEAD_ID),
      row(["Ben", "617-555-0162", "", "", "BU"]),
      row(["Ana Copy", "6175550161"]),
      row(["Ben Again", "", "", "", ""]),
      row(["Cara", "6175550162"]),
      row(["", "", "", "", ""], "ignored"),
      row(["Dee", "6175550164"], GONE_ID),
      row(["Ana Twin", "6175550165"], LEAD_ID),
      row(["Eve", "not a phone", "eve@"], LEAD_ID),
    ]
    const plans = planRows({ grid, headerIndex: 0, mapping, crm, linked: new Map([[LEAD_ID, lead]]) })
    expect(plans.map((p) => [p.line, p.kind])).toEqual([
      [2, "linked"],
      [3, "new"],
      [4, "skip"],
      [5, "skip"],
      [6, "skip"],
      [7, "blank"],
      [8, "skip"],
      [9, "skip"],
      [10, "skip"],
    ])
    const [linked, ben, anaCopy, noContact, cara, , gone, twin] = plans
    expect(linked).toMatchObject({ patch: { full_name: "Ana New", linkedin_url: "https://www.linkedin.com/in/ana-e2e" }, problems: [] })
    expect(linked!.kind === "linked" && "email" in linked.patch).toBe(false)
    expect(ben).toMatchObject({ row: { full_name: "Ben", phone_e164: "+16175550162", university: "BU" } })
    expect(anaCopy).toMatchObject({ reason: "Same contact as row 2" })
    expect(noContact!.kind === "skip" && noContact.reason).toMatch(/phone|email/i)
    expect(cara).toMatchObject({ reason: "Same contact as row 3" })
    expect(gone).toMatchObject({ reason: "This lead was removed from the CRM. Clear CRM ID to add it again." })
    expect(twin).toMatchObject({ reason: expect.stringMatching(/^Same CRM ID as an earlier row/) })
  })

  test("a linked row with values that don't clean up reports them and changes nothing", () => {
    const { index: crm } = crmColumns(headers)
    const lead: LinkedLead = { id: LEAD_ID, full_name: "Eve", phone_e164: "+16175550166", email: null, linkedin_url: null, university: null }
    const r = ["Eve", "not a phone", "eve@", "linkedin.com/company/acme", "", ""]
    r[crm["CRM ID"]] = LEAD_ID
    const [plan] = planRows({ grid: [headers, r], headerIndex: 0, mapping, crm, linked: new Map([[LEAD_ID, lead]]) })
    expect(plan).toMatchObject({ kind: "linked", patch: {} })
    expect(plan!.kind === "linked" && plan.problems).toHaveLength(3)
  })

  test("placeholders like N/A count as empty, and stray spaces leave emails", () => {
    const m = autoMap(["Name", "Phone", "Email", "LinkedIn", "University", "Notes", "Status"])
    const row = cleanRow(["Ana", "N/A", "Ana@Gmail. com", "—", "-", "n.a.", "NA"], m)
    expect(row).toMatchObject({ full_name: "Ana", phone_e164: null, email: "ana@gmail.com", linkedin_url: null, university: null, notes: null })
    // In Call status "NA" still means no answer.
    expect(row.stage).toBe("attempting")
    expect(missingReason(cleanRow(["Ben", "N/A", "none"], m), ["Ben", "N/A", "none"], m)).toBe("No phone or email")

    // A linked row with placeholders reports nothing and changes nothing.
    const lead: LinkedLead = { id: LEAD_ID, full_name: "Ana", phone_e164: "+16175550161", email: "ana@gmail.com", linkedin_url: null, university: null }
    expect(contactPatch(["Ana", "–", "N/A", "none", "?"], m, lead)).toEqual({ patch: {}, problems: [] })
    expect(contactPatch(["Ana", "", "ana@gmail. com"], m, lead)).toEqual({ patch: {}, problems: [] })
  })

  test("flags name columns that aren't people's names", () => {
    const sheet = [
      ["Name", "Lead stage", "Lead type", "Notes"],
      ...Array.from({ length: 12 }, (_, i) => [`Person ${"ABCDEFGHIJKL"[i]} Smith`, i < 2 ? "Follow UP" : "", "Cold Leads", i % 3 ? "" : "Asked about fees"]),
    ]
    const body = sheet.slice(1)
    const names = nameStats(body, [0, 1, 2, 3])
    const problems = (m: Partial<Record<"full_name" | "first_name" | "last_name", number>>) =>
      nameColumnProblems({ ...autoMap([]), ...m }, names, body.length).map((p) => [p.field, p.reason])

    expect(problems({ full_name: 0 })).toEqual([])
    expect(problems({ full_name: 3 })).toEqual([["full_name", "few"]])
    expect(problems({ full_name: 2 })).toEqual([["full_name", "same"]])
    expect(problems({ first_name: 0, last_name: 1 })).toEqual([["last_name", "few"]])
    expect(["Ana María O’Neil", "Li Wei", "DNR", "Send Mail"].map(looksLikeName)).toEqual([true, true, true, true])
    expect(["Follow UP", "Not interested", "N/A", "ana@x.com", "617-555-0161", "linkedin.com/in/ana"].map(looksLikeName)).toEqual([false, false, false, false, false, false])
  })

  test("the connect form's fields left as Don't sync are allowed, and problems name the field", () => {
    const spreadsheetId = "1TOOp1QxN8X2jeEODYT_TuzbQzxpelSyQdDmuSHF0Iec"
    const schema = tabInput.extend(syncInput.shape)
    const unmapped = { first_name: "", last_name: "", university: "", grad_date: "", visa_status: "", call_status: "" }
    const ok = parseForm(schema, {
      spreadsheetId,
      sheetId: 0,
      vendorId: null,
      listName: " Cold leads ",
      mapping: { full_name: "Name", phone: "Number", email: "E Mail", linkedin: "Linkedin URL", target_role: "", notes: "Note", ...unmapped },
    })
    // Empty fields are dropped, so the saved mapping only names mapped columns.
    expect(ok).toEqual({
      ok: true,
      data: { spreadsheetId, sheetId: 0, vendorId: null, listName: "Cold leads", mapping: { full_name: "Name", phone: "Number", email: "E Mail", linkedin: "Linkedin URL", notes: "Note" } },
    })
    // Fields that aren't sent at all are fine too.
    expect(parseForm(schema, { spreadsheetId, sheetId: 0, vendorId: null, listName: "L", mapping: { full_name: "Name", email: "E Mail" } }).ok).toBe(true)

    const problem = (input: Record<string, unknown>) => {
      const res = parseForm(schema, { spreadsheetId, sheetId: 0, vendorId: null, listName: "L", mapping: { full_name: "Name", phone: "Number" }, ...input })
      return res.ok ? null : { field: res.field, error: res.error }
    }
    expect(problem({ mapping: { phone: "Number", ...unmapped } })).toEqual({ field: "map-full_name", error: "Full name: pick the column with each person's name." })
    expect(problem({ mapping: { full_name: "Name", phone: "", email: "" } })).toEqual({ field: "map-phone", error: "Phone or Email: pick at least one of them." })
    expect(problem({ mapping: { full_name: "Name", phone: 7 } })).toEqual({ field: "map-phone", error: `Phone: pick a column from the sheet, or set it to "Don't sync".` })
    expect(problem({ vendorId: "not-a-vendor" })).toMatchObject({ field: "sync-vendor", error: expect.stringMatching(/^Vendor:/) })
    expect(problem({ listName: "  " })).toMatchObject({ field: "sync-list", error: expect.stringMatching(/^List name:/) })
    expect(problem({ sheetId: undefined })).toMatchObject({ field: "sheet-tab", error: "Tab: pick the tab to sync." })
  })

  test("writes back only the CRM columns that change, with readable values", () => {
    const cells = statusCells(LEAD_ID, { stage: "consultation_booked", owner_name: "Priya", next_follow_up_at: "2026-10-09T18:30:00Z", last_outcome: "callback" })
    expect(cells).toMatchObject({ "CRM ID": LEAD_ID, "CRM Stage": "Consultation booked", "CRM Owner": "Priya", "CRM Next follow-up": "Oct 9, 2026, 2:30 PM ET" })
    expect(cells["CRM Last outcome"]).not.toBe("")
    expect(statusCells(LEAD_ID, { stage: "new", owner_name: null, next_follow_up_at: null, last_outcome: null })["CRM Owner"]).toBe("Unassigned")

    const { index, added } = crmColumns([...headers, ...CRM_COLUMNS])
    const grid = [[...headers, ...CRM_COLUMNS], ["Priya's lead", "", "", "", "", "", LEAD_ID, "New", "", "Unassigned", ""]]
    const out = writeBack({ grid, headerIndex: 0, index, added, cells: new Map([[1, cells]]), columnLetter: (i) => String.fromCharCode(65 + i), tab: "Leads" })
    // ID unchanged; the other four changed.
    expect(out.map((o) => o.range)).toEqual(["Leads!H1:H2", "Leads!I1:I2", "Leads!J1:J2", "Leads!K1:K2"])
    expect(out[0]!.values).toEqual([["CRM Stage"], ["Consultation booked"]])
    expect(writeBack({ grid, headerIndex: 0, index, added, cells: new Map(), columnLetter: (i) => String.fromCharCode(65 + i), tab: "Leads" })).toEqual([])
  })
})

test.describe("Sheet sync route", () => {
  test("refuses calls without the sync secret", async ({ request }) => {
    expect((await request.post("/api/sheets/sync")).status()).toBe(401)
    expect((await request.post("/api/sheets/sync", { headers: { Authorization: "Bearer not-the-secret-not-the-secret" } })).status()).toBe(401)
    expect((await request.get("/api/sheets/sync")).status()).toBe(405)
  })

  test("runs with the secret", async ({ request }) => {
    test.skip(!process.env.SHEET_SYNC_SECRET, "SHEET_SYNC_SECRET isn't in the test env")
    const res = await request.post("/api/sheets/sync", { headers: { Authorization: `Bearer ${process.env.SHEET_SYNC_SECRET}` }, timeout: 65_000 })
    expect(res.status()).toBe(200)
    expect(await res.json()).toHaveProperty("ran")
  })
})

test.describe("Settings > Integrations", () => {
  test.use({ storageState: authFile("admin") })

  test("shows the service account to share with, or how to set it up", async ({ page }) => {
    await page.goto("/settings")
    await page.getByRole("link", { name: "Integrations" }).click()
    await expect(page.getByRole("heading", { name: "Google Sheets" })).toBeVisible()
    await expect(page.getByRole("heading", { name: "Sync log" })).toBeVisible()
    const account = page.getByTestId("service-account")
    const notSetUp = page.getByTestId("sheets-not-set-up")
    await expect(account.or(notSetUp)).toBeVisible()
    if (await notSetUp.isVisible()) {
      await expect(page.getByTestId("connect-sheet")).toBeDisabled()
    } else {
      await expect(account).toContainText("Share your sheet with this email as Editor")
      await expect(page.getByTestId("service-account-email")).toHaveText(/@[\w-]+\.iam\.gserviceaccount\.com$/)
    }
  })

  test("other roles can't connect or read sheets through the API", async () => {
    for (const role of ["sales_manager", "career_advisor", "lead_gen"] as const) {
      const api = await apiAs(role)
      const insert = await api
        .from("sheet_syncs")
        .insert({ spreadsheet_id: "a".repeat(44), sheet_id: 0, sheet_title: "Sheet1", spreadsheet_title: "x", mapping: {}, list_name: "E2E Hijack" })
      expect(insert.error).not.toBeNull()
      expect((await api.from("sheet_sync_runs").select("id")).data ?? []).toEqual([])
      const rpc = await api.rpc("sheet_sync_status", { p_lead_ids: [state().leads.alpha] })
      expect(rpc.error).not.toBeNull()
    }
  })
})

// A real round trip with Google. Needs E2E_SHEET_URL (a sheet shared with the service account
// as Editor; the test clears its tab) and GOOGLE_SERVICE_ACCOUNT_KEY in .env.e2e.
test.describe("Google Sheet round trip", () => {
  test.use({ storageState: authFile("admin") })
  test.describe.configure({ timeout: 180_000 })
  const url = process.env.E2E_SHEET_URL
  test.skip(!url || !process.env.GOOGLE_SERVICE_ACCOUNT_KEY, "E2E_SHEET_URL or GOOGLE_SERVICE_ACCOUNT_KEY isn't set")

  let id = ""
  let tab = ""
  test.beforeAll(async () => {
    ;({ spreadsheetId: id } = sheetIds(url!))
    tab = await tabTitle(id, sheetIds(url!).gid)
    await clearTab(id, tab)
    await writeCells(id, tab, "A1", [
      ["Name", "Phone", "Email", "LinkedIn", "University"],
      ["E2E Sheet Ana", "(617) 555-0161", "ana@e2e.example.com", "linkedin.com/in/e2e-sheet-ana/?trk=x", "MIT"],
      ["E2E Sheet Ben", "617-555-0162", "", "", "BU"],
      ["E2E Sheet Ana Again", "6175550161", "", "", ""],
      ["E2E Sheet No Contact", "", "", "", ""],
    ])
  })
  test.afterAll(async () => {
    if (id && tab) await clearTab(id, tab)
  })

  test("connect, add leads, write status back, then sync sheet edits and CRM changes", async ({ page }) => {
    const db = adminClient()
    await page.goto("/settings/integrations")
    await page.getByTestId("connect-sheet").click()
    const dialog = page.getByTestId("connect-dialog")
    await dialog.getByLabel("Sheet link").fill(url!)
    await dialog.getByTestId("open-sheet").click()
    await expect(dialog.getByTestId("column-mapping")).toBeVisible({ timeout: 30_000 })
    await expect(dialog.getByTestId("sheet-preview")).toContainText("E2E Sheet Ana")
    // Fields without a column stay "Don't sync"; connecting with them must work.
    for (const field of ["First name", "Last name", "Graduation date", "Call status"]) {
      await expect(dialog.getByRole("combobox", { name: field, exact: true })).toHaveText("Don't sync")
    }

    await dialog.getByRole("combobox", { name: "Vendor" }).click()
    await page.getByRole("option", { name: "New vendor…" }).click()
    await dialog.getByLabel("New vendor name").fill("E2E Sheet Vendor")
    await dialog.getByRole("button", { name: "Add", exact: true }).click()
    await expect(dialog.getByRole("combobox", { name: "Vendor" })).toContainText("E2E Sheet Vendor")
    await dialog.getByLabel("List name").fill("E2E Sheet List")
    await dialog.getByTestId("save-sync").click()
    await expect(page.getByText("Connected E2E Sheet List")).toBeVisible({ timeout: 90_000 })
    await expect(page.getByText(/2 added, 0 updated, 2 skipped/)).toBeVisible()

    const { data: leads } = await db.from("leads").select("id, full_name, phone_e164, linkedin_url, university, vendor:vendors!leads_vendor_id_fkey(name)").like("full_name", "E2E Sheet %").order("full_name")
    expect(leads?.map((l) => l.full_name)).toEqual(["E2E Sheet Ana", "E2E Sheet Ben"])
    const [ana, ben] = leads!
    expect(ana!.linkedin_url).toBe("https://www.linkedin.com/in/e2e-sheet-ana")
    expect((ana!.vendor as unknown as { name: string }).name).toBe("E2E Sheet Vendor")

    let grid = await readTab(id, tab)
    expect(grid[0]).toEqual(["Name", "Phone", "Email", "LinkedIn", "University", ...CRM_COLUMNS])
    expect(grid[1]!.slice(5, 9)).toEqual([ana!.id, "New", "", "Unassigned"])
    expect(grid[2]![5]).toBe(ben!.id)
    expect(grid[3]![6]).toBe("Not added: Same contact as row 2")
    expect(grid[4]![6]).toMatch(/^Not added: /)

    // Sheet wins for contact fields; CRM wins for stage (the sheet's edit to it is put back).
    await writeCells(id, tab, "B2", [["(617) 555-0163"]])
    await writeCells(id, tab, "E3", [["Boston University"]])
    await writeCells(id, tab, "G2", [["Enrolled"]])
    await db.from("leads").update({ stage: "interested", owner_id: state().users.career_advisor }).eq("id", ana!.id)

    const card = page.getByTestId("sheet-sync").filter({ hasText: "E2E Sheet List" })
    await card.getByTestId("sync-now").click()
    await expect(page.getByText("Synced E2E Sheet List")).toBeVisible({ timeout: 90_000 })
    await expect(page.getByText(/0 added, 2 updated/)).toBeVisible()

    const { data: after } = await db.from("leads").select("full_name, phone_e164, university").in("id", [ana!.id, ben!.id]).order("full_name")
    expect(after).toEqual([
      { full_name: "E2E Sheet Ana", phone_e164: "+16175550163", university: "MIT" },
      { full_name: "E2E Sheet Ben", phone_e164: "+16175550162", university: "Boston University" },
    ])
    grid = await readTab(id, tab)
    const { data: advisor } = await db.from("profiles").select("display_name").eq("id", state().users.career_advisor).single()
    expect(grid[1]!.slice(6, 9)).toEqual(["Interested", "", advisor!.display_name])

    // The log shows the run; its details list the skipped rows.
    await page.reload()
    const log = page.getByTestId("sync-log")
    await expect(log.locator("tbody tr").first()).toContainText("E2E Sheet List")
    await log.locator("tbody tr").first().getByRole("button", { name: "Details" }).click()
    await expect(page.getByTestId("run-details")).toContainText("Same contact as row 2")
    await page.keyboard.press("Escape")

    // Disconnecting keeps the leads.
    await card.getByRole("button", { name: "More for E2E Sheet List" }).click()
    await page.getByRole("menuitem", { name: "Disconnect" }).click()
    await page.getByTestId("confirm-disconnect").click()
    await expect(page.getByText("Disconnected E2E Sheet List")).toBeVisible()
    await expect(card).toHaveCount(0)
    const { count } = await db.from("leads").select("id", { count: "exact", head: true }).like("full_name", "E2E Sheet %")
    expect(count).toBe(2)
  })
})
