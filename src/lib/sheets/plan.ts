// The sync's decisions, kept free of network and database calls so they can be tested:
// where the header row is, which column feeds which field, what each row means, and which
// cells to write back.

import { IMPORT_FIELDS, type CleanRow, type ImportField, type Mapping } from "../import-fields"
import { cleanRow, missingReason } from "../import-row"
import { cellText, cleanLinkedIn, cleanText, normalizeEmail } from "../normalize"
import { OUTCOME_LABEL } from "../outcomes"
import { areaInfo, normalizePhone } from "../phone"
import { isStageKey, stageLabel } from "../stages"
import type { CallOutcome } from "../database.types"

/** Columns the CRM adds to the sheet and keeps up to date. */
export const CRM_COLUMNS = ["CRM ID", "CRM Stage", "CRM Last outcome", "CRM Owner", "CRM Next follow-up"] as const
export type CrmColumn = (typeof CRM_COLUMNS)[number]

/** CRM field → header name, as saved on the sync. */
export type SavedMapping = Partial<Record<ImportField, string>>

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const isCrmColumn = (h: string) => (CRM_COLUMNS as readonly string[]).includes(h.trim())

/** The header row is the first with at least two filled cells (like Import). */
export function findHeader(grid: string[][]): { headerIndex: number; headers: string[] } | null {
  const headerIndex = grid.findIndex((r) => r.filter((c) => c.trim() !== "").length >= 2)
  if (headerIndex < 0) return null
  return { headerIndex, headers: grid[headerIndex]!.map((c, i) => c.trim() || `Column ${i + 1}`) }
}

/** Headers people can map (the CRM's own columns aren't offered). */
export const mappableHeaders = (headers: string[]) => headers.map((h, i) => ({ h, i })).filter(({ h }) => !isCrmColumn(h))

export function toSavedMapping(headers: string[], mapping: Mapping): SavedMapping {
  const saved: SavedMapping = {}
  for (const f of IMPORT_FIELDS) {
    const i = mapping[f.key]
    if (i !== null && headers[i] !== undefined) saved[f.key] = headers[i]
  }
  return saved
}

/** Column indexes for a saved mapping. Headers that disappeared come back in `missing`. */
export function resolveMapping(headers: string[], saved: SavedMapping): { mapping: Mapping; missing: string[] } {
  const mapping = Object.fromEntries(IMPORT_FIELDS.map((f) => [f.key, null])) as Mapping
  const missing: string[] = []
  const norm = (s: string) => s.trim().toLowerCase()
  for (const f of IMPORT_FIELDS) {
    const name = saved[f.key]
    if (!name) continue
    const i = headers.findIndex((h) => norm(h) === norm(name))
    if (i >= 0) mapping[f.key] = i
    else missing.push(name)
  }
  return { mapping, missing }
}

/** Where each CRM column is, adding missing ones after the last header. */
export function crmColumns(headers: string[]): { index: Record<CrmColumn, number>; added: CrmColumn[] } {
  const index = {} as Record<CrmColumn, number>
  const added: CrmColumn[] = []
  let next = headers.length
  for (const c of CRM_COLUMNS) {
    const i = headers.findIndex((h) => h.trim().toLowerCase() === c.toLowerCase())
    if (i >= 0) index[c] = i
    else {
      index[c] = next++
      added.push(c)
    }
  }
  return { index, added }
}

export type ContactFields = Pick<CleanRow, "full_name" | "phone_e164" | "email" | "linkedin_url" | "university">
export type LinkedLead = ContactFields & { id: string }
/** Only the fields that change; market and timezone follow a new phone. */
export type ContactPatch = Partial<ContactFields & Pick<CleanRow, "market" | "timezone">>

export type RowPlan =
  /** 0-based index into the grid; `line` is the 1-based sheet row. */
  | { kind: "linked"; index: number; line: number; leadId: string; patch: ContactPatch; problems: string[] }
  | { kind: "new"; index: number; line: number; row: CleanRow }
  | { kind: "skip"; index: number; line: number; reason: string }
  | { kind: "blank"; index: number; line: number }

