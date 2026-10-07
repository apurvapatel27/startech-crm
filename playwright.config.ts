import { existsSync } from "node:fs"

import { defineConfig, devices } from "@playwright/test"

// Env: .env.e2e wins (point it at staging), then .env.local. See .env.example.
for (const file of [".env.e2e", ".env.local"]) if (existsSync(file)) process.loadEnvFile(file)

export default defineConfig({
  testDir: "tests/e2e",
  // Tests share seeded users and leads, so they run one at a time.
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { open: "never", outputFolder: "tests/e2e/.report" }]],
  globalSetup: "./tests/e2e/global-setup.ts",
  globalTeardown: "./tests/e2e/global-teardown.ts",
  outputDir: "tests/e2e/.results",
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    viewport: { width: 1440, height: 900 },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
})
