import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"

import type { Database, Json, SheetSyncRow } from "@/lib/database.types"
import { createAdminClient } from "@/lib/supabase/server"
import { appendColumns, columnLetter, getSpreadsheet, getValues, SheetsError, tabRange, writeRanges } from "./google"
import {
  contactPatch,
  crmColumns,
  findHeader,
  planRows,
  resolveMapping,
  skippedCells,
  statusCells,
  writeBack,
  type ContactPatch,
  type CrmColumn,
  type LinkedLead,
  type SavedMapping,
} from "./plan"

// One sync run: read the tab, add and update leads, write the CRM columns back, log the run.
// Runs with the secret key (from the schedule there's no signed-in user); callers check who
// may start it.

type Admin = SupabaseClient<Database>
type Message = { line: number; kind: "skipped" | "error"; message: string }

export type RunResult = {
  syncId: string
  status: "ok" | "partial" | "failed" | "busy"
  added: number
  updated: number
  matched: number
  skipped: number
  errors: number
  error?: string
}

const CHUNK = 500
const MAX_MESSAGES = 100
/** A run that hasn't finished after this long is treated as crashed, and the lock is taken over. */
const STALE_LOCK_MS = 5 * 60_000

const chunks = <T>(items: T[], size = CHUNK) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, i * size + size))

/** Leads that already have one of these contact values, with their contact fields. */
async function existingByContact(admin: Admin, phones: string[], emails: string[], linkedins: string[]) {
  const found = new Map<string, LinkedLead>()
  const cols = "id, full_name, phone_e164, email, linkedin_url, university"
  const add = (rows: LinkedLead[] | null) => rows?.forEach((l) => found.set(l.id, l))
  for (const part of chunks(phones)) add((await admin.from("leads").select(cols).in("phone_e164", part)).data)
  for (const part of chunks(emails)) add((await admin.from("leads").select(cols).in("email", part)).data)
  for (const part of chunks(linkedins)) add((await admin.from("leads").select(cols).in("linkedin_url", part)).data)
  const byPhone = new Map<string, LinkedLead>()
  const byEmail = new Map<string, LinkedLead>()
  const byLinkedIn = new Map<string, LinkedLead>()
  for (const l of found.values()) {
    if (l.phone_e164) byPhone.set(l.phone_e164, l)
    if (l.email) byEmail.set(l.email.toLowerCase(), l)
    if (l.linkedin_url) byLinkedIn.set(l.linkedin_url.toLowerCase(), l)
  }
  return { byPhone, byEmail, byLinkedIn }
}

export async function runSheetSync(syncId: string, trigger: "schedule" | "manual" | "setup", runBy: string | null = null): Promise<RunResult> {
  const admin = createAdminClient()
  const empty = { syncId, added: 0, updated: 0, matched: 0, skipped: 0, errors: 0 }

  // Take the lock, unless another run holds it.
  const staleBefore = new Date(Date.now() - STALE_LOCK_MS).toISOString()
  const { data: sync } = await admin
    .from("sheet_syncs")
    .update({ running_since: new Date().toISOString() })
    .eq("id", syncId)
    .or(`running_since.is.null,running_since.lt.${staleBefore}`)
    .select("*")
    .maybeSingle()
  if (!sync) return { ...empty, status: "busy", error: "A sync of this sheet is already running." }

  const { data: run } = await admin.from("sheet_sync_runs").insert({ sync_id: syncId, trigger, run_by: runBy }).select("id").single()
  const messages: Message[] = []
  const counts = { added: 0, updated: 0, matched: 0, skipped: 0, errors: 0 }
  const note = (m: Message) => {
    if (m.kind === "error") counts.errors++
    else counts.skipped++
    if (messages.length < MAX_MESSAGES) messages.push(m)
  }

  let failure: string | null = null
  try {
    await syncOnce(admin, sync, counts, note)
  } catch (e) {
    failure = e instanceof SheetsError ? e.message : e instanceof Error ? `Sync failed: ${e.message}` : "Sync failed."
    if (!(e instanceof SheetsError)) console.error("sheet sync", syncId, e)
  }

  const status = failure ? "failed" : counts.errors > 0 ? "partial" : "ok"
  const finishedAt = new Date().toISOString()
  if (run) {
    await admin
      .from("sheet_sync_runs")
      .update({
        finished_at: finishedAt,
        status,
        rows_added: counts.added,
        rows_updated: counts.updated,
        rows_matched: counts.matched,
        rows_skipped: counts.skipped,
        rows_errors: counts.errors,
        messages: messages as unknown as Json,
        error: failure,
      })
      .eq("id", run.id)
  }
  await admin
    .from("sheet_syncs")
    .update({ running_since: null, last_synced_at: finishedAt, last_status: status, last_error: failure })
    .eq("id", syncId)
  return { syncId, status, ...counts, error: failure ?? undefined }
}

