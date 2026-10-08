import "server-only"

import { createSign } from "node:crypto"

// Google Sheets API v4 with a service account (free). The key is the JSON file Google gives
// you, stored in GOOGLE_SERVICE_ACCOUNT_KEY (the JSON itself, or base64 of it). People share
// their sheet with the service account's email as Editor; no Google sign-in in the CRM.

const API = "https://sheets.googleapis.com/v4/spreadsheets"
const SCOPE = "https://www.googleapis.com/auth/spreadsheets"

type ServiceAccount = { client_email: string; private_key: string; token_uri?: string }

export class SheetsError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
  }
}

function serviceAccount(): ServiceAccount | null {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_KEY?.trim()
  if (!raw) return null
  try {
    const json = raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8")
    const key = JSON.parse(json) as ServiceAccount
    return key.client_email && key.private_key ? key : null
  } catch {
    return null
  }
}

/** The email people share their sheet with, or null when no key is set up. */
export function serviceAccountEmail() {
  return serviceAccount()?.client_email ?? null
}

/** Spreadsheet ID and tab (gid) from a pasted link, or a bare ID. */
export function parseSpreadsheetUrl(input: string): { spreadsheetId: string; gid: number | null } | null {
  const s = input.trim()
  const fromUrl = s.match(/\/spreadsheets\/d\/([A-Za-z0-9_-]{20,100})/)
  const id = fromUrl?.[1] ?? (/^[A-Za-z0-9_-]{20,100}$/.test(s) ? s : null)
  if (!id) return null
  const gid = s.match(/[#?&]gid=(\d+)/)?.[1]
  return { spreadsheetId: id, gid: gid ? Number(gid) : null }
}

const b64url = (s: string | Buffer) => Buffer.from(s).toString("base64url")

let cached: { token: string; expires: number } | null = null

async function accessToken(): Promise<string> {
  if (cached && cached.expires > Date.now() + 60_000) return cached.token
  const key = serviceAccount()
  if (!key) throw new SheetsError("Google Sheets isn't set up yet: the service account key is missing.")
  const now = Math.floor(Date.now() / 1000)
  const tokenUri = key.token_uri || "https://oauth2.googleapis.com/token"
  const unsigned = `${b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64url(
    JSON.stringify({ iss: key.client_email, scope: SCOPE, aud: tokenUri, iat: now, exp: now + 3600 }),
  )}`
  const signature = createSign("RSA-SHA256").update(unsigned).sign(key.private_key)
  const res = await fetch(tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${b64url(signature)}` }),
    cache: "no-store",
  })
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error_description?: string }
  if (!res.ok || !body.access_token) {
    throw new SheetsError(`Google didn't accept the service account key${body.error_description ? `: ${body.error_description}` : "."}`, res.status)
  }
  cached = { token: body.access_token, expires: Date.now() + (body.expires_in ?? 3600) * 1000 }
  return cached.token
}

async function call<T>(path: string, init: RequestInit & { op: "read" | "write" }): Promise<T> {
  const email = serviceAccountEmail()
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${API}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json", ...init.headers },
      cache: "no-store",
    })
    if (res.ok) return (await res.json()) as T
    if ((res.status === 429 || res.status >= 500) && attempt < 3) {
      await new Promise((r) => setTimeout(r, attempt * 1500))
      continue
    }
    const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } }
    const detail = body.error?.message ?? ""
    if (res.status === 403) {
      throw new SheetsError(
        init.op === "write"
          ? `The CRM can read this sheet but not write to it. Share it with ${email} as Editor.`
          : `The CRM can't open this sheet. Share it with ${email} as Editor.`,
        403,
      )
    }
    if (res.status === 404) throw new SheetsError("Couldn't find that sheet. Check the link.", 404)
    if (res.status === 429) throw new SheetsError("Google is limiting requests right now. The next sync will try again.", 429)
    if (res.status === 400 && /protected/i.test(detail)) {
      throw new SheetsError(`Part of the sheet is protected. Let ${email} edit the CRM columns.`, 400)
    }
    throw new SheetsError(`Google Sheets error (${res.status})${detail ? `: ${detail}` : ""}`, res.status)
  }
}

export type Tab = { sheetId: number; title: string; rows: number; columns: number }

export async function getSpreadsheet(spreadsheetId: string): Promise<{ title: string; tabs: Tab[] }> {
  type Meta = {
    properties: { title: string }
    sheets: { properties: { sheetId: number; title: string; sheetType?: string; gridProperties?: { rowCount: number; columnCount: number } } }[]
  }
  const meta = await call<Meta>(`/${spreadsheetId}?fields=properties.title,sheets.properties`, { op: "read" })
  return {
    title: meta.properties.title,
    tabs: meta.sheets
      .map((s) => s.properties)
      .filter((p) => !p.sheetType || p.sheetType === "GRID")
      .map((p) => ({ sheetId: p.sheetId, title: p.title, rows: p.gridProperties?.rowCount ?? 0, columns: p.gridProperties?.columnCount ?? 0 })),
  }
}

/** A1 range for a whole tab ('My tab'). */
export const tabRange = (title: string) => `'${title.replace(/'/g, "''")}'`

/** 0 → A, 25 → Z, 26 → AA. */
export function columnLetter(index: number) {
  let n = index + 1
  let s = ""
  while (n > 0) {
    const r = (n - 1) % 26
    s = String.fromCharCode(65 + r) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

/** Every cell of a tab as displayed text, rows of equal length. */
export async function getValues(spreadsheetId: string, tabTitle: string): Promise<string[][]> {
  const res = await call<{ values?: unknown[][] }>(
    `/${spreadsheetId}/values/${encodeURIComponent(tabRange(tabTitle))}?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`,
    { op: "read" },
  )
  const rows = (res.values ?? []).map((r) => r.map((c) => (c === null || c === undefined ? "" : String(c).trim())))
  const width = Math.max(0, ...rows.map((r) => r.length))
  return rows.map((r) => (r.length < width ? [...r, ...Array<string>(width - r.length).fill("")] : r))
}

/** Adds columns at the right edge of a tab. */
export async function appendColumns(spreadsheetId: string, sheetId: number, count: number) {
  if (count <= 0) return
  await call(`/${spreadsheetId}:batchUpdate`, {
    op: "write",
    method: "POST",
    body: JSON.stringify({ requests: [{ appendDimension: { sheetId, dimension: "COLUMNS", length: count } }] }),
  })
}

/** Writes several ranges in one request. Values are stored as typed (no formulas run). */
export async function writeRanges(spreadsheetId: string, data: { range: string; values: string[][] }[]) {
  if (data.length === 0) return
  await call(`/${spreadsheetId}/values:batchUpdate`, {
    op: "write",
    method: "POST",
    body: JSON.stringify({ valueInputOption: "RAW", data }),
  })
}
