import { expect, test } from "@playwright/test"

import { adminClient, authFile } from "./helpers"

// A file with known problems: 3 new rows, 1 already in the CRM (E2E Lead Alpha's phone),
// 1 repeated inside the file, 1 with no phone or email.
const CSV = [
  "Full Name,Phone Number,Email Address,Call Status",
  "E2E Import One,(617) 555-0131,one@e2e.example.com,",
  "E2E Import Two,617-555-0132,,Interested",
  "E2E Import Three,,THREE@e2e.example.com,",
  "E2E Import In CRM,(617) 555-0111,,",
  "E2E Import One Again,6175550131,,",
  "E2E Import No Contact,,,",
].join("\n")

test.describe("Lead import", () => {
  test.use({ storageState: authFile("lead_gen") })

  test("counts duplicates correctly, imports the new rows, and can be undone", async ({ page }) => {
    await page.goto("/import")
    await expect(page.getByTestId("import-wizard")).toHaveAttribute("data-hydrated", "true")
    await page.getByTestId("import-file").setInputFiles({ name: "e2e-vendor-list.csv", mimeType: "text/csv", buffer: Buffer.from(CSV) })

    // Columns were matched automatically. The first visit after a deploy downloads the parser
    // (SheetJS, in a Web Worker) from a cold CDN, so allow it more time.
    await expect(page.getByTestId("column-mapping")).toBeVisible({ timeout: 45_000 })
    await expect(page.getByTestId("file-preview").locator("tbody tr")).toHaveCount(6)
    await page.getByTestId("check-duplicates").click()

    await expect(page.getByTestId("count-new")).toContainText("3")
    await expect(page.getByTestId("count-existing")).toContainText("1")
    await expect(page.getByTestId("count-in-file")).toContainText("1")
    await expect(page.getByTestId("count-missing")).toContainText("1")

    // Vendor: create one inline.
    await page.locator("#vendor").click()
    await page.getByRole("option", { name: /new vendor/i }).click()
    await page.locator("#new-vendor").fill("E2E Vendor")
    await page.getByRole("button", { name: "Add", exact: true }).click()
    await expect(page.locator("#vendor")).toContainText("E2E Vendor")

    await page.getByTestId("start-import").click()
    await expect(page.getByTestId("import-done")).toBeVisible()
    await expect(page.getByTestId("added-count")).toHaveText("3")

    // Normalised and tagged in the database.
    const db = adminClient()
    const { data: rows } = await db
      .from("leads")
      .select("full_name, phone_e164, email, stage, owner_id, batch_id, vendor:vendors!leads_vendor_id_fkey(name)")
      .like("full_name", "E2E Import %")
      .order("full_name")
    expect(rows?.map((r) => r.full_name)).toEqual(["E2E Import One", "E2E Import Three", "E2E Import Two"])
    expect(rows?.find((r) => r.full_name === "E2E Import One")?.phone_e164).toBe("+16175550131")
    expect(rows?.find((r) => r.full_name === "E2E Import Three")?.email).toBe("three@e2e.example.com")
    expect(rows?.find((r) => r.full_name === "E2E Import Two")?.stage).toBe("interested")
    expect(rows?.every((r) => r.owner_id === null)).toBe(true)
    expect(rows?.every((r) => (r.vendor as unknown as { name: string } | null)?.name === "E2E Vendor")).toBe(true)

    // Import history shows the batch; the specialist can undo their own batch.
    await page.goto("/import/history")
    const row = page.getByTestId("import-history").locator("tbody tr").filter({ hasText: "e2e-vendor-list.csv" })
    await expect(row).toContainText("E2E Vendor")
    await row.getByRole("button", { name: /undo/i }).click()
    await page.getByTestId("confirm-undo").click()
    await expect(page.getByText(/removed 3 leads/i)).toBeVisible()
    await expect(row).toContainText("Undone")

    const { data: after } = await db.from("leads").select("id").like("full_name", "E2E Import %")
    expect(after).toEqual([])
  })
})
