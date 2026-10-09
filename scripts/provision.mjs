// One-shot setup of the staging and production environments on free plans.
//
//   node scripts/provision.mjs [staging|production|all] [--rotate-keys | --rotate-secrets]   (default: all)
//
// --rotate-secrets makes new app secrets (sheet sync, generated Zoom webhook secret) and deploys.
// --rotate-keys also creates new Supabase publishable and secret keys and new app secrets (sheet sync,
// generated Zoom webhook secret) and deploys with them. The old keys keep working until
// scripts/retire-keys.mjs removes them, so the switch has no downtime.
//
// Reads .env.deploy (never committed):
//   SUPABASE_ACCESS_TOKEN  supabase.com/dashboard/account/tokens
//   VERCEL_TOKEN           vercel.com/account/tokens
//   ADMIN_EMAIL            the first Admin's email
//   SUPABASE_ORG_ID        optional; defaults to your first Supabase organization
//   GOOGLE_SERVICE_ACCOUNT_KEY_FILE  optional; path to the Google service account's JSON key
//                          (Settings > Integrations > Google Sheets needs it)
//   ZOOM_WEBHOOK_SECRET_TOKEN  optional; the Zoom Marketplace app's Secret Token (generated if
//                          missing, then replaced once the app exists)
//   ZOOM_ACCOUNT_ID, ZOOM_CLIENT_ID, ZOOM_CLIENT_SECRET  optional; the Zoom Server-to-Server
//                          OAuth app (names CRM users on webhook calls, plays webhook recordings)
//   NEXT_PUBLIC_ZOOM_CALLER_ID  optional; the Zoom Phone number calls show
//
// For each environment it:
//   1. creates (or reuses) a Supabase project and reads its API keys
//   2. applies supabase/migrations through the Management API
//   3. creates (or reuses) a Vercel project, sets its env vars and deploys to production
//   4. configures Supabase Auth: no sign-up, site URL, redirect URLs, recovery email
//   5. creates the first Admin with a generated temporary password
//   6. schedules the Google Sheet sync every 10 minutes with pg_cron + pg_net (Vercel Hobby
//      cron runs only daily); the route's secret and URL are kept in Supabase Vault
// Results (keys, URLs, the Admin password) are written to .env.<env>.local, which is ignored by git.

import { execFileSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"

import pg from "pg"

if (existsSync(".env.deploy")) process.loadEnvFile(".env.deploy")

const ENVS = {
  staging: { supabase: "startech-crm-staging", vercel: "startech-crm-staging" },
  production: { supabase: "startech-crm", vercel: "startech-crm" },
}

const ROTATE = process.argv.includes("--rotate-keys")
const ROTATE_SECRETS = ROTATE || process.argv.includes("--rotate-secrets")
const which = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "all"
const targets = which === "all" ? ["staging", "production"] : [which]
if (!targets.every((t) => t in ENVS)) {
  console.error("Usage: node scripts/provision.mjs [staging|production|all]")
  process.exit(1)
}

const need = (name) => {
  const v = process.env[name]?.trim()
  if (!v) {
    console.error(`✗ ${name} is missing from .env.deploy`)
    process.exit(1)
  }
  return v
}
const SB_TOKEN = need("SUPABASE_ACCESS_TOKEN")
const VC_TOKEN = need("VERCEL_TOKEN")
const ADMIN_EMAIL = need("ADMIN_EMAIL").toLowerCase()
const REGION = process.env.SUPABASE_REGION || "us-east-1"

const GOOGLE_KEY_FILE = process.env.GOOGLE_SERVICE_ACCOUNT_KEY_FILE?.trim()
if (GOOGLE_KEY_FILE && !existsSync(GOOGLE_KEY_FILE)) {
  console.error(`✗ GOOGLE_SERVICE_ACCOUNT_KEY_FILE points to ${GOOGLE_KEY_FILE}, which doesn't exist`)
  process.exit(1)
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const secret = (n = 18) => randomBytes(n).toString("base64url")
const log = (msg) => console.log(`  ${msg}`)

async function api(base, token, method, path, body) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await res.text()
    if (res.ok) return text ? JSON.parse(text) : null
    if ((res.status === 429 || res.status >= 500) && attempt < 6) {
      await sleep(attempt * 3000)
      continue
    }
    const err = new Error(`${method} ${path} → ${res.status} ${text}`)
    err.status = res.status
    throw err
  }
}
const sb = (method, path, body) => api("https://api.supabase.com", SB_TOKEN, method, path, body)
const vc = (method, path, body) => api("https://api.vercel.com", VC_TOKEN, method, path, body)