/**
 * Sheet wins for contact fields: a filled cell that differs from the lead goes into the patch.
 * Empty cells never clear the CRM, and values that don't clean up (a bad phone) are problems.
 */
export function contactPatch(raw: string[], mapping: Mapping, lead: ContactFields): { patch: ContactPatch; problems: string[] } {
  const at = (i: number | null) => (i === null ? "" : cellText(raw[i]))
  const patch: ContactPatch = {}
  const problems: string[] = []

  const name = cleanText(at(mapping.full_name), 200) ?? cleanText([at(mapping.first_name), at(mapping.last_name)].filter(Boolean).join(" "), 200)
  if (name && name !== lead.full_name) patch.full_name = name

  if (at(mapping.phone)) {
    const phone = normalizePhone(at(mapping.phone))
    if (!phone) problems.push(`Phone "${at(mapping.phone)}" isn't a valid number`)
    else if (phone !== lead.phone_e164) {
      patch.phone_e164 = phone
      const { market, timezone } = areaInfo(phone)
      if (market) patch.market = market
      if (timezone) patch.timezone = timezone
    }
  }
  if (at(mapping.email)) {
    const email = normalizeEmail(at(mapping.email))
    if (!email) problems.push(`Email "${at(mapping.email)}" isn't valid`)
    else if (email !== lead.email?.toLowerCase()) patch.email = email
  }
  if (at(mapping.linkedin)) {
    const url = cleanLinkedIn(at(mapping.linkedin))
    if (!url) problems.push("LinkedIn isn't a profile link (linkedin.com/in/…)")
    else if (url.toLowerCase() !== lead.linkedin_url?.toLowerCase()) patch.linkedin_url = url
  }
  const university = cleanText(at(mapping.university), 200)
  if (university && university !== lead.university) patch.university = university

  return { patch, problems }
}

/** What each data row under the header means for this run. */
export function planRows({
  grid,
  headerIndex,
  mapping,
  crm,
  linked,
}: {
  grid: string[][]
  headerIndex: number
  mapping: Mapping
  /** Where the CRM columns are (from crmColumns). */
  crm: Record<CrmColumn, number>
  linked: Map<string, LinkedLead>
}): RowPlan[] {
  const crmIdColumn = crm["CRM ID"]
  const crmIndexes = new Set(Object.values(crm))
  const plans: RowPlan[] = []
  const seen = { phone: new Map<string, number>(), email: new Map<string, number>(), linkedin: new Map<string, number>() }
  const usedLeads = new Set<string>()

  // Rows already linked claim their contact values first, so a new row repeating one is a duplicate.
  // The first row with a CRM ID is the linked one; later copies are skipped below.
  const claimed = new Set<string>()
  for (let index = headerIndex + 1; index < grid.length; index++) {
    const id = (grid[index]![crmIdColumn] ?? "").trim()
    const lead = linked.get(id)
    if (lead && !claimed.has(id)) {
      claimed.add(id)
      if (lead.phone_e164) seen.phone.set(lead.phone_e164, index + 1)
      if (lead.email) seen.email.set(lead.email.toLowerCase(), index + 1)
      if (lead.linkedin_url) seen.linkedin.set(lead.linkedin_url.toLowerCase(), index + 1)
    }
  }

  for (let index = headerIndex + 1; index < grid.length; index++) {
    const raw = grid[index]!
    const line = index + 1
    // A row with nothing but CRM columns filled (or nothing at all) is blank.
    if (raw.every((c, i) => crmIndexes.has(i) || c.trim() === "")) {
      plans.push({ kind: "blank", index, line })
      continue
    }
    const id = (raw[crmIdColumn] ?? "").trim()
    if (id && linked.has(id)) {
      if (usedLeads.has(id)) {
        plans.push({ kind: "skip", index, line, reason: "Same CRM ID as an earlier row. Clear CRM ID to add it as a new lead." })
        continue
      }
      usedLeads.add(id)
      const { patch, problems } = contactPatch(raw, mapping, linked.get(id)!)
      plans.push({ kind: "linked", index, line, leadId: id, patch, problems })
      continue
    }
    if (id && UUID.test(id)) {
      plans.push({ kind: "skip", index, line, reason: "This lead was removed from the CRM. Clear CRM ID to add it again." })
      continue
    }

    const row = cleanRow(raw, mapping)
    const missing = missingReason(row, raw, mapping)
    if (missing) {
      plans.push({ kind: "skip", index, line, reason: missing })
      continue
    }
    const earlier =
      (row.phone_e164 && seen.phone.get(row.phone_e164)) ||
      (row.email && seen.email.get(row.email)) ||
      (row.linkedin_url && seen.linkedin.get(row.linkedin_url.toLowerCase()))
    if (earlier) {
      plans.push({ kind: "skip", index, line, reason: `Same contact as row ${earlier}` })
      continue
    }
    if (row.phone_e164) seen.phone.set(row.phone_e164, line)
    if (row.email) seen.email.set(row.email, line)
    if (row.linkedin_url) seen.linkedin.set(row.linkedin_url.toLowerCase(), line)
    plans.push({ kind: "new", index, line, row })
  }
  return plans
}

