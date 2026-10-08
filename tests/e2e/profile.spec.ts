import { expect, test, type Page } from "@playwright/test"

import { adminClient, apiAs, authFile, state, USERS } from "./helpers"

// My profile: everyone edits their own name, phone, photo and cover; role and email are read-only.
const me = USERS.profile_me

/** A PNG drawn in the page, so the test needs no fixture files. */
async function png(page: Page, width: number, height: number) {
  const dataUrl = await page.evaluate(
    ([w, h]) => {
      const c = document.createElement("canvas")
      c.width = w
      c.height = h
      const x = c.getContext("2d")!
      x.fillStyle = "#e8604c"
      x.fillRect(0, 0, w, h)
      x.fillStyle = "#0f766e"
      x.fillRect(w / 4, h / 4, w / 2, h / 2)
      return c.toDataURL("image/png")
    },
    [width, height] as const,
  )
  return Buffer.from(dataUrl.split(",")[1]!, "base64")
}

const naturalWidth = (page: Page, src: string) =>
  page.evaluate(async (url) => {
    const img = new Image()
    img.src = url
    await img.decode()
    return img.naturalWidth
  }, src)

async function profileRow() {
  const { data } = await adminClient().from("profiles").select("full_name, phone, avatar_path, cover_path").eq("id", state().users.profile_me).single()
  return data!
}

test.describe("My profile", () => {
  test.use({ storageState: authFile("profile_me") })

  test("the account menu opens My profile; role and email are read-only", async ({ page }) => {
    await page.goto("/calls")
    await page.getByRole("button", { name: "Account", exact: true }).click()
    await page.getByRole("menuitem", { name: "My profile" }).click()
    await expect(page).toHaveURL(/\/profile$/)
    await expect(page.getByTestId("profile-name")).toHaveText(me.name)
    await expect(page.getByLabel("Role")).toBeDisabled()
    await expect(page.getByLabel("Email")).toBeDisabled()
    await expect(page.getByLabel("Email")).toHaveValue(me.email)
  })

  test("name and phone save; a bad phone is refused", async ({ page }) => {
    await page.goto("/profile")
    await page.getByRole("textbox", { name: /^Phone/ }).fill("12")
    await page.getByRole("button", { name: "Save changes" }).click()
    await expect(page.locator("form").getByRole("alert")).toContainText("Enter a valid phone number")

    await page.getByLabel("Display name").fill("E2E Profile Renamed")
    await page.getByRole("textbox", { name: /^Phone/ }).fill("617 555 0199")
    await page.getByRole("button", { name: "Save changes" }).click()
    await expect(page.getByText("Profile saved")).toBeVisible()
    await expect(page.getByTestId("profile-name")).toHaveText("E2E Profile Renamed")
    expect(await profileRow()).toMatchObject({ full_name: "E2E Profile Renamed", phone: "+16175550199" })

    // Put the name back for the other tests.
    await page.getByLabel("Display name").fill(me.name)
    await page.getByRole("button", { name: "Save changes" }).click()
    await expect(page.getByTestId("profile-name")).toHaveText(me.name)
  })

  test("upload, crop and remove a photo; it shows in the top bar and to Admins", async ({ page, browser }) => {
    await page.goto("/profile")
    await page.getByTestId("avatar-file").setInputFiles({ name: "me.png", mimeType: "image/png", buffer: await png(page, 800, 600) })
    await expect(page.getByTestId("picture-cropper")).toBeVisible()
    await page.getByTestId("save-picture").click()
    await expect(page.getByText("Photo updated")).toBeVisible()
    await expect(page.getByTestId("picture-cropper")).toBeHidden()

    const { avatar_path } = await profileRow()
    expect(avatar_path).toMatch(new RegExp(`^${state().users.profile_me}/avatar-\\d+\\.(webp|jpg)$`))

    // Shown in the shell on every page, resized to 400px.
    await page.goto("/calls")
    const img = page.locator(`img[src*="${avatar_path}"]`).first()
    await expect(img).toBeVisible()
    expect(await naturalWidth(page, (await img.getAttribute("src"))!)).toBe(400)

    // An Admin sees it in Settings > Users.
    const adminCtx = await browser.newContext({ storageState: authFile("admin") })
    const adminPage = await adminCtx.newPage()
    await adminPage.goto("/settings/users")
    await expect(adminPage.getByTestId("users-table").locator(`tr[data-user="${me.email}"] img[src*="${avatar_path}"]`)).toBeVisible()
    await adminCtx.close()

    await page.goto("/profile")
    await page.getByRole("button", { name: "Change photo" }).click()
    await page.getByRole("menuitem", { name: "Remove photo" }).click()
    await expect(page.getByText("Photo removed")).toBeVisible()
    expect((await profileRow()).avatar_path).toBeNull()
    const { data: files } = await adminClient().storage.from("profile-images").list(state().users.profile_me)
    expect(files ?? []).toHaveLength(0)
  })

  test("upload and remove a cover image, resized to 1600px", async ({ page }) => {
    await page.goto("/profile")
    await page.getByTestId("cover-file").setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: await png(page, 2400, 800) })
    await page.getByTestId("save-picture").click()
    await expect(page.getByText("Cover image updated")).toBeVisible()
    const cover = page.getByTestId("cover-image")
    await expect(cover).toBeVisible()
    expect(await naturalWidth(page, (await cover.getAttribute("src"))!)).toBe(1600)

    await page.getByRole("button", { name: "Change cover image" }).click()
    await page.getByRole("menuitem", { name: "Remove cover image" }).click()
    await expect(page.getByText("Cover image removed")).toBeVisible({ timeout: 30_000 })
    await expect(cover).toHaveCount(0)
  })

  test("wrong file types and files over 5 MB are refused", async ({ page }) => {
    await page.goto("/profile")
    await page.getByTestId("avatar-file").setInputFiles({ name: "me.gif", mimeType: "image/gif", buffer: Buffer.from("GIF89a") })
    await expect(page.getByText("Use a JPG, PNG or WebP image.")).toBeVisible()
    await page.getByTestId("avatar-file").setInputFiles({ name: "big.png", mimeType: "image/png", buffer: Buffer.alloc(5 * 1024 * 1024 + 1) })
    await expect(page.getByText(/over 5 MB/)).toBeVisible()
    await expect(page.getByTestId("picture-cropper")).toHaveCount(0)
  })

  test("Storage refuses other people's folders and other file types", async () => {
    const api = await apiAs("profile_me")
    const other = state().users.career_advisor
    const blob = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: "image/png" })
    const theirs = await api.storage.from("profile-images").upload(`${other}/avatar-1700000000000.png`, blob, { contentType: "image/png" })
    expect(theirs.error).not.toBeNull()
    const gif = await api.storage
      .from("profile-images")
      .upload(`${state().users.profile_me}/avatar-1700000000000.gif`, new Blob(["GIF89a"], { type: "image/gif" }), { contentType: "image/gif" })
    expect(gif.error).not.toBeNull()
    // And the profile can't point at someone else's file, or change its own role.
    const point = await api.from("profiles").update({ avatar_path: `${other}/avatar-1.webp` }).eq("id", state().users.profile_me)
    expect(point.error).not.toBeNull()
    const promote = await api.from("profiles").update({ role: "admin" }).eq("id", state().users.profile_me)
    expect(promote.error?.message).toContain("You can only change your name, phone and pictures.")
  })
})
