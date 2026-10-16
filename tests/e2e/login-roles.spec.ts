import { mkdirSync } from "node:fs"

import { expect, test, type Page } from "@playwright/test"

import { pickRole, signIn, state, USERS, type DbRole } from "./helpers"

// The login page (DESIGN.md §16). The role cards only say who you mean to sign in as; the server
// checks that against the account's real role and never grants one.
const ready = (page: Page) => page.locator('[data-testid="login-form"][data-hydrated="true"]').waitFor()
const banner = (page: Page) => page.getByTestId("login-banner")
const authCookies = async (page: Page) =>
  (await page.context().cookies()).filter((c) => c.name.startsWith("sb-") && c.name.includes("auth-token"))

test.describe("Login", () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test("shows the four roles, each with what it does", async ({ page }) => {
    await page.goto("/login")
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible()
    await expect(page.getByText("Sign in to StarTech CRM")).toBeVisible()
    await expect(page.getByText("Need an account? Ask your admin.")).toBeVisible()
    await expect(page.getByText(/create one/i)).toHaveCount(0)
    const picker = page.getByTestId("role-picker")
    for (const [label, hint] of [
      ["Admin", "Users, settings and every lead."],
      ["Sales Manager", "Assigns leads and runs the team."],
      ["Career Advisor", "Calls and follows up your leads."],
      ["Lead Specialist", "Imports lists and tracks vendors."],
    ]) {
      await expect(picker.getByText(label, { exact: true })).toBeVisible()
      await expect(picker.getByText(hint)).toBeVisible()
    }
  })

  for (const [role, home] of [
    ["admin", /\/dashboard/],
    ["sales_manager", /\/dashboard/],
    ["career_advisor", /\/calls/],
    ["lead_gen", /\/dashboard/],
  ] as [DbRole, RegExp][]) {
    test(`${role} signs in with their own role`, async ({ page }) => {
      const user = Object.values(USERS).find((u) => u.role === role)!
      await signIn(page, user.email, state().password, role)
      await expect(page).toHaveURL(home)
    })
  }

  test("asks for a role, an email and a password before signing in", async ({ page }) => {
    await page.goto("/login")
    await ready(page)
    // Checked in the browser first, under each field.
    await page.getByRole("button", { name: /^sign in$/i }).click()
    await expect(page.getByText("Enter a valid email address.")).toBeVisible()
    await expect(page.getByText("Enter your password.")).toBeVisible()
    await expect(page.locator("#email")).toHaveAttribute("aria-invalid", "true")

    await page.locator("#email").fill(USERS.career_advisor.email)
    await page.locator("#password").fill(state().password)
    await page.getByRole("button", { name: /^sign in$/i }).click()
    await expect(banner(page)).toHaveText("Choose your role first.")
    await expect(page).toHaveURL(/\/login/)
  })

  test("a wrong password shows the error banner and keeps the email", async ({ page }) => {
    await signIn(page, USERS.career_advisor.email, "not-the-password", "career_advisor")
    await expect(banner(page)).toHaveText("Wrong email or password.")
    await expect(banner(page)).toHaveAttribute("role", "alert")
    await expect(page.locator("#email")).toHaveValue(USERS.career_advisor.email)
    await expect(page.getByRole("button", { name: /^sign in$/i })).toBeEnabled()
    await expect(page).toHaveURL(/\/login/)
  })

  test("a role that isn't the account's is refused, with the real one named", async ({ page }) => {
    await signIn(page, USERS.career_advisor.email, state().password, "admin")
    await expect(banner(page)).toHaveText("This account is a Career Advisor account. Choose Career Advisor to sign in.")
    await expect(page).toHaveURL(/\/login/)
    // No session was left behind: the app still sends us to sign in.
    await page.goto("/settings/users")
    await expect(page).toHaveURL(/\/login/)

    await signIn(page, USERS.lead_gen.email, state().password, "sales_manager")
    await expect(banner(page)).toHaveText("This account is a Lead Specialist account. Choose Lead Specialist to sign in.")

    await signIn(page, USERS.sales_manager.email, state().password, "career_advisor")
    await expect(banner(page)).toHaveText("This account is a Sales Manager account. Choose Sales Manager to sign in.")

    await signIn(page, USERS.admin.email, state().password, "lead_gen")
    await expect(banner(page)).toHaveText("This account is an Admin account. Choose Admin to sign in.")
  })

  test("the device remembers the last role", async ({ page }) => {
    await signIn(page, USERS.career_advisor.email, state().password, "career_advisor")
    await expect(page).toHaveURL(/\/calls/)

    await page.context().clearCookies()
    await page.goto("/login")
    await ready(page)
    await expect(page.getByRole("radio", { name: /^Career Advisor/ })).toBeChecked()

    await pickRole(page, "lead_gen")
    await page.reload()
    await ready(page)
    await expect(page.getByRole("radio", { name: /^Lead Specialist/ })).toBeChecked()
  })

  test("Remember me keeps the session; without it the session ends with the browser", async ({ page }) => {
    // Off: the auth cookies have no expiry, so the browser drops them when it closes.
    await signIn(page, USERS.sales_manager.email, state().password, "sales_manager", { remember: false })
    await expect(page).toHaveURL(/\/dashboard/)
    let cookies = await authCookies(page)
    expect(cookies.length).toBeGreaterThan(0)
    for (const c of cookies) expect(c.expires).toBe(-1)
    // Still session-only on the next page the proxy serves.
    await page.goto("/reports")
    for (const c of await authCookies(page)) expect(c.expires).toBe(-1)

    // On: they last for months, and the box stays ticked on this device.
    await page.context().clearCookies()
    await signIn(page, USERS.sales_manager.email, state().password, "sales_manager", { remember: true })
    await expect(page).toHaveURL(/\/dashboard/)
    cookies = await authCookies(page)
    expect(cookies.length).toBeGreaterThan(0)
    for (const c of cookies) expect(c.expires).toBeGreaterThan(Date.now() / 1000 + 30 * 86_400)

    await page.context().clearCookies()
    await page.goto("/login")
    await ready(page)
    await expect(page.getByRole("checkbox", { name: "Remember me" })).toBeChecked()
  })

  test("Forgot password opens the reset flow", async ({ page }) => {
    await page.goto("/login")
    await ready(page)
    await page.getByRole("link", { name: "Forgot password?" }).click()
    await expect(page).toHaveURL(/\/forgot-password/)
    await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible()
  })

  test("the password can be shown, Caps Lock warns, and the keyboard reaches every control in order", async ({ page }) => {
    await page.goto("/login")
    await ready(page)
    await page.locator("#password").fill("secret")
    await page.getByRole("button", { name: "Show password" }).click()
    await expect(page.locator("#password")).toHaveAttribute("type", "text")
    await page.getByRole("button", { name: "Hide password" }).click()
    await expect(page.locator("#password")).toHaveAttribute("type", "password")

    // Caps Lock warns under the field. (Headless Chromium has no real Caps Lock, so the key event says it.)
    await page.locator("#password").dispatchEvent("keydown", { key: "A", modifierCapsLock: true })
    await expect(page.locator("#password-caps")).toHaveText("Caps Lock is on.")
    await expect(page.locator("#password")).toHaveAttribute("aria-describedby", /password-caps/)
    await page.locator("#password").dispatchEvent("keydown", { key: "a", modifierCapsLock: false })
    await expect(page.locator("#password-caps")).toBeEmpty()

    await page.locator("#email").focus()
    const order: string[] = []
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press("Tab")
      order.push(
        await page.evaluate(() => {
          const el = document.activeElement as HTMLElement
          return el.id || el.getAttribute("aria-label") || el.textContent!.trim()
        }),
      )
    }
    expect(order).toEqual(["password", "Show password", "remember", "Forgot password?", "Sign in"])
  })
})

// Screenshots for review: SHOTS=1 npx playwright test login-roles -g Screenshots
test.describe("Login screenshots", () => {
  test.skip(!process.env.SHOTS, "Set SHOTS=1 to take screenshots")
  test.use({ storageState: { cookies: [], origins: [] } })

  for (const colorScheme of ["light", "dark"] as const) {
    test(`Screenshots ${colorScheme}`, async ({ browser }) => {
      mkdirSync(".shots/login", { recursive: true })
      for (const [width, height] of [
        [1280, 800],
        [1440, 900],
        [1920, 1080],
        [2560, 1440],
        [390, 844],
      ]) {
        const context = await browser.newContext({ viewport: { width, height }, colorScheme })
        const page = await context.newPage()
        await page.goto("/login")
        await ready(page)
        // The 3D logo's intro runs 8 s; shoot its final state.
        if (width >= 900) await page.locator('[data-testid="login-hero"][data-mode="still"]').waitFor({ timeout: 15_000 })
        await page.waitForLoadState("networkidle")
        await page.waitForTimeout(800)
        await page.screenshot({ path: `.shots/login/login-${width}-${colorScheme}.png`, fullPage: width < 768 })
        await context.close()
      }
    })
  }
})
