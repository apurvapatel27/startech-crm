import { test, type Page } from "@playwright/test"

import { authFile, state, type TestRole } from "./helpers"

// Screenshots for visual review, not assertions: `SHOTS=1 npx playwright test screens`.
// Each screen at 1440px light and 390px dark, saved to .shots/ (git-ignored).
const SCREENS: { name: string; role: TestRole; path: () => string; prepare?: (page: Page) => Promise<void> }[] = [
  { name: "leads", role: "sales_manager", path: () => "/leads?q=E2E%20Lead" },
  { name: "lead-drawer", role: "sales_manager", path: () => `/leads/${state().leads.bravo}` },
  { name: "calls", role: "sales_manager", path: () => "/calls" },
]

test.describe("Screenshots", () => {
  test.skip(!process.env.SHOTS, "Set SHOTS=1 to take screenshots")

  for (const screen of SCREENS) {
    for (const [mode, width, height] of [
      ["light", 1440, 900],
      ["dark", 390, 844],
    ] as const) {
      test(`${screen.name} ${width} ${mode}`, async ({ browser }) => {
        const context = await browser.newContext({ storageState: authFile(screen.role), viewport: { width, height }, colorScheme: mode })
        const page = await context.newPage()
        await page.goto(screen.path())
        await page.waitForLoadState("domcontentloaded")
        await page.locator("main h1, [data-testid=lead-name]").first().waitFor()
        await screen.prepare?.(page)
        await page.waitForTimeout(600)
        await page.screenshot({ path: `.shots/${screen.name}-${width}-${mode}.png`, fullPage: width < 800 })
        await context.close()
      })
    }
  }
})
