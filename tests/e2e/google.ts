import { createSign } from "node:crypto"

// Just enough of the Sheets API for the tests to set up and read a real sheet, with the same
// service account the CRM uses (GOOGLE_SERVICE_ACCOUNT_KEY in .env.e2e).

const API = "https://sheets.googleapis.com/v4/spreadsheets"

function key(): { client_email: string; private_key: string } {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_KEY!.trim()
  return JSON.parse(raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8"))
}

let token: string | null = null
async function auth() {
  if (token) return token
  const { client_email, private_key } = key()
  const now = Math.floor(Date.now() / 1000)
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url")
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iss: client_email, scope: "https://www.googleapis.com/auth/spreadsheets", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 })}`
  const signature = createSign("RSA-SHA256").update(unsigned).sign(private_key, "base64url")
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${signature}` }),
  })
  if (!res.ok) throw new Error(`Google token: ${res.status} ${await res.text()}`)
  token = ((await res.json()) as { access_token: string }).access_token
  return token
}

async function call(path: string, init: RequestInit = {}) {
  const res = await fetch(`${API}/${path}`, { ...init, headers: { Authorization: `Bearer ${await auth()}`, "Content-Type": "application/json" } })
  if (!res.ok) throw new Error(`Sheets ${path}: ${res.status} ${await res.text()}`)
  return res.json()
}

export const sheetIds = (url: string) => {
  const m = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/)
  if (!m) throw new Error(`Not a sheet link: ${url}`)
  const gid = url.match(/[#&?]gid=(\d+)/)
  return { spreadsheetId: m[1]!, gid: gid ? Number(gid[1]) : 0 }
}

export async function tabTitle(spreadsheetId: string, gid: number) {
  const meta = (await call(`${spreadsheetId}?fields=sheets.properties`)) as { sheets: { properties: { sheetId: number; title: string } }[] }
  const tab = meta.sheets.find((s) => s.properties.sheetId === gid) ?? meta.sheets[0]!
  return tab.properties.title
}

const range = (tab: string, a1 = "") => encodeURIComponent(`'${tab.replace(/'/g, "''")}'${a1 ? `!${a1}` : ""}`)

export const clearTab = (id: string, tab: string) => call(`${id}/values/${range(tab)}:clear`, { method: "POST" })

export const writeCells = (id: string, tab: string, a1: string, values: string[][]) =>
  call(`${id}/values/${range(tab, a1)}?valueInputOption=RAW`, { method: "PUT", body: JSON.stringify({ values }) })

export async function readTab(id: string, tab: string): Promise<string[][]> {
  const res = (await call(`${id}/values/${range(tab)}`)) as { values?: string[][] }
  return res.values ?? []
}
