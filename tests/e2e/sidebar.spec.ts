import { mkdirSync, renameSync } from "node:fs"

import { expect, test, type Page } from "@playwright/test"

import { adminClient, authFile, state } from "./helpers"

// Sidebar (DESIGN.md §2, §13): collapse to a 72px rail saved per user, rail tooltips, one accent
// bar that follows the current page, the phone drawer, and reduced motion.
const savedCollapsed = async () =>
  (await adminClient().from("profiles").select("sidebar_collapsed").eq("id", state().users.sales_manager).single()).data?.sidebar_collapsed

const aside = (page: Page) => page.locator("aside#app-sidebar")
const barY = (page: Page) =>
  aside(page)
    .locator(".nav-bar")
    .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m42 || parseFloat(getComputedStyle(el).translate.split(" ")[1] ?? "0"))
const itemY = (page: Page, name: string) =>
  aside(page)
    .getByRole("link", { name, exact: true })
    .evaluate((a) => {
      const li = a.closest("li")!
      const list = li.closest("nav")!.firstElementChild!
      return li.getBoundingClientRect().top - list.getBoundingClientRect().top
    })

test.describe("Sidebar", () => {
  test.use({ storageState: authFile("sales_manager") })

  test.afterAll(async () => {
    await adminClient().from("profiles").update({ sidebar_collapsed: false }).eq("id", state().users.sales_manager)
  })

  test("collapses to a rail with tooltips, and remembers it for the user", async ({ page }) => {
    await page.goto("/dashboard")
    const toggle = page.getByTestId("sidebar-toggle")
    await expect(toggle).toHaveAccessibleName("Collapse sidebar")
    await toggle.click()
    await expect(aside(page)).toHaveAttribute("data-collapsed", "true")
    await expect(toggle).toHaveAccessibleName("Expand sidebar")
    await expect.poll(savedCollapsed).toBe(true)

    // Only the 72px rail shows, and the page sits next to it.
    await expect.poll(() => aside(page).evaluate((el) => Math.round(el.getBoundingClientRect().right))).toBe(72)
    await expect.poll(() => page.locator("main").evaluate((el) => getComputedStyle(el).paddingLeft)).toBe("72px")

    // Labels are hidden, so hovering an icon names it (hover the icon: the link's centre is clipped).
    await aside(page)
      .getByRole("link", { name: "Pipeline", exact: true })
      .hover({ position: { x: 24, y: 20 } })
    await expect(page.getByRole("tooltip")).toHaveText("Pipeline")
    // Hovering or focusing a clipped item mustn't scroll the rail sideways and hide the icons.
    await aside(page).getByRole("link", { name: "Reports", exact: true }).focus()
    expect(await aside(page).evaluate((el) => el.scrollLeft)).toBe(0)
    const icon = await aside(page).getByRole("link", { name: "Pipeline", exact: true }).locator(".nav-icon").boundingBox()
    expect(icon!.x).toBeGreaterThan(0)
    expect(icon!.x + icon!.width).toBeLessThan(72)

    // Saved on the profile: a fresh page opens collapsed.
    await page.reload()
    await expect(aside(page)).toHaveAttribute("data-collapsed", "true")
    await page.getByTestId("sidebar-toggle").click()
    await expect(aside(page)).toHaveAttribute("data-collapsed", "false")
    await expect.poll(savedCollapsed).toBe(false)
  })

  test("one accent bar slides to the current page", async ({ page }) => {
    await page.goto("/dashboard")
    await expect(aside(page).locator('[aria-current="page"]')).toHaveAccessibleName("Dashboard")
    const bar = aside(page).locator(".nav-bar")
    await expect(bar).toHaveCount(1)
    const centre = async (name: string) => (await itemY(page, name)) + (40 - 24) / 2
    await expect.poll(() => barY(page)).toBeCloseTo(await centre("Dashboard"), 0)

    await aside(page).getByRole("link", { name: "Pipeline", exact: true }).click()
    await expect(page).toHaveURL(/\/pipeline/)
    await expect(aside(page).locator('[aria-current="page"]')).toHaveAccessibleName("Pipeline")
    await expect.poll(() => barY(page)).toBeCloseTo(await centre("Pipeline"), 0)
    await expect(bar).toHaveCount(1)
  })

  test("nav items lift on hover, and stay still with reduced motion", async ({ browser }) => {
    for (const reducedMotion of ["no-preference", "reduce"] as const) {
      const context = await browser.newContext({ storageState: authFile("sales_manager"), reducedMotion })
      const page = await context.newPage()
      await page.goto("/dashboard")
      const link = aside(page).getByRole("link", { name: "Reports", exact: true })
      await link.hover()
      const lift = () => link.evaluate((el) => getComputedStyle(el).translate)
      if (reducedMotion === "reduce") {
        await page.waitForTimeout(400)
        expect(await lift()).toBe("none")
      } else {
        await expect.poll(lift).toBe("0px -2px")
      }
      await context.close()
    }
  })

  test("phones open it as a drawer that closes on a swipe left", async ({ browser }) => {
    const context = await browser.newContext({
      storageState: authFile("sales_manager"),
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    })
    const page = await context.newPage()
    await page.goto("/dashboard")
    await expect(aside(page)).toBeHidden()
    await page.getByRole("button", { name: "Open menu" }).click()
    const drawer = page.getByRole("dialog", { name: "Menu" })
    await expect(drawer.getByRole("link", { name: "Reports", exact: true })).toBeVisible()

    const touch = (type: string, x: number) =>
      drawer.dispatchEvent(type, {
        touches: type === "touchend" ? [] : [{ identifier: 1, clientX: x, clientY: 400 }],
        changedTouches: [{ identifier: 1, clientX: x, clientY: 400 }],
      })
    await touch("touchstart", 220)
    await touch("touchend", 80)
    await expect(drawer).toBeHidden()
    await context.close()
  })
})