export type LeadStatus = { stage: string; owner_name: string | null; next_follow_up_at: string | null; last_outcome: string | null }

const followUpFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
})

/** The five CRM cells for a lead, as text for the sheet. */
export function statusCells(leadId: string, s: LeadStatus): Record<CrmColumn, string> {
  return {
    "CRM ID": leadId,
    "CRM Stage": isStageKey(s.stage) ? stageLabel(s.stage) : s.stage,
    "CRM Last outcome": s.last_outcome ? (OUTCOME_LABEL[s.last_outcome as CallOutcome] ?? s.last_outcome) : "",
    "CRM Owner": s.owner_name ?? "Unassigned",
    "CRM Next follow-up": s.next_follow_up_at ? `${followUpFormat.format(new Date(s.next_follow_up_at))} ET` : "",
  }
}

/** Cells for a row the CRM didn't take: no ID, and the reason where the stage would be. */
export const skippedCells = (reason: string): Record<CrmColumn, string> => ({
  "CRM ID": "",
  "CRM Stage": `Not added: ${reason}`,
  "CRM Last outcome": "",
  "CRM Owner": "",
  "CRM Next follow-up": "",
})

/**
 * One range per CRM column whose cells change, covering the header row (for new columns) and
 * every data row. Rows the plan has nothing for keep what the sheet has.
 */
export function writeBack({
  grid,
  headerIndex,
  index,
  added,
  cells,
  columnLetter,
  tab,
}: {
  grid: string[][]
  headerIndex: number
  index: Record<CrmColumn, number>
  added: CrmColumn[]
  cells: Map<number, Record<CrmColumn, string>>
  columnLetter: (i: number) => string
  tab: string
}): { range: string; values: string[][] }[] {
  const out: { range: string; values: string[][] }[] = []
  const lastRow = grid.length - 1
  for (const c of CRM_COLUMNS) {
    const col = index[c]
    const isNew = added.includes(c)
    const values: string[][] = []
    let changed = isNew
    for (let r = headerIndex; r <= lastRow; r++) {
      const current = grid[r]?.[col] ?? ""
      const next = r === headerIndex ? c : (cells.get(r)?.[c] ?? current)
      if (next !== current) changed = true
      values.push([next])
    }
    if (!changed) continue
    const letter = columnLetter(col)
    out.push({ range: `${tab}!${letter}${headerIndex + 1}:${letter}${lastRow + 1}`, values })
  }
  return out
}