/** Reads an existing .env.<env>.local so reruns keep the same passwords. */
function readLocal(file) {
  if (!existsSync(file)) return {}
  return Object.fromEntries(
    readFileSync(file, "utf8")
      .split(/\r?\n/)
      .filter((l) => /^[A-Z_]+=/.test(l))
      .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
  )
}

// ─── Supabase ──────────────────────────────────────────────────────────────────

async function supabaseProject(name, saved) {
  const projects = await sb("GET", "/v1/projects")
  let project = projects.find((p) => p.name === name)
  let dbPass = saved.SUPABASE_DB_PASSWORD
  if (project) {
    log(`Supabase project ${name} exists (${project.id})`)
  } else {
    const orgs = await sb("GET", "/v1/organizations")
    const org = process.env.SUPABASE_ORG_ID ? orgs.find((o) => o.id === process.env.SUPABASE_ORG_ID) : orgs[0]
    if (!org) throw new Error("No Supabase organization found for this token.")
    dbPass = secret(24)
    try {
      project = await sb("POST", "/v1/projects", { name, organization_id: org.id, region: REGION, db_pass: dbPass })
    } catch (e) {
      if (/limit|maximum|free/i.test(e.message)) {
        throw new Error(`Supabase refused a new project (${e.message}). The Free plan allows 2 active projects per organization; pause or delete an unused one and rerun.`)
      }
      throw e
    }
    log(`Created Supabase project ${name} (${project.id}) in ${REGION}`)
  }
  const ref = project.id
  for (let i = 0; ; i++) {
    const p = await sb("GET", `/v1/projects/${ref}`)
    if (p.status === "ACTIVE_HEALTHY") break
    if (i === 0) log(`Waiting for the database to start (status ${p.status})…`)
    if (i > 100) throw new Error(`Project ${ref} did not become healthy (status ${p.status}).`)
    await sleep(6000)
  }

  // The newest key of each type is the one in use (older ones wait for retire-keys.mjs).
  let keys = await sb("GET", `/v1/projects/${ref}/api-keys?reveal=true`)
  const newest = (type) => keys.filter((k) => k.type === type).sort((a, b) => (b.inserted_at ?? "").localeCompare(a.inserted_at ?? ""))[0]
  let publishable = ROTATE ? null : newest("publishable")
  let secretKey = ROTATE ? null : newest("secret")
  const stamp = new Date().toISOString().slice(0, 10).replaceAll("-", "")
  if (!publishable) publishable = await sb("POST", `/v1/projects/${ref}/api-keys?reveal=true`, { type: "publishable", name: `app_${stamp}` })
  if (!secretKey) secretKey = await sb("POST", `/v1/projects/${ref}/api-keys?reveal=true`, { type: "secret", name: `server_${stamp}` })
  if (!secretKey.api_key || secretKey.api_key.includes("·")) {
    keys = await sb("GET", `/v1/projects/${ref}/api-keys?reveal=true`)
    secretKey = keys.find((k) => k.id === secretKey.id)
  }
  if (ROTATE) log("Created new publishable and secret keys")
  return { ref, url: `https://${ref}.supabase.co`, publishable: publishable.api_key, secret: secretKey.api_key, dbPass }
}

// With the database password saved, SQL goes straight to Postgres (through Supabase's pooler);
// an access token limited to reading the database can still deploy. Otherwise it goes through
// the Management API.
const DB_URL = {}
async function connectDatabase(env) {
  if (!env.dbPass) return
  const [pooler] = [await sb("GET", `/v1/projects/${env.ref}/config/database/pooler`)].flat()
  if (!pooler?.db_host) return
  DB_URL[env.ref] = `postgresql://postgres.${env.ref}:${encodeURIComponent(env.dbPass)}@${pooler.db_host}:5432/postgres`
  log(`Database: direct connection through ${pooler.db_host}`)
}

function migrate(ref) {
  const url = DB_URL[ref]
  execFileSync(process.execPath, url ? ["scripts/db-migrate.mjs"] : ["scripts/db-migrate.mjs", "--api", ref], {
    stdio: "inherit",
    env: { ...process.env, SUPABASE_ACCESS_TOKEN: SB_TOKEN, ...(url ? { DATABASE_URL: url } : {}) },
  })
}

