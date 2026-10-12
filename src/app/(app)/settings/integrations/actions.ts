"use server"

import { refresh } from "next/cache"
import { z } from "zod"

import { must, run, type Result } from "@/lib/action-result"
import { autoMap, IMPORT_FIELDS, type Mapping } from "@/lib/import-fields"
import { nameStats, type NameStats } from "@/lib/import-row"
import { ActionError, requireAction } from "@/lib/session"
import { getSpreadsheet, getValues, parseSpreadsheetUrl, serviceAccountEmail, SheetsError, type Tab } from "@/lib/sheets/google"
import { findHeader, mappableHeaders, resolveMapping, type SavedMapping } from "@/lib/sheets/plan"
import { runSheetSync, type RunResult } from "@/lib/sheets/sync"
import { createClient } from "@/lib/supabase/server"

// Settings > Integrations > Google Sheets. Admin only (RLS checks again on sheet_syncs).

async function admin() {
  const session = await requireAction("integrations")
  if (!serviceAccountEmail()) throw new ActionError("Google Sheets isn't set up yet: the service account key is missing.")
  return session
}

/** Google errors carry a readable message; show it rather than "Something went wrong". */
async function google<T>(fn: () => Promise<T>) {
  try {
    return await fn()
  } catch (e) {
    if (e instanceof SheetsError) throw new ActionError(e.message)
    throw e
  }
}

export type SheetInfo = { spreadsheetId: string; title: string; tabs: Tab[]; gid: number | null; connected: number[] }

export async function inspectSheet(input: { url: string }): Promise<Result<SheetInfo>> {
  return run(async () => {
    await admin()
    const parsed = parseSpreadsheetUrl(z.string().max(2000).parse(input.url))
    if (!parsed) throw new ActionError("Paste the link to a Google Sheet (docs.google.com/spreadsheets/d/…).")
    const meta = await google(() => getSpreadsheet(parsed.spreadsheetId))
    const supabase = await createClient()
    const { data: existing } = await supabase.from("sheet_syncs").select("sheet_id").eq("spreadsheet_id", parsed.spreadsheetId)
    return { spreadsheetId: parsed.spreadsheetId, title: meta.title, tabs: meta.tabs, gid: parsed.gid, connected: (existing ?? []).map((e) => e.sheet_id) }
  })
}

/** `names` says, per column, how many rows look like a person's name (for the name column check). */
export type TabPreview = { headers: string[]; preview: string[][]; total: number; mapping: Mapping; names: NameStats[] }

const tabInput = z.object({ spreadsheetId: z.string().regex(/^[A-Za-z0-9_-]{20,100}$/), sheetId: z.number().int().min(0) })

/** Headers (without the CRM's own columns), the first rows, a mapping to start from, and name stats over every row. */
export async function previewTab(input: z.input<typeof tabInput> & { saved?: SavedMapping }): Promise<Result<TabPreview>> {
  return run(async () => {
    await admin()
    const v = tabInput.parse(input)
    const meta = await google(() => getSpreadsheet(v.spreadsheetId))
    const tab = meta.tabs.find((t) => t.sheetId === v.sheetId)
    if (!tab) throw new ActionError("That tab isn't in the sheet any more.")
    const grid = await google(() => getValues(v.spreadsheetId, tab.title))
    const header = findHeader(grid)
    if (!header) throw new ActionError(`"${tab.title}" has no header row. Put column names in the first row.`)
    const cols = mappableHeaders(header.headers)
    const headers = cols.map((c) => c.h)
    const body = grid.slice(header.headerIndex + 1).filter((r) => r.some((c) => c !== ""))
    const preview = body.slice(0, 8).map((r) => cols.map((c) => r[c.i] ?? ""))
    const mapping = input.saved ? resolveMapping(headers, input.saved).mapping : autoMap(headers)
    return { headers, preview, total: body.length, mapping, names: nameStats(body, cols.map((c) => c.i)) }
  })
}

const fieldKeys = IMPORT_FIELDS.map((f) => f.key) as [string, ...string[]]
const savedMapping = z
  .record(z.enum(fieldKeys), z.string().trim().min(1).max(200))
  .refine((m) => m.full_name || m.first_name || m.last_name, "Pick the name column.")
  .refine((m) => m.phone || m.email, "Pick a phone or email column.")

const syncInput = z.object({
  mapping: savedMapping,
  vendorId: z.string().uuid().nullable(),
  listName: z.string().trim().min(1, "Give the list a name.").max(120),
})

export async function connectSheet(
  input: z.input<typeof tabInput> & z.input<typeof syncInput>,
): Promise<Result<{ id: string; run: RunResult }>> {
  return run(async () => {
    const session = await admin()
    const v = tabInput.merge(syncInput).parse(input)
    const meta = await google(() => getSpreadsheet(v.spreadsheetId))
    const tab = meta.tabs.find((t) => t.sheetId === v.sheetId)
    if (!tab) throw new ActionError("That tab isn't in the sheet any more.")
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("sheet_syncs")
      .insert({
        spreadsheet_id: v.spreadsheetId,
        spreadsheet_title: meta.title,
        sheet_id: v.sheetId,
        sheet_title: tab.title,
        mapping: v.mapping,
        vendor_id: v.vendorId,
        list_name: v.listName,
      })
      .select("id")
      .single()
    if (error?.code === "23505") throw new ActionError("This tab is already connected.")
    const { id } = must({ data, error })
    const result = await runSheetSync(id, "setup", session.userId)
    refresh()
    return { id, run: result }
  })
}

export async function updateSheetSync(input: { id: string } & z.input<typeof syncInput>): Promise<Result<null>> {
  return run(async () => {
    await requireAction("integrations")
    const v = syncInput.extend({ id: z.string().uuid() }).parse(input)
    const supabase = await createClient()
    must(await supabase.from("sheet_syncs").update({ mapping: v.mapping, vendor_id: v.vendorId, list_name: v.listName }).eq("id", v.id).select("id").single())
    refresh()
    return null
  })
}

export async function setSheetSyncEnabled(input: { id: string; enabled: boolean }): Promise<Result<null>> {
  return run(async () => {
    await requireAction("integrations")
    const v = z.object({ id: z.string().uuid(), enabled: z.boolean() }).parse(input)
    const supabase = await createClient()
    must(await supabase.from("sheet_syncs").update({ enabled: v.enabled }).eq("id", v.id).select("id").single())
    refresh()
    return null
  })
}

/** Stops syncing. Leads it added stay in the CRM; the sheet keeps its CRM columns. */
export async function removeSheetSync(input: { id: string }): Promise<Result<null>> {
  return run(async () => {
    await requireAction("integrations")
    const id = z.string().uuid().parse(input.id)
    const supabase = await createClient()
    must(await supabase.from("sheet_syncs").delete().eq("id", id).select("id").single())
    refresh()
    return null
  })
}

export async function syncNow(input: { id: string }): Promise<Result<RunResult>> {
  return run(async () => {
    const session = await admin()
    const id = z.string().uuid().parse(input.id)
    // RLS: only proceed when this Admin can see the sync.
    const supabase = await createClient()
    must(await supabase.from("sheet_syncs").select("id").eq("id", id).single())
    const result = await runSheetSync(id, "manual", session.userId)
    refresh()
    return result
  })
}
