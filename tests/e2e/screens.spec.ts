import { test, type Page } from "@playwright/test"

import { authFile, state, USERS, type TestRole } from "./helpers"

// Screenshots for visual review, not assertions: `SHOTS=1 npx playwright test screens`.
// Each screen at 1440px light and 390px dark, saved to .shots/ (git-ignored).
const SCREENS: { name: string; role: TestRole; path: () => string; prepare?: (page: Page) => Promise<void> }[] = [
  { name: "leads", role: "sales_manager", path: () => "/leads?q=E2E%20Lead" },
  { name: "lead-drawer", role: "sales_manager", path: () => `/leads/${state().leads.bravo}` },
  { name: "calls", role: "sales_manager", path: () => "/calls" },
  {
    name: "users-delete",
    role: "admin",
    path: () => "/settings/users",
    prepare: async (page) => {
      await page.getByRole("button", { name: `Actions for ${USERS.delete_me.name}` }).first().click()
      await page.getByRole("menuitem", { name: "Delete" }).click()
      await page.getByTestId("owned-count").waitFor()
    },
  },
  { name: "activity", role: "admin", path: () => "/settings/activity" },
  {
    name: "users-edit",
    role: "admin",
    path: () => "/settings/users",
    prepare: async (page) => {
      await page.getByRole("button", { name: `Actions for ${USERS.reset_me.name}` }).first().click()
      await page.getByRole("menuitem", { name: "Edit details" }).click()
      await page.getByLabel("Email").waitFor()
    },
  },
  { name: "profile", role: "profile_me", path: () => "/profile" },
  {
    name: "profile-crop",
    role: "profile_me",
    path: () => "/profile",
    prepare: async (page) => {
      const dataUrl = await page.evaluate(() => {
        const c = document.createElement("canvas")
        c.width = 900
        c.height = 600
        const x = c.getContext("2d")!
        x.fillStyle = "#1d6f6a"
        x.fillRect(0, 0, 900, 600)
        x.fillStyle = "#e8604c"
        x.beginPath()
        x.arc(450, 300, 180, 0, Math.PI * 2)
        x.fill()
        return c.toDataURL("image/png")
      })
      await page.getByTestId("avatar-file").setInputFiles({ name: "me.png", mimeType: "image/png", buffer: Buffer.from(dataUrl.split(",")[1]!, "base64") })
      await page.getByTestId("picture-cropper").waitFor()
    },
  },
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
