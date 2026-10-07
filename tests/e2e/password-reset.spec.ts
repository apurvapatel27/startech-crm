import { expect, test } from "@playwright/test"

import { adminClient, signIn, USERS } from "./helpers"

// The reset email's link, generated the same way (implicit flow, session in the URL fragment).
// Opened in a fresh browser with no cookies, like someone reading the email on another device.
test.describe("Password reset link", () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test("works in a browser that didn't ask for it, and only once", async ({ page, browser, baseURL }) => {
    const user = USERS.reset_me
    const { data, error } = await adminClient().auth.admin.generateLink({
      type: "recovery",
      email: user.email,
      options: { redirectTo: `${baseURL}/reset-password` },
    })
    expect(error).toBeNull()
    const link = data.properties!.action_link

    await page.goto(link)
    await expect(page).toHaveURL(/\/set-password$/)
    await expect(page.getByRole("heading", { name: "Change your password" })).toBeVisible()

    const newPassword = `Reset-${Date.now()}-x9`
    await page.locator("#password").fill(newPassword)
    await page.locator("#confirm").fill(newPassword)
    await page.getByRole("button", { name: "Save password" }).click()
    await expect(page).toHaveURL(/\/calls/)

    // The new password signs in.
    const other = await browser.newContext({ storageState: { cookies: [], origins: [] } })
    const p = await other.newPage()
    await signIn(p, user.email, newPassword)
    await expect(p).toHaveURL(/\/calls/)

    // The same link can't be used twice.
    const again = await other.newPage()
    await other.clearCookies()
    await again.goto(link)
    await expect(again.getByTestId("reset-failed")).toBeVisible()
    await expect(again.getByText(/expired or was already used/i)).toBeVisible()
    await other.close()
  })
})
