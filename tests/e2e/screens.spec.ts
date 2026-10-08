import { test, type Page } from "@playwright/test";

import { adminClient, authFile, state, USERS, type TestRole } from "./helpers";

/** A connected sheet with a few runs, straight in the database (no Google needed to look at it). */
async function seedSheetSync() {
  const db = adminClient();
  const vendor =
    (
      await db
        .from("vendors")
        .select("id")
        .eq("name", "E2E Sheet Vendor")
        .maybeSingle()
    ).data ??
    (
      await db
        .from("vendors")
        .insert({ name: "E2E Sheet Vendor" })
        .select("id")
        .single()
    ).data;
  const { data: sync, error } = await db
    .from("sheet_syncs")
    .upsert(
      {
        spreadsheet_id: "1E2EshotsE2EshotsE2EshotsE2Eshots",
        spreadsheet_title: "Spring leads 2026",
        sheet_id: 0,
        sheet_title: "Leads",
        mapping: { full_name: "Name", phone: "Phone", email: "Email" },
        vendor_id: vendor!.id,
        list_name: "E2E Sheet List",
        last_synced_at: new Date(Date.now() - 4 * 60_000).toISOString(),
        last_status: "partial",
      },
      { onConflict: "spreadsheet_id,sheet_id" },
    )
    .select("id")
    .single();
  if (error) throw error;
  const { count } = await db
    .from("sheet_sync_runs")
    .select("id", { count: "exact", head: true })
    .eq("sync_id", sync!.id);
  if (count) return;
  const at = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
  const runs = await db.from("sheet_sync_runs").insert(
    [
      {
        sync_id: sync!.id,
        trigger: "setup",
        started_at: at(34),
        finished_at: at(34),
        status: "ok",
        rows_added: 212,
        rows_matched: 6,
        rows_skipped: 3,
      },
      {
        sync_id: sync!.id,
        trigger: "schedule",
        started_at: at(24),
        finished_at: at(24),
        status: "ok",
        rows_added: 2,
        rows_updated: 5,
      },
      {
        sync_id: sync!.id,
        trigger: "schedule",
        started_at: at(14),
        finished_at: at(14),
        status: "ok",
      },
      {
        sync_id: sync!.id,
        trigger: "schedule",
        started_at: at(4),
        finished_at: at(4),
        status: "partial",
        rows_added: 1,
        rows_updated: 3,
        rows_skipped: 2,
        rows_errors: 1,
        messages: [
          { line: 41, kind: "skipped", message: "Same contact as row 12" },
          { line: 57, kind: "skipped", message: "No phone or email" },
          {
            line: 63,
            kind: "error",
            message: `Phone "555-01" isn't a valid number`,
          },
        ],
      },
    ],
    { defaultToNull: false },
  );
  if (runs.error) throw runs.error;
}

// Screenshots for visual review, not assertions: `SHOTS=1 npx playwright test screens`.
// Each screen at 1440px light and 390px dark, saved to .shots/ (git-ignored).
const SCREENS: {
  name: string;
  role: TestRole;
  path: () => string;
  seed?: () => Promise<void>;
  prepare?: (page: Page) => Promise<void>;
}[] = [
  {
    name: "integrations",
    role: "admin",
    path: () => "/settings/integrations",
    seed: seedSheetSync,
  },
  {
    name: "integrations-run",
    role: "admin",
    path: () => "/settings/integrations",
    seed: seedSheetSync,
    prepare: async (page) => {
      await page
        .getByTestId("run-open")
        .filter({ visible: true })
        .first()
        .click();
      await page.getByTestId("run-details").waitFor();
    },
  },
  { name: "leads", role: "sales_manager", path: () => "/leads?q=E2E%20Lead" },
  {
    name: "lead-drawer",
    role: "sales_manager",
    path: () => `/leads/${state().leads.bravo}`,
  },
  { name: "calls", role: "sales_manager", path: () => "/calls" },
  {
    name: "users-delete",
    role: "admin",
    path: () => "/settings/users",
    prepare: async (page) => {
      await page
        .getByRole("button", { name: `Actions for ${USERS.delete_me.name}` })
        .first()
        .click();
      await page.getByRole("menuitem", { name: "Delete" }).click();
      await page.getByTestId("owned-count").waitFor();
    },
  },
  { name: "activity", role: "admin", path: () => "/settings/activity" },
  {
    name: "users-edit",
    role: "admin",
    path: () => "/settings/users",
    prepare: async (page) => {
      await page
        .getByRole("button", { name: `Actions for ${USERS.reset_me.name}` })
        .first()
        .click();
      await page.getByRole("menuitem", { name: "Edit details" }).click();
      await page.getByLabel("Email").waitFor();
    },
  },
  { name: "profile", role: "profile_me", path: () => "/profile" },
  {
    name: "profile-crop",
    role: "profile_me",
    path: () => "/profile",
    prepare: async (page) => {
      const dataUrl = await page.evaluate(() => {
        const c = document.createElement("canvas");
        c.width = 900;
        c.height = 600;
        const x = c.getContext("2d")!;
        x.fillStyle = "#1d6f6a";
        x.fillRect(0, 0, 900, 600);
        x.fillStyle = "#e8604c";
        x.beginPath();
        x.arc(450, 300, 180, 0, Math.PI * 2);
        x.fill();
        return c.toDataURL("image/png");
      });
      await page
        .getByTestId("avatar-file")
        .setInputFiles({
          name: "me.png",
          mimeType: "image/png",
          buffer: Buffer.from(dataUrl.split(",")[1]!, "base64"),
        });
      await page.getByTestId("picture-cropper").waitFor();
    },
  },
];

test.describe("Screenshots", () => {
  test.skip(!process.env.SHOTS, "Set SHOTS=1 to take screenshots");

  for (const screen of SCREENS) {
    for (const [mode, width, height] of [
      ["light", 1440, 900],
      ["dark", 390, 844],
    ] as const) {
      test(`${screen.name} ${width} ${mode}`, async ({ browser }) => {
        const context = await browser.newContext({
          storageState: authFile(screen.role),
          viewport: { width, height },
          colorScheme: mode,
        });
        const page = await context.newPage();
        await screen.seed?.();
        await page.goto(screen.path());
        await page.waitForLoadState("domcontentloaded");
        await page
          .locator("main h1, [data-testid=lead-name]")
          .first()
          .waitFor();
        await screen.prepare?.(page);
        await page.waitForTimeout(600);
        await page.screenshot({
          path: `.shots/${screen.name}-${width}-${mode}.png`,
          fullPage: width < 800,
        });
        await context.close();
      });
    }
  }
});
