import { expect, test } from "@playwright/test"

import { adminClient, authFile, LEADS, signIn, state, USERS } from "./helpers"

// Deleting a user: their leads go to someone the Admin picks, the account goes, and the
// calls and audit entries they left keep their name with "(removed)".
test.describe("Removing users", () => {
  test.use({ storageState: authFile("admin") })

  test.beforeAll(async () => {
    // A call E2E Delete Me logged on their lead, so history has their name.
    const { error } = await adminClient()
      .from("calls")
      .insert({ lead_id: state().leads.delta, user_id: state().users.delete_me, outcome: "no_answer" })
    expect(error).toBeNull()
  })

  test("an Admin can't delete or deactivate their own account", async ({ page }) => {
    await page.goto("/settings/users")
    const row = page.getByTestId("users-table").locator(`tr[data-user="${USERS.admin.email}"]`)
    await row.getByRole("button", { name: `Actions for ${USERS.admin.name}` }).click()
    await expect(page.getByRole("menuitem", { name: "Edit details" })).toBeVisible()
    await expect(page.getByRole("menuitem", { name: "Delete" })).toHaveCount(0)
    await expect(page.getByRole("menuitem", { name: "Deactivate" })).toHaveCount(0)
  })

  test("delete: pick who gets the leads, then the account goes and history says (removed)", async ({ page, browser }) => {
    const target = USERS.delete_me
    const { delta } = state().leads
    await page.goto("/settings/users")
    const row = page.getByTestId("users-table").locator(`tr[data-user="${target.email}"]`)
    await row.getByRole("button", { name: `Actions for ${target.name}` }).click()
    await page.getByRole("menuitem", { name: "Delete" }).click()

    const dialog = page.getByTestId("delete-user-dialog")
    await expect(dialog.getByTestId("owned-count")).toHaveText("1 lead")
    const confirm = dialog.getByTestId("confirm-delete")
    await expect(confirm).toBeDisabled()
    await dialog.getByRole("combobox", { name: "Who gets their leads" }).click()
    await page.getByRole("option", { name: new RegExp(USERS.career_advisor.name) }).click()
    await expect(confirm).toBeEnabled()
    await confirm.click()
    await expect(page.getByText(`Deleted ${target.name}`)).toBeVisible()
    await expect(page.getByText(`1 lead moved to ${USERS.career_advisor.name}.`)).toBeVisible()
    await expect(row).toHaveCount(0)

    // Leads moved; profile kept as a tombstone; auth account gone.
    const db = adminClient()
    const { data: lead } = await db.from("leads").select("owner_id").eq("id", delta).single()
    expect(lead?.owner_id).toBe(state().users.career_advisor)
    const { data: profile } = await db.from("profiles").select("active, deleted_at, display_name").eq("id", state().users.delete_me).single()
    expect(profile?.active).toBe(false)
    expect(profile?.deleted_at).not.toBeNull()
    expect(profile?.display_name).toBe(`${target.name} (removed)`)
    const { error } = await db.auth.admin.getUserById(state().users.delete_me)
    expect(error).not.toBeNull()

    // The call they logged still names them.
    await page.goto(`/leads/${delta}`)
    await expect(page.getByTestId("lead-name")).toHaveText(LEADS.delta.full_name)
    await page.getByRole("tab", { name: /history/i }).click()
    await expect(page.getByTestId("lead-history")).toContainText(`${target.name} (removed)`)

    // The audit log has the deletion, by this Admin.
    await page.goto("/settings/activity?type=user")
    const entry = page.getByTestId("activity-table").locator(`tr[data-action="user.delete"][data-entity-id="${state().users.delete_me}"]`)
    await expect(entry).toContainText(`Deleted ${target.name}, 1 lead to ${USERS.career_advisor.name}`)
    await expect(entry).toContainText(USERS.admin.name)

    // They can't sign in.
    const other = await browser.newContext({ storageState: { cookies: [], origins: [] } })
    const p = await other.newPage()
    await signIn(p, target.email, state().password, "career_advisor")
    await expect(p.getByText(/wrong email or password/i)).toBeVisible()
    await other.close()
  })

  test("an Admin changes someone's sign-in email, and it's logged", async ({ page, browser }) => {
    const target = USERS.rename_me
    const newEmail = "e2e-renamed@example.com"
    await page.goto("/settings/users")
    const row = page.getByTestId("users-table").locator(`tr[data-user="${target.email}"]`)
    await row.getByRole("button", { name: `Actions for ${target.name}` }).click()
    await page.getByRole("menuitem", { name: "Edit details" }).click()
    await page.getByLabel("Email").fill("E2E-Renamed@Example.com")
    await expect(page.getByText("They'll sign in with the new email from now on.")).toBeVisible()
    await page.getByRole("button", { name: "Save" }).click()
    await expect(page.getByTestId("users-table").locator(`tr[data-user="${newEmail}"]`)).toBeVisible()

    // Someone else's email can't be taken.
    const renamed = page.getByTestId("users-table").locator(`tr[data-user="${newEmail}"]`)
    await renamed.getByRole("button", { name: `Actions for ${target.name}` }).click()
    await page.getByRole("menuitem", { name: "Edit details" }).click()
    await page.getByLabel("Email").fill(USERS.career_advisor.email)
    await page.getByRole("button", { name: "Save" }).click()
    await expect(page.getByText("Someone already has an account with this email.")).toBeVisible()
    await page.keyboard.press("Escape")

    await page.goto("/settings/activity?type=user")
    await expect(
      page.getByTestId("activity-table").locator(`tr[data-action="user.update"][data-entity-id="${state().users.rename_me}"]`).first(),
    ).toContainText(`Changed ${target.email}'s email to ${newEmail}`)

    // They sign in with the new email; the old one no longer works.
    const other = await browser.newContext({ storageState: { cookies: [], origins: [] } })
    const p = await other.newPage()
    await signIn(p, target.email, state().password, "lead_gen")
    await expect(p.getByText(/wrong email or password/i)).toBeVisible()
    await signIn(p, newEmail, state().password, "lead_gen")
    await p.waitForURL((url) => !url.pathname.startsWith("/login"))
    await other.close()
  })

  test("deactivate and reactivate are each logged", async ({ page }) => {
    const target = USERS.reset_me
    await page.goto("/settings/users")
    const row = page.getByTestId("users-table").locator(`tr[data-user="${target.email}"]`)
    for (const [item, status] of [
      ["Deactivate", "Deactivated"],
      ["Reactivate", "Active"],
    ] as const) {
      await row.getByRole("button", { name: `Actions for ${target.name}` }).click()
      await page.getByRole("menuitem", { name: item }).click()
      await page.getByTestId("confirm-active").click()
      await expect(row).toContainText(status)
    }

    await page.goto("/settings/activity?type=user")
    const table = page.getByTestId("activity-table")
    const id = state().users.reset_me
    await expect(table.locator(`tr[data-action="user.deactivate"][data-entity-id="${id}"]`)).toContainText(`Deactivated ${target.name}`)
    await expect(table.locator(`tr[data-action="user.reactivate"][data-entity-id="${id}"]`)).toContainText(`Reactivated ${target.name}`)
  })
})
