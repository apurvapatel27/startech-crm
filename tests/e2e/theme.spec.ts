import { expect, test, type Browser } from "@playwright/test"

import { adminClient, authFile, state } from "./helpers"

// Theme: Light, Dark or System from the top bar, saved per user so it follows them to other browsers.
const savedTheme = async () =>
  (await adminClient().from("profiles").select("theme").eq("id", state().users.lead_gen).single()).data?.theme

async function freshBrowser(browser: Browser, colorScheme: "light" | "dark" = "light") {
  // A new context has empty localStorage, like another browser or computer.
  const context = await browser.newContext({ storageState: authFile("lead_gen"), colorScheme })
  const page = await context.newPage()
  await page.goto("/leads")
  await page.locator("main h1").first().waitFor()
  return { context, page }
}

test.describe("Theme", () => {
  test.afterAll(async () => {
    await adminClient().from("profiles").update({ theme: "system" }).eq("id", state().users.lead_gen)
  })

  test("the choice is saved to the profile and applied in another browser", async ({ browser }) => {
    const first = await freshBrowser(browser)
    const html = first.page.locator("html")
    await expect(html).not.toHaveClass(/\bdark\b/)

    await first.page.getByTestId("theme-toggle").click()
    await expect(first.page.getByTestId("theme-system")).toHaveAttribute("aria-checked", "true")
    await first.page.getByTestId("theme-dark").click()
    await expect(html).toHaveClass(/\bdark\b/)
    await expect.poll(savedTheme).toBe("dark")
    await first.context.close()

    // Another browser on a light-mode device still opens dark.
    const second = await freshBrowser(browser, "light")
    await expect(second.page.locator("html")).toHaveClass(/\bdark\b/)

    // System follows the device.
    await second.page.getByTestId("theme-toggle").click()
    await expect(second.page.getByTestId("theme-dark")).toHaveAttribute("aria-checked", "true")
    await second.page.getByTestId("theme-system").click()
    await expect(second.page.locator("html")).not.toHaveClass(/\bdark\b/)
    await expect.poll(savedTheme).toBe("system")
    await second.context.close()

    const darkDevice = await freshBrowser(browser, "dark")
    await expect(darkDevice.page.locator("html")).toHaveClass(/\bdark\b/)
    await darkDevice.context.close()
  })

  test("phones choose the theme from the overflow menu", async ({ browser }) => {
    const context = await browser.newContext({ storageState: authFile("lead_gen"), viewport: { width: 390, height: 844 } })
    const page = await context.newPage()
    await page.goto("/leads")
    await page.locator("main h1").first().waitFor()
    await page.getByRole("button", { name: "More", exact: true }).first().click()
    await page.getByTestId("theme-light").click()
    await expect.poll(savedTheme).toBe("light")
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/)
    await context.close()
  })
})