async function syncOnce(admin: Admin, sync: SheetSyncRow, counts: Record<"added" | "updated" | "matched", number>, note: (m: Message) => void) {
  // 1. Read the tab (found by its id, so renaming it is fine).
  const meta = await getSpreadsheet(sync.spreadsheet_id)
  const tab = meta.tabs.find((t) => t.sheetId === sync.sheet_id)
  if (!tab) throw new SheetsError(`The tab "${sync.sheet_title}" is no longer in "${meta.title}". Remove this sync and connect the right tab.`)
  if (tab.title !== sync.sheet_title || meta.title !== sync.spreadsheet_title) {
    await admin.from("sheet_syncs").update({ sheet_title: tab.title, spreadsheet_title: meta.title }).eq("id", sync.id)
  }
  const grid = await getValues(sync.spreadsheet_id, tab.title)
  const header = findHeader(grid)
  if (!header) return

  const { mapping, missing } = resolveMapping(header.headers, sync.mapping as SavedMapping)
  if (missing.length) {
    throw new SheetsError(
      `The sheet no longer has ${missing.length === 1 ? "the column" : "columns"} ${missing.map((m) => `"${m}"`).join(", ")}. Edit the column mapping.`,
    )
  }

  // 2. Make room for the CRM columns.
  const { index, added } = crmColumns(header.headers)
  const needed = Math.max(...Object.values(index)) + 1
  if (needed > tab.columns) await appendColumns(sync.spreadsheet_id, sync.sheet_id, needed - tab.columns)

  // 3. Leads this sync already manages.
  const linked = new Map<string, LinkedLead>()
  const { data: links } = await admin.from("sheet_sync_links").select("lead_id").eq("sync_id", sync.id).limit(50_000)
  for (const part of chunks((links ?? []).map((l) => l.lead_id))) {
    const { data } = await admin.from("leads").select("id, full_name, phone_e164, email, linkedin_url, university").in("id", part)
    for (const l of data ?? []) linked.set(l.id, l)
  }

  // 4. Decide what each row means.
  const plans = planRows({ grid, headerIndex: header.headerIndex, mapping, crm: index, linked })
  const cells = new Map<number, Record<CrmColumn, string>>()
  const leadForRow = new Map<number, string>()
  const updates: { row: number; line: number; leadId: string; patch: ContactPatch }[] = []

  for (const p of plans) {
    if (p.kind === "skip") {
      note({ line: p.line, kind: "skipped", message: p.reason })
      cells.set(p.index, skippedCells(p.reason))
    } else if (p.kind === "linked") {
      leadForRow.set(p.index, p.leadId)
      for (const problem of p.problems) note({ line: p.line, kind: "error", message: problem })
      if (Object.keys(p.patch).length) updates.push({ row: p.index, line: p.line, leadId: p.leadId, patch: p.patch })
    }
  }

  // 5. New rows: a contact the CRM already has links that lead; the rest become new leads.
  const fresh = plans.filter((p) => p.kind === "new")
  if (fresh.length) {
    const existing = await existingByContact(
      admin,
      fresh.flatMap((p) => (p.row.phone_e164 ? [p.row.phone_e164] : [])),
      fresh.flatMap((p) => (p.row.email ? [p.row.email] : [])),
      fresh.flatMap((p) => (p.row.linkedin_url ? [p.row.linkedin_url] : [])),
    )
    const toInsert: typeof fresh = []
    const toLink: { index: number; lead: LinkedLead; known: boolean }[] = []
    // Leads a row already points at with its CRM ID.
    const claimed = new Set(leadForRow.values())
    for (const p of fresh) {
      const lead =
        (p.row.phone_e164 && existing.byPhone.get(p.row.phone_e164)) ||
        (p.row.email && existing.byEmail.get(p.row.email)) ||
        (p.row.linkedin_url && existing.byLinkedIn.get(p.row.linkedin_url.toLowerCase())) ||
        null
      if (!lead) toInsert.push(p)
      else if (claimed.has(lead.id) || toLink.some((t) => t.lead.id === lead.id)) {
        const reason = "Same contact as another row in this sheet"
        note({ line: p.line, kind: "skipped", message: reason })
        cells.set(p.index, skippedCells(reason))
      } else {
        // A lead this sync added whose CRM ID never reached the sheet (say the write failed)
        // gets it back; any other existing lead is linked to the row.
        toLink.push({ index: p.index, lead, known: linked.has(lead.id) })
      }
    }

    if (toLink.length) {
      const newLinks = toLink.filter((t) => !t.known).map((t) => t.lead.id)
      if (newLinks.length) await admin.rpc("sheet_sync_link", { p_sync_id: sync.id, p_lead_ids: newLinks })
      for (const t of toLink) {
        if (!t.known) counts.matched++
        leadForRow.set(t.index, t.lead.id)
        linked.set(t.lead.id, t.lead)
        // From now on the sheet wins for this lead's contact fields.
        const { patch } = contactPatch(grid[t.index]!, mapping, t.lead)
        if (Object.keys(patch).length) updates.push({ row: t.index, line: t.index + 1, leadId: t.lead.id, patch })
      }
    }

    for (const part of chunks(toInsert)) {
      const { data, error } = await admin.rpc("sheet_sync_insert", { p_sync_id: sync.id, p_rows: part.map((p) => p.row) as unknown as Json })
      if (error) throw new Error(error.message)
      for (const r of data ?? []) {
        const p = part[r.row_idx]!
        if (r.new_lead_id) {
          counts.added++
          leadForRow.set(p.index, r.new_lead_id)
        } else {
          const reason = r.problem ?? "Couldn't add this row"
          note({ line: p.line, kind: "skipped", message: reason })
          cells.set(p.index, skippedCells(reason))
        }
      }
    }
  }

  // 6. Contact edits from the sheet.
  for (const part of chunks(updates)) {
    const { data, error } = await admin.rpc("sheet_sync_update", {
      p_rows: part.map((u) => ({ lead_id: u.leadId, ...u.patch })) as unknown as Json,
    })
    if (error) throw new Error(error.message)
    const problems = new Map((data ?? []).filter((r) => r.problem).map((r) => [r.out_lead_id, r.problem!]))
    for (const u of part) {
      const problem = problems.get(u.leadId)
      if (problem) note({ line: u.line, kind: "error", message: problem })
      else counts.updated++
    }
  }

  // 7. Write the CRM columns back.
  const ids = [...new Set(leadForRow.values())]
  const status = new Map<string, Database["public"]["Functions"]["sheet_sync_status"]["Returns"][number]>()
  for (const part of chunks(ids)) {
    const { data, error } = await admin.rpc("sheet_sync_status", { p_lead_ids: part })
    if (error) throw new Error(error.message)
    for (const s of data ?? []) status.set(s.lead_id, s)
  }
  for (const [row, leadId] of leadForRow) {
    const s = status.get(leadId)
    if (s) cells.set(row, statusCells(leadId, s))
  }
  const ranges = writeBack({ grid, headerIndex: header.headerIndex, index, added, cells, columnLetter, tab: tabRange(tab.title) })
  await writeRanges(sync.spreadsheet_id, ranges)
}

/** Every enabled sync, one after another, within the time the platform gives a request. */
export async function runAllSheetSyncs(budgetMs = 50_000): Promise<RunResult[]> {
  const started = Date.now()
  const admin = createAdminClient()
  const { data: syncs } = await admin.from("sheet_syncs").select("id").eq("enabled", true).order("last_synced_at", { ascending: true, nullsFirst: true })
  const results: RunResult[] = []
  for (const s of syncs ?? []) {
    // Oldest first, so syncs that didn't fit this time go first next time.
    if (Date.now() - started > budgetMs) break
    results.push(await runSheetSync(s.id, "schedule"))
  }
  // Keep the log short: the last 200 runs per sheet.
  await admin.rpc("sheet_sync_prune_runs")
  return results
}
