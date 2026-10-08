import { expect, test } from "@playwright/test"

import { authFile, USERS, type TestRole } from "./helpers"

// For each role: the sidebar shows exactly its pages, allowed pages load, blocked pages show
// "No access" (HTTP 403), and the top bar shows the user's name and role.

const ROLES: Record<string, { label: string; nav: string[]; allowed: string[]; blocked: string[] }> = {
  admin: {
    label: "Admin",
    nav: ["/dashboard", "/calls", "/pipeline", "/leads", "/import", "/import/history", "/reports", "/settings", "/styleguide"],
    allowed: ["/dashboard", "/calls", "/pipeline", "/leads", "/import", "/import/history", "/reports", "/settings/users", "/settings/vendors", "/settings/activity", "/settings/integrations"],
    blocked: [],
  },
  sales_manager: {
    label: "Sales manager",
    nav: ["/dashboard", "/calls", "/pipeline", "/leads", "/import", "/import/history", "/reports", "/settings"],
    allowed: ["/dashboard", "/calls", "/pipeline", "/leads", "/import", "/import/history", "/reports", "/settings/vendors"],
    blocked: ["/settings/users", "/settings/activity", "/settings/integrations", "/styleguide"],
  },
  career_advisor: {
    label: "Career advisor",
    nav: ["/dashboard", "/calls", "/pipeline", "/leads", "/reports"],
    allowed: ["/dashboard", "/calls", "/pipeline", "/leads", "/reports"],
    blocked: ["/import", "/import/history", "/settings/users", "/settings/vendors", "/settings/activity", "/settings/integrations", "/styleguide"],
  },
  lead_gen: {
    label: "Lead gen specialist",
    nav: ["/dashboard", "/leads", "/import", "/import/history", "/reports", "/settings"],
    allowed: ["/dashboard", "/leads", "/import", "/import/history", "/reports", "/settings/vendors"],
    blocked: ["/calls", "/pipeline", "/settings/users", "/settings/activity", "/settings/integrations", "/styleguide"],
  },
}

for (const [role, spec] of Object.entries(ROLES)) {
  test.describe(`${spec.label}`, () => {
    test.use({ storageState: authFile(role as TestRole) })

    test("sidebar and top bar", async ({ page }) => {
      await page.goto("/dashboard")
      const hrefs = await page.locator('nav[aria-label="Main"] a').evaluateAll((links) => links.map((a) => a.getAttribute("href")))
      expect(hrefs).toEqual(spec.nav)
      const topbar = page.getByTestId("topbar-user")
      await expect(topbar).toContainText(USERS[role as TestRole].name)
      await expect(topbar).toContainText(spec.label)
    })

    for (const path of spec.allowed) {
      test(`opens ${path}`, async ({ page }) => {
        // The page streams after its loading skeleton; wait for the whole document (not images) before checking.
        const res = await page.goto(path, { waitUntil: "domcontentloaded" })
        expect(res?.status()).toBe(200)
        await expect(page.locator("main h1").first()).toBeVisible()
        await expect(page.getByRole("heading", { name: "No access" })).toHaveCount(0)
        await expect(page.getByText(/couldn.t load/i)).toHaveCount(0)
      })
    }

    for (const path of spec.blocked) {
      test(`blocked from ${path}`, async ({ page }) => {
        const res = await page.goto(path)
        expect(res?.status()).toBe(403)
        await expect(page.getByRole("heading", { name: "No access" })).toBeVisible()
      })
    }
  })
}

test("signed-out visitors go to the login page", async ({ page }) => {
  await page.goto("/leads")
  await expect(page).toHaveURL(/\/login/)
  await expect(page.locator("#email")).toBeVisible()
})
