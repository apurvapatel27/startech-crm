// Removes every Supabase API key the app no longer uses, after a key rotation:
//
//   node scripts/provision.mjs <env> --rotate-keys     new keys, deployed
//   node scripts/retire-keys.mjs <env>                  then this
//
// For the environment's project it
//   1. deletes publishable and secret keys other than the ones in .env.<env>.local,
//   2. disables the legacy anon and service_role JWT keys,
//   3. revokes the legacy HS256 JWT secret, so tokens signed with it are no longer accepted
//      (logins are signed with the project's ES256 key; anyone signed in with an HS256 token
//      has to sign in again).
// Reads SUPABASE_ACCESS_TOKEN from .env.deploy. Prints key names and IDs, never key values.

import { existsSync, readFileSync } from "node:fs"

if (existsSync(".env.deploy")) process.loadEnvFile(".env.deploy")
const target = process.argv[2]
if (!["staging", "production"].includes(target)) {
  console.error("Usage: node scripts/retire-keys.mjs staging|production")
  process.exit(1)
}
const token = process.env.SUPABASE_ACCESS_TOKEN?.trim()
if (!token) throw new Error("SUPABASE_ACCESS_TOKEN is missing from .env.deploy")

const local = Object.fromEntries(
  readFileSync(`.env.${target}.local`, "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
)
const ref = local.SUPABASE_PROJECT_REF
const inUse = new Set([local.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, local.SUPABASE_SECRET_KEY])
if (!ref || inUse.size !== 2 || [...inUse].some((k) => !k)) throw new Error(`.env.${target}.local is missing the project ref or keys`)

async function sb(method, path, body) {
  const res = await fetch(`https://api.supabase.com${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text}`)
  return text ? JSON.parse(text) : null
}

console.log(`▶ ${target} (${ref})`)
const keys = await sb("GET", `/v1/projects/${ref}/api-keys?reveal=true`)
const current = keys.filter((k) => inUse.has(k.api_key))
if (current.length !== 2) throw new Error("The keys in the local file aren't both on the project; not deleting anything.")

for (const k of keys.filter((k) => (k.type === "publishable" || k.type === "secret") && !inUse.has(k.api_key))) {
  await sb("DELETE", `/v1/projects/${ref}/api-keys/${k.id}`)
  console.log(`  Deleted ${k.type} key "${k.name}" (${k.id})`)
}

await sb("PUT", `/v1/projects/${ref}/api-keys/legacy?enabled=false`)
console.log(`  Legacy anon and service_role keys: ${(await sb("GET", `/v1/projects/${ref}/api-keys/legacy`)).enabled ? "still enabled" : "disabled"}`)

const signing = await sb("GET", `/v1/projects/${ref}/config/auth/signing-keys`)
for (const k of (signing.keys ?? signing).filter((k) => k.algorithm === "HS256" && k.status !== "revoked")) {
  if (k.status === "in_use") throw new Error("The HS256 secret is still the signing key; rotate to an asymmetric key first.")
  await sb("PATCH", `/v1/projects/${ref}/config/auth/signing-keys/${k.id}`, { status: "revoked" })
  console.log(`  Revoked the legacy HS256 JWT secret (${k.id})`)
}

const after = await sb("GET", `/v1/projects/${ref}/api-keys?reveal=false`)
console.log(`  Keys now: ${after.map((k) => `${k.name} (${k.type})`).join(", ")}`)
