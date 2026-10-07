import { expect, test } from "@playwright/test"

import { adminClient, authFile, LEADS, signIn, state, USERS } from "./helpers"

test.describe("Calling", () => {
  test.use({ storageState: authFile("career_advisor") })

  test("logging a call updates the queue and the lead's history", async ({ page }) => {
    const id = state().leads.alpha
    await page.goto("/calls")
    const row = page.getByTestId("call-queue").locator(`[data-lead-id="${id}"]`)
    await expect(row).toBeVisible()
    // Clicks before hydration land on server-rendered HTML and do nothing.
    await expect(page.getByTestId("call-queue")).toHaveAttribute("data-hydrated", "true")
    await row.getByRole("button", { name: "No answer", exact: true }).click()

    // Leaves today's queue straight away (next try is tomorrow) and stays gone after a reload.
    // Wait for the server to confirm first: reloading earlier would cancel the save.
    await expect(row).toHaveCount(0)
    await expect(page.getByText(`Call logged for ${LEADS.alpha.full_name}`)).toBeVisible()
    await page.reload()
    await expect(page.getByTestId("call-queue").locator(`[data-lead-id="${id}"]`)).toHaveCount(0)

    // Lead: stage, attempts and follow-up updated; the call is in its history.
    const { data: lead } = await adminClient().from("leads").select("stage, attempts, next_follow_up_at").eq("id", id).single()
    expect(lead?.stage).toBe("attempting")
    expect(lead?.attempts).toBe(1)
    expect(new Date(lead!.next_follow_up_at!).getTime()).toBeGreaterThan(Date.now() + 12 * 3600_000)

    await page.goto(`/leads/${id}`)
    await expect(page.getByTestId("lead-name")).toHaveText(LEADS.alpha.full_name)
    await page.getByRole("tab", { name: /history/i }).click()
    await expect(page.getByTestId("lead-history")).toContainText("No answer")

    // stage_history and audit_log both recorded it.
    const db = adminClient()
    const { data: history } = await db.from("stage_history").select("from_stage, to_stage").eq("lead_id", id).eq("to_stage", "attempting")
    expect(history?.length).toBeGreaterThan(0)
    const { data: audit } = await db.from("audit_log").select("action").eq("entity_id", id)
    expect(audit?.length).toBeGreaterThan(0)
  })
})

test.describe("Deactivating a user", () => {
  test.use({ storageState: authFile("admin") })

  test("blocks their sign-in at once", async ({ page, browser }) => {
    const target = USERS.deactivate_me
    await page.goto("/settings/users")
    const row = page.getByTestId("users-table").locator(`tr[data-user="${target.email}"]`)
    await row.getByRole("button", { name: `Actions for ${target.name}` }).click()
    await page.getByRole("menuitem", { name: "Deactivate" }).click()
    await page.getByTestId("confirm-active").click()
    await expect(row).toContainText("Deactivated")

    const other = await browser.newContext({ storageState: { cookies: [], origins: [] } })
    const p = await other.newPage()
    await signIn(p, target.email, state().password)
    await expect(p.getByText(/deactivated/i)).toBeVisible()
    await expect(p).toHaveURL(/\/login/)
    await other.close()
  })
})