// Review video of the sidebar in both themes: RECORD=1 npx playwright test tests/e2e/sidebar.spec.ts -g video
test.describe("Sidebar video", () => {
  test.skip(!process.env.RECORD, "Set RECORD=1 to record the sidebar video.")
  test.setTimeout(180_000)

  for (const colorScheme of ["light", "dark"] as const) {
    test(`stills ${colorScheme}`, async ({ browser }) => {
      mkdirSync(".shots/sidebar", { recursive: true })
      const shot = (page: Page, name: string, clip?: { x: number; y: number; width: number; height: number }) =>
        page.screenshot({ path: `.shots/sidebar/${name}-${colorScheme}.png`, clip, animations: "allow" })

      const desktop = await browser.newContext({ storageState: authFile("sales_manager"), colorScheme })
      const page = await desktop.newPage()
      await page.goto("/calls")
      await page.locator("main h1").waitFor()
      await aside(page).getByRole("link", { name: "Pipeline", exact: true }).hover()
      await page.waitForTimeout(500)
      await shot(page, "desktop-hover")
      await page.getByTestId("sidebar-toggle").click()
      await page.waitForTimeout(600)
      await aside(page)
        .getByRole("link", { name: "All leads", exact: true })
        .hover({ position: { x: 24, y: 20 } })
      await page.waitForTimeout(700)
      await shot(page, "desktop-rail")
      await page.getByTestId("sidebar-toggle").click()
      await desktop.close()

      const admin = await browser.newContext({ storageState: authFile("admin"), colorScheme, viewport: { width: 1440, height: 900 } })
      const guide = await admin.newPage()
      await guide.goto("/styleguide#motion")
      const motion = guide.locator("section#motion")
      await motion.waitFor()
      await motion.scrollIntoViewIfNeeded()
      await guide.waitForTimeout(400)
      await motion.screenshot({ path: `.shots/sidebar/styleguide-motion-${colorScheme}.png` })
      await admin.close()

      const phone = await browser.newContext({
        storageState: authFile("sales_manager"),
        colorScheme,
        viewport: { width: 390, height: 844 },
      })
      const mobile = await phone.newPage()
      await mobile.goto("/calls")
      await mobile.locator("main h1").waitFor()
      await shot(mobile, "phone-page")
      await mobile.getByRole("button", { name: "Open menu" }).click()
      await mobile.waitForTimeout(900)
      await shot(mobile, "phone-drawer")
      await phone.close()
    })

    test(`video ${colorScheme}`, async ({ browser }) => {
      const dir = "tests/e2e/.results/video"
      mkdirSync(".shots/video", { recursive: true })
      const desktop = await browser.newContext({
        storageState: authFile("sales_manager"),
        colorScheme,
        viewport: { width: 1280, height: 720 },
        recordVideo: { dir, size: { width: 1280, height: 720 } },
      })
      const page = await desktop.newPage()
      await page.goto("/dashboard")
      await page.locator("main h1").waitFor()
      await page.waitForTimeout(800)
      for (const name of ["Dashboard", "Pipeline", "All leads", "Reports"]) {
        await aside(page).getByRole("link", { name, exact: true }).hover()
        await page.waitForTimeout(450)
      }
      const reports = aside(page).getByRole("link", { name: "Reports", exact: true })
      const box = (await reports.boundingBox())!
      await page.mouse.move(box.x + 40, box.y + box.height / 2)
      await page.mouse.down()
      await page.waitForTimeout(250)
      await page.mouse.up()
      await page.locator("main h1", { hasText: "Reports" }).waitFor()
      await page.waitForTimeout(700)
      await aside(page).getByRole("link", { name: "Pipeline", exact: true }).click()
      await page.locator("main h1", { hasText: "Pipeline" }).waitFor()
      await page.waitForTimeout(700)
      await page.getByTestId("sidebar-toggle").click()
      await page.waitForTimeout(900)
      await aside(page)
        .getByRole("link", { name: "All leads", exact: true })
        .hover({ position: { x: 24, y: 20 } })
      await page.waitForTimeout(900)
      await page.getByTestId("sidebar-toggle").click()
      await page.waitForTimeout(1000)
      await desktop.close()
      renameSync(await page.video()!.path(), `.shots/video/sidebar-desktop-${colorScheme}.webm`)

      const phone = await browser.newContext({
        storageState: authFile("sales_manager"),
        colorScheme,
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        recordVideo: { dir, size: { width: 390, height: 844 } },
      })
      const mobile = await phone.newPage()
      await mobile.goto("/dashboard")
      await mobile.locator("main h1").waitFor()
      await mobile.waitForTimeout(600)
      await mobile.getByRole("button", { name: "Open menu" }).click()
      await mobile.waitForTimeout(1200)
      await mobile.mouse.click(370, 400)
      await mobile.waitForTimeout(800)
      await mobile.getByRole("button", { name: "Open menu" }).click()
      await mobile.waitForTimeout(1200)
      await phone.close()
      renameSync(await mobile.video()!.path(), `.shots/video/sidebar-phone-${colorScheme}.webm`)
    })
  }
})
