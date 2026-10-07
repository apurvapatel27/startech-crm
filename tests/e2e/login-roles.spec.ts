import { expect, test } from "@playwright/test"

import { pickRole, signIn, state, USERS } from "./helpers"

// The role cards on the login page only say who you mean to sign in as; the server checks
// that against the account's real role and never grants one.
test.describe("Login role picker", () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test("shows the four roles, each with what it does", async ({ page }) => {
    await page.goto("/login")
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

  test("asks for a role before signing in", async ({ page }) => {
    await page.goto("/login")
    await page.locator('[data-testid="login-form"][data-hydrated="true"]').waitFor()
    await page.locator("#email").fill(USERS.career_advisor.email)
    await page.locator("#password").fill(state().password)
    await page.getByRole("button", { name: /^sign in$/i }).click()
    await expect(page.getByText("Choose your role first.")).toBeVisible()
    await expect(page).toHaveURL(/\/login/)
  })

  test("a role that isn't the account's is refused, with the real one named", async ({ page }) => {
    await signIn(page, USERS.career_advisor.email, state().password, "admin")
    await expect(page.getByText("This account is a Career Advisor account. Choose Career Advisor to sign in.")).toBeVisible()
    await expect(page).toHaveURL(/\/login/)
    // No session was left behind: the app still sends us to sign in.
    await page.goto("/settings/users")
    await expect(page).toHaveURL(/\/login/)

    await signIn(page, USERS.lead_gen.email, state().password, "sales_manager")
    await expect(page.getByText("This account is a Lead Specialist account. Choose Lead Specialist to sign in.")).toBeVisible()

    await signIn(page, USERS.sales_manager.email, state().password, "career_advisor")
    await expect(page.getByText("This account is a Sales Manager account. Choose Sales Manager to sign in.")).toBeVisible()

    await signIn(page, USERS.admin.email, state().password, "lead_gen")
    await expect(page.getByText("This account is an Admin account. Choose Admin to sign in.")).toBeVisible()
  })

  test("the right role signs in, and the device remembers it", async ({ page }) => {
    await signIn(page, USERS.career_advisor.email, state().password, "career_advisor")
    await expect(page).toHaveURL(/\/calls/)

    await page.context().clearCookies()
    await page.goto("/login")
    await page.locator('[data-testid="login-form"][data-hydrated="true"]').waitFor()
    await expect(page.getByRole("radio", { name: /^Career Advisor/ })).toBeChecked()

    await pickRole(page, "lead_gen")
    await page.reload()
    await page.locator('[data-testid="login-form"][data-hydrated="true"]').waitFor()
    await expect(page.getByRole("radio", { name: /^Lead Specialist/ })).toBeChecked()
  })
})
