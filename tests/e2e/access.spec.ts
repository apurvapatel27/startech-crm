import { expect, test } from "@playwright/test"

import { apiAs, authFile, LEADS, state } from "./helpers"

test.describe("Career advisor isolation", () => {
  test.use({ storageState: authFile("career_advisor") })

  test("can't open another advisor's lead by direct URL", async ({ page }) => {
    await page.goto(`/leads/${state().leads.bravo}`)
    await expect(page.getByRole("heading", { name: "Lead not found" })).toBeVisible()
    await expect(page.getByText(LEADS.bravo.full_name)).toHaveCount(0)

    // Their own lead opens.
    await page.goto(`/leads/${state().leads.alpha}`)
    await expect(page.getByTestId("lead-name")).toHaveText(LEADS.alpha.full_name)
  })

  test("can't read, edit or call another advisor's lead through the API", async () => {
    const api = await apiAs("career_advisor")
    const bravo = state().leads.bravo

    const read = await api.from("leads").select("id, full_name").eq("id", bravo)
    expect(read.error).toBeNull()
    expect(read.data).toEqual([])

    const calls = await api.from("calls").select("id").eq("lead_id", bravo)
    expect(calls.data).toEqual([])

    const update = await api.from("leads").update({ notes: "hijack" }).eq("id", bravo).select("id")
    expect(update.data ?? []).toEqual([])

    const log = await api.rpc("log_call", { p_lead_id: bravo, p_outcome: "no_answer" })
    expect(log.error).not.toBeNull()

    // A search across all leads returns only their own.
    const all = await api.from("leads").select("id").like("full_name", "E2E %")
    const ids = (all.data ?? []).map((l) => l.id).sort()
    expect(ids).toEqual([state().leads.alpha, state().leads.charlie].sort())
  })

  test("can't export", async ({ page }) => {
    const res = await page.request.get("/api/export")
    expect(res.status()).toBe(403)
  })
})

test.describe("Lead gen specialist", () => {
  test.use({ storageState: authFile("lead_gen") })

  test("sees their imported lead read-only, without call history", async ({ page }) => {
    await page.goto(`/leads/${state().leads.charlie}`)
    await expect(page.getByTestId("lead-name")).toHaveText(LEADS.charlie.full_name)
    await expect(page.getByRole("tab", { name: /log call/i })).toHaveCount(0)
    await expect(page.getByRole("tab", { name: /history/i })).toHaveCount(0)

    // Leads they didn't import are hidden.
    await page.goto(`/leads/${state().leads.alpha}`)
    await expect(page.getByRole("heading", { name: "Lead not found" })).toBeVisible()
  })

  test("can't log calls or export", async ({ page }) => {
    const api = await apiAs("lead_gen")
    const log = await api.rpc("log_call", { p_lead_id: state().leads.charlie, p_outcome: "no_answer" })
    expect(log.error).not.toBeNull()

    const calls = await api.from("calls").select("id").limit(1)
    expect(calls.data).toEqual([])

    const update = await api.from("leads").update({ notes: "edit" }).eq("id", state().leads.charlie).select("id")
    expect(update.data ?? []).toEqual([])

    const res = await page.request.get("/api/export")
    expect(res.status()).toBe(403)

    await page.goto("/leads")
    await expect(page.getByTestId("export-csv")).toHaveCount(0)
  })
})

test.describe("Sales manager", () => {
  test.use({ storageState: authFile("sales_manager") })

  test("can export CSV", async ({ page }) => {
    const res = await page.request.get("/api/export?q=E2E")
    expect(res.status()).toBe(200)
    expect(res.headers()["content-type"]).toContain("text/csv")
    const body = await res.text()
    expect(body).toContain(LEADS.alpha.full_name)
    expect(body).toContain(LEADS.bravo.full_name)
  })
})