async function configureAuth(ref, siteUrl) {
  const base = {
    disable_signup: true,
    site_url: siteUrl,
    uri_allow_list: `${siteUrl}/**,http://localhost:3000/**`,
    password_min_length: 10,
    mailer_otp_exp: 3600,
    security_update_password_require_reauthentication: false,
  }
  try {
    await sb("PATCH", `/v1/projects/${ref}/config/auth`, base)
  } catch (e) {
    if (e.status !== 403) throw e
    log("Auth: this access token can't change Auth settings; kept the ones set before")
    return
  }
  log("Auth: public sign-up off, site URL and redirect URLs set")
  try {
    await sb("PATCH", `/v1/projects/${ref}/config/auth`, {
      mailer_subjects_recovery: "Reset your StarTech CRM password",
      mailer_templates_recovery_content: [
        "<h2>Reset your password</h2>",
        "<p>Someone asked to reset the password for your StarTech CRM account. If it was you, choose a new password:</p>",
        '<p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/set-password">Choose a new password</a></p>',
        "<p>The link works once and expires in an hour. If you didn't ask for this, ignore this email.</p>",
      ].join("\n"),
    })
    log("Auth: password-reset email template set")
  } catch (e) {
    log(`Auth: kept Supabase's default reset email (${e.status}); the app handles both link styles`)
  }
}

async function sql(ref, query) {
  if (!DB_URL[ref]) return sb("POST", `/v1/projects/${ref}/database/query`, { query })
  const client = new pg.Client({ connectionString: DB_URL[ref], ssl: { rejectUnauthorized: false } })
  await client.connect()
  try {
    const res = await client.query(query)
    return (Array.isArray(res) ? res.at(-1) : res).rows
  } finally {
    await client.end()
  }
}
const literal = (v) => `'${String(v).replace(/'/g, "''")}'`

/** Supabase calls the sheet-sync route every 10 minutes. */
async function scheduleSheetSync(ref, siteUrl, syncSecret) {
  await sql(ref, "create extension if not exists pg_cron; create extension if not exists pg_net with schema extensions;")
  const vault = Object.entries({ sheet_sync_url: `${siteUrl}/api/sheets/sync`, sheet_sync_secret: syncSecret })
    .map(
      ([name, value]) => `
      do $$ begin
        if exists (select 1 from vault.secrets where name = ${literal(name)}) then
          perform vault.update_secret((select id from vault.secrets where name = ${literal(name)}), ${literal(value)});
        else
          perform vault.create_secret(${literal(value)}, ${literal(name)});
        end if;
      end $$;`,
    )
    .join("\n")
  await sql(ref, vault)
  await sql(
    ref,
    `select cron.schedule('sheet-sync', '*/10 * * * *', $job$
      select net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name = 'sheet_sync_url'),
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'sheet_sync_secret')),
        body := '{}'::jsonb,
        timeout_milliseconds := 55000
      )
    $job$);`,
  )
  log("Sheet sync scheduled every 10 minutes (pg_cron + pg_net)")
}

async function seedAdmin(env, adminPassword) {
  execFileSync(process.execPath, ["scripts/seed-admin.mjs"], {
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: env.url,
      SUPABASE_SECRET_KEY: env.secret,
      ADMIN_EMAIL,
      ADMIN_PASSWORD: adminPassword,
      ADMIN_NAME: process.env.ADMIN_NAME || "Admin",
    },
  })
}

// ─── Vercel ────────────────────────────────────────────────────────────────────

async function vercelProject(name) {
  try {
    const p = await vc("GET", `/v9/projects/${name}`)
    log(`Vercel project ${name} exists`)
    return p
  } catch (e) {
    if (e.status !== 404) throw e
  }
  const p = await vc("POST", "/v11/projects", { name, framework: "nextjs", buildCommand: "npm run build" })
  log(`Created Vercel project ${name}`)
  return p
}

async function setVercelEnv(project, vars) {
  const body = Object.entries(vars).map(([key, value]) => ({
    key,
    value,
    type: key.startsWith("NEXT_PUBLIC_") ? "plain" : "sensitive",
    target: ["production"],
  }))
  await vc("POST", `/v10/projects/${project.id}/env?upsert=true`, body)
  log(`Vercel env vars set: ${Object.keys(vars).join(", ")}`)
}

