import { expect, test } from "@playwright/test"

import { adminClient, authFile, LEADS, state } from "./helpers"

// Bravo has a LinkedIn profile, Charlie doesn't. Both are in the manager's team queue.
test.describe("LinkedIn", () => {
  test.use({ storageState: authFile("sales_manager") })

  test("All leads: a LinkedIn column, greyed when missing, and a Has LinkedIn filter", async ({ page }) => {
    const { bravo, charlie } = state().leads
    await page.goto("/leads?q=E2E%20Lead")
    const table = page.getByTestId("leads-table")
    await expect(table.getByRole("columnheader", { name: "LinkedIn" })).toBeVisible()

    const link = table.locator(`tr[data-lead-id="${bravo}"]`).getByTestId("linkedin-link")
    await expect(link).toHaveAttribute("href", LEADS.bravo.linkedin_url)
    await expect(link).toHaveAttribute("target", "_blank")
    await expect(table.locator(`tr[data-lead-id="${charlie}"]`).getByTestId("linkedin-none")).toBeVisible()
    await table.locator(`tr[data-lead-id="${charlie}"]`).getByTestId("linkedin-none").hover()
    await expect(page.getByRole("tooltip").getByText("No profile")).toBeVisible()

    // A new tab opens on the profile.
    const popup = page.waitForEvent("popup")
    await link.click()
    expect((await popup).url()).toContain("linkedin.com/in/e2e-lead-bravo")
    await (await popup).close()

    await page.goto("/leads?q=E2E%20Lead&linkedin=yes")
    await expect(table.locator(`tr[data-lead-id="${bravo}"]`)).toBeVisible()
    await expect(table.locator(`tr[data-lead-id="${charlie}"]`)).toHaveCount(0)
    await expect(page.getByRole("combobox", { name: "Filter by linkedin" })).toContainText("Has LinkedIn")

    await page.goto("/leads?q=E2E%20Lead&linkedin=no")
    await expect(table.locator(`tr[data-lead-id="${charlie}"]`)).toBeVisible()
    await expect(table.locator(`tr[data-lead-id="${bravo}"]`)).toHaveCount(0)
  })

  test("View LinkedIn on the lead drawer and Today's calls cards", async ({ page }) => {
    const { bravo, charlie } = state().leads
    await page.goto(`/leads/${bravo}`)
    await expect(page.getByTestId("view-linkedin")).toHaveAttribute("href", LEADS.bravo.linkedin_url)
    await page.goto(`/leads/${charlie}`)
    await expect(page.getByTestId("view-linkedin-none")).toBeDisabled()

    await page.goto("/calls")
    const queue = page.getByTestId("call-queue")
    // The row has a desktop and a mobile copy of the button; one is hidden at each width.
    await expect(queue.locator(`[data-lead-id="${bravo}"]`).getByTestId("view-linkedin").filter({ visible: true })).toHaveAttribute(
      "href",
      LEADS.bravo.linkedin_url,
    )
    await expect(queue.locator(`[data-lead-id="${charlie}"]`).getByTestId("view-linkedin-none")).toBeVisible()
  })

  test("editing cleans a LinkedIn link and refuses one that isn't a profile", async ({ page }) => {
    const { charlie } = state().leads
    await page.goto(`/leads/${charlie}`)
    await page.getByRole("button", { name: "Edit details" }).click()
    const field = page.locator("#edit-linkedin_url")

    await field.fill("https://example.com/someone")
    await page.getByRole("button", { name: "Save", exact: true }).click()
    await expect(page.locator("form").getByRole("alert")).toHaveText("Enter a LinkedIn profile link, like linkedin.com/in/name.")

    await field.fill("  https://ca.linkedin.com/in/E2E-Charlie/?utm_source=share  ")
    await page.getByRole("button", { name: "Save", exact: true }).click()
    await expect(page.getByText("Lead saved")).toBeVisible()
    await expect(page.getByTestId("view-linkedin")).toHaveAttribute("href", "https://www.linkedin.com/in/e2e-charlie")

    const { data } = await adminClient().from("leads").select("linkedin_url").eq("id", charlie).single()
    expect(data?.linkedin_url).toBe("https://www.linkedin.com/in/e2e-charlie")
  })
})
