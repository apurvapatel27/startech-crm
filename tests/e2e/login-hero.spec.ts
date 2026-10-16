import { expect, test, type Page } from "@playwright/test"

// The login page's 3D logo (login-hero.tsx): the intro once per browser session, then the still;
// tilt toward the cursor; and the fallbacks. The form never waits for any of it.
const hero = (page: Page) => page.getByTestId("login-hero")
const video = (page: Page) => page.getByTestId("login-hero-video")
const formReady = (page: Page) => page.locator('[data-testid="login-form"][data-hydrated="true"]').waitFor()
const skipIntro = (page: Page) => page.addInitScript(() => sessionStorage.setItem("crm.login.introPlayed", "1"))
/** The frame's tilt in degrees, from framer's inline transform. */
const tilt = (page: Page) =>
  page.locator(".login-hero-frame").evaluate((el) => {
    const t = (el as HTMLElement).style.transform
    const deg = (axis: string) => Number(new RegExp(`rotate${axis}\\((-?[\\d.]+)deg\\)`).exec(t)?.[1] ?? 0)
    return { x: deg("X"), y: deg("Y") }
  })

test.use({ storageState: { cookies: [], origins: [] } })

test("plays the intro once per browser session, then shows its last frame", async ({ page }) => {
  await page.goto("/login")
  await formReady(page)
  // The form is ready while the intro is still playing.
  await expect(hero(page)).toHaveAttribute("data-mode", "intro")
  await expect(video(page)).toBeVisible()
  await page.getByLabel("Email").fill("someone@example.com")
  await expect(hero(page)).toHaveAttribute("data-mode", "still", { timeout: 15_000 })
  await expect(video(page)).toHaveCount(0)
  await expect(page.getByTestId("login-hero-still")).toHaveCSS("opacity", "1")
  await expect(page.locator(".login-hero-bg-blue")).toHaveCSS("opacity", "1")

  await page.reload()
  await expect(hero(page)).toHaveAttribute("data-mode", "still")
  await expect(page.getByTestId("login-hero-still")).toHaveCSS("opacity", "1")
  await expect(video(page)).toHaveCount(0)
})

test("signing in ends the intro so the video stops downloading", async ({ page }) => {
  await page.goto("/login")
  await formReady(page)
  await expect(video(page)).toBeVisible()
  await page.getByRole("button", { name: /^sign in$/i }).click()
  await expect(video(page)).toHaveCount(0, { timeout: 2_000 })
  await expect(page.getByTestId("login-hero-still")).toHaveCSS("opacity", "1")
})

test("shows the still when the video can't load", async ({ page }) => {
  await page.route("**/images/login-3d/login-intro.*", (route) => route.abort())
  await page.goto("/login")
  await expect(hero(page)).toHaveAttribute("data-mode", "still", { timeout: 6_000 })
  await expect(page.getByTestId("login-hero-still")).toHaveCSS("opacity", "1")
})

test("tilts toward the cursor and eases back when it leaves", async ({ page }) => {
  await skipIntro(page)
  await page.goto("/login")
  await formReady(page)
  await expect(hero(page)).toHaveAttribute("data-mode", "still")
  // Top right of the page: the logo turns right and leans back, at most 6°.
  await page.mouse.move(1300, 100, { steps: 8 })
  await expect.poll(async () => (await tilt(page)).y).toBeGreaterThan(3)
  const { x, y } = await tilt(page)
  expect(x).toBeGreaterThan(2)
  expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThanOrEqual(6)
  await page.evaluate(() => window.dispatchEvent(new Event("blur")))
  await expect.poll(async () => Math.abs((await tilt(page)).y)).toBeLessThan(0.2)
})

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" })

  test("shows the still, with no video and no tilt", async ({ page }) => {
    await page.goto("/login")
    await expect(hero(page)).toHaveAttribute("data-mode", "still")
    await expect(video(page)).toHaveCount(0)
    await page.mouse.move(1300, 100, { steps: 8 })
    await page.waitForTimeout(500)
    expect(await tilt(page)).toEqual({ x: 0, y: 0 })
    await expect(page.locator(".login-hero-glare")).toHaveCount(0)
  })
})

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 1280, height: 800 } })

  test("plays the intro without tilt", async ({ page }) => {
    await page.goto("/login")
    await expect(hero(page)).toHaveAttribute("data-mode", "intro")
    await expect(page.locator(".login-hero-glare")).toHaveCount(0)
  })
})

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test("keeps the banner image and never loads the intro", async ({ page }) => {
    const requested: string[] = []
    page.on("request", (r) => r.url().includes("login-intro") && requested.push(r.url()))
    await page.goto("/login")
    await formReady(page)
    await expect(page.locator('img[src*="startech-login"]').first()).toBeVisible()
    await expect(hero(page)).toBeHidden()
    await expect(video(page)).toHaveCount(0)
    expect(requested).toEqual([])
  })
})