function deploy(project) {
  log("Deploying to Vercel (build runs on Vercel, takes a few minutes)…")
  const out = execFileSync("npx", ["-y", "vercel@latest", "deploy", "--prod", "--yes", "--token", VC_TOKEN], {
    encoding: "utf8",
    shell: process.platform === "win32",
    env: { ...process.env, VERCEL_ORG_ID: project.accountId, VERCEL_PROJECT_ID: project.id, VERCEL_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "pipe", "inherit"],
  })
  return out.trim().split(/\s+/).find((s) => s.startsWith("https://"))
}

async function productionUrl(project, fallback) {
  const { domains } = await vc("GET", `/v9/projects/${project.id}/domains`)
  const vercelApp = (domains ?? []).map((d) => d.name).filter((n) => n.endsWith(".vercel.app")).sort((a, b) => a.length - b.length)[0]
  return vercelApp ? `https://${vercelApp}` : fallback
}

// ─── Run ───────────────────────────────────────────────────────────────────────

const summary = []
for (const target of targets) {
  const names = ENVS[target]
  const file = `.env.${target}.local`
  const saved = readLocal(file)
  console.log(`\n▶ ${target}`)

  const env = await supabaseProject(names.supabase, saved)
  await connectDatabase(env)
  migrate(env.ref)

  const syncSecret = (!ROTATE_SECRETS && saved.SHEET_SYNC_SECRET) || secret(32)
  const googleKey = GOOGLE_KEY_FILE ? Buffer.from(readFileSync(GOOGLE_KEY_FILE, "utf8").trim()).toString("base64") : saved.GOOGLE_SERVICE_ACCOUNT_KEY
  // Zoom: .env.deploy wins, then what this environment had. The webhook secret is generated
  // until the Marketplace app's Secret Token is put in .env.deploy.
  const zoom = Object.fromEntries(
    ["ZOOM_WEBHOOK_SECRET_TOKEN", "ZOOM_ACCOUNT_ID", "ZOOM_CLIENT_ID", "ZOOM_CLIENT_SECRET", "NEXT_PUBLIC_ZOOM_CALLER_ID"]
      .map((k) => [k, process.env[k]?.trim() || (ROTATE_SECRETS && k === "ZOOM_WEBHOOK_SECRET_TOKEN" ? undefined : saved[k])])
      .filter(([, v]) => v),
  )
  zoom.ZOOM_WEBHOOK_SECRET_TOKEN ??= secret(24)
  const project = await vercelProject(names.vercel)
  await setVercelEnv(project, {
    NEXT_PUBLIC_SUPABASE_URL: env.url,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: env.publishable,
    SUPABASE_SECRET_KEY: env.secret,
    SHEET_SYNC_SECRET: syncSecret,
    ...(googleKey ? { GOOGLE_SERVICE_ACCOUNT_KEY: googleKey } : {}),
    ...zoom,
  })
  const deployment = deploy(project)
  const siteUrl = await productionUrl(project, deployment)
  log(`Live at ${siteUrl}`)

  await configureAuth(env.ref, siteUrl)
  await scheduleSheetSync(env.ref, siteUrl, syncSecret)

  const adminPassword = saved.ADMIN_PASSWORD || `${secret(9)}7a`
  await seedAdmin(env, adminPassword)

  writeFileSync(
    file,
    [
      `# ${target}: written by scripts/provision.mjs. Secrets; never commit.`,
      `SUPABASE_PROJECT_REF=${env.ref}`,
      `SUPABASE_DB_PASSWORD=${env.dbPass ?? ""}`,
      `NEXT_PUBLIC_SUPABASE_URL=${env.url}`,
      `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${env.publishable}`,
      `SUPABASE_SECRET_KEY=${env.secret}`,
      `NEXT_PUBLIC_SITE_URL=${siteUrl}`,
      `E2E_BASE_URL=${siteUrl}`,
      `ADMIN_EMAIL=${ADMIN_EMAIL}`,
      `ADMIN_PASSWORD=${adminPassword}`,
      `SHEET_SYNC_SECRET=${syncSecret}`,
      ...(googleKey ? [`GOOGLE_SERVICE_ACCOUNT_KEY=${googleKey}`] : []),
      ...Object.entries(zoom).map(([k, v]) => `${k}=${v}`),
      "",
    ].join("\n"),
  )
  summary.push({ target, siteUrl, ref: env.ref, file })
}

console.log("\n✓ Done")
for (const s of summary) console.log(`  ${s.target.padEnd(10)} ${s.siteUrl}  (Supabase ${s.ref}, details in ${s.file})`)
