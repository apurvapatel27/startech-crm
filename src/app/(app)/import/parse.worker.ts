/// <reference lib="webworker" />
// Parses vendor files off the main thread so a 5,000-row file never freezes the page.
// Messages in:  open (file bytes) → sheet (pick a sheet) → analyze (column mapping)
// Messages out: sheets, table (headers + preview), progress, analyzed, error

import * as XLSX from "xlsx"

import type { AnalyzedRow, Mapping } from "@/lib/import-fields"
import { cleanRow, missingReason } from "@/lib/import-row"

export type WorkerIn =
  | { type: "open"; name: string; buffer: ArrayBuffer }
  | { type: "sheet"; name: string }
  | { type: "analyze"; mapping: Mapping }

export type WorkerOut =
  | { type: "sheets"; sheets: { name: string; rows: number }[] }
  | { type: "table"; sheet: string; headers: string[]; preview: string[][]; total: number }
  | { type: "progress"; done: number; total: number }
  | { type: "analyzed"; rows: AnalyzedRow[] }
  | { type: "error"; message: string }

const MAX_ROWS = 20_000

let workbook: XLSX.WorkBook | null = null
let headers: string[] = []
let body: string[][] = []
let headerLine = 1

const post = (msg: WorkerOut) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(msg)

function text(value: unknown): string {
  if (value === null || value === undefined) return ""
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : value.toISOString().slice(0, 10)
  if (typeof value === "number") return Number.isInteger(value) ? String(value) : String(value)
  return String(value).trim()
}

function readSheet(name: string) {
  const sheet = workbook!.Sheets[name]
  if (!sheet) throw new Error(`Sheet "${name}" not found`)
  const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: "", blankrows: false })
  // The header row is the first row with at least two filled cells (vendors often add a title row).
  const start = grid.findIndex((r) => r.filter((c) => text(c) !== "").length >= 2)
  if (start < 0) return { headers: [], body: [], line: 1 }
  const head = grid[start]!.map((c, i) => text(c) || `Column ${i + 1}`)
  const rows = grid
    .slice(start + 1)
    .map((r) => head.map((_, i) => text(r[i])))
    .filter((r) => r.some((c) => c !== ""))
  return { headers: head, body: rows, line: start + 1 }
}

async function analyze(m: Mapping) {
  const seen = { phone: new Set<string>(), email: new Set<string>(), linkedin: new Set<string>() }
  const out: AnalyzedRow[] = []
  const total = body.length
  for (let i = 0; i < total; i++) {
    const raw = body[i]!
    const row = cleanRow(raw, m)
    const line = headerLine + i + 1
    const missing = missingReason(row, raw, m)
    if (missing) {
      out.push({ line, status: "missing", reason: missing, row })
    } else {
      const match = row.phone_e164 && seen.phone.has(row.phone_e164)
        ? "phone"
        : row.email && seen.email.has(row.email)
          ? "email"
          : row.linkedin_url && seen.linkedin.has(row.linkedin_url.toLowerCase())
            ? "linkedin"
            : null
      if (match) out.push({ line, status: "in_file", match, reason: `Same ${match === "linkedin" ? "LinkedIn" : match} as an earlier row`, row })
      else out.push({ line, status: "new", row })
      if (row.phone_e164) seen.phone.add(row.phone_e164)
      if (row.email) seen.email.add(row.email)
      if (row.linkedin_url) seen.linkedin.add(row.linkedin_url.toLowerCase())
    }
    if (i % 500 === 499) {
      post({ type: "progress", done: i + 1, total })
      // Lets progress messages go out on big files.
      await new Promise((r) => setTimeout(r, 0))
    }
  }
  post({ type: "progress", done: total, total })
  post({ type: "analyzed", rows: out })
}

self.onmessage = async (event: MessageEvent<WorkerIn>) => {
  const msg = event.data
  try {
    if (msg.type === "open") {
      const isText = /\.(csv|tsv|txt)$/i.test(msg.name)
      workbook = isText
        ? XLSX.read(new TextDecoder("utf-8").decode(msg.buffer), { type: "string", raw: true, dense: true })
        : XLSX.read(msg.buffer, { type: "array", dense: true, cellDates: true })
      const sheets = workbook.SheetNames.map((name) => {
        const ref = workbook!.Sheets[name]?.["!ref"]
        const rows = ref ? XLSX.utils.decode_range(ref).e.r : 0
        return { name, rows }
      }).filter((s) => s.rows > 0)
      if (sheets.length === 0) throw new Error("The file has no rows.")
      post({ type: "sheets", sheets })
    } else if (msg.type === "sheet") {
      const parsed = readSheet(msg.name)
      if (parsed.body.length > MAX_ROWS) throw new Error(`This sheet has ${parsed.body.length} rows. Split it into files of ${MAX_ROWS} rows or fewer.`)
      headers = parsed.headers
      body = parsed.body
      headerLine = parsed.line
      post({ type: "table", sheet: msg.name, headers, preview: body.slice(0, 10), total: body.length })
    } else if (msg.type === "analyze") {
      await analyze(msg.mapping)
    }
  } catch (e) {
    post({ type: "error", message: e instanceof Error ? e.message : "Couldn't read this file." })
  }
}
