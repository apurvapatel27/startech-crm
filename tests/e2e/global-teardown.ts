import { rmSync } from "node:fs"
import path from "node:path"

import { adminClient, cleanUp, STATE_FILE } from "./helpers"

// Deletes the test users, their leads, batches and vendors. Set E2E_KEEP=1 to inspect them.
export default async function globalTeardown() {
  if (process.env.E2E_KEEP === "1") return
  await cleanUp(adminClient())
  rmSync(STATE_FILE, { force: true })
  rmSync(path.join(__dirname, ".auth"), { recursive: true, force: true })
}
