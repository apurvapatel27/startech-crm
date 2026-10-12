// Turns one raw row (cells as text) into a CleanRow using a column mapping. Shared by the file
// import (in a Web Worker) and Google Sheet sync (on the server), so both clean data the same way.

import { isDoNotCall, stageFromCallStatus } from "./call-status"
import type { CleanRow, Mapping } from "./import-fields"
import { cellText, cleanLinkedIn, cleanText, normalizeEmail } from "./normalize"
import { areaInfo, normalizePhone } from "./phone"

export function cleanRow(r: string[], m: Mapping): CleanRow {
  // Placeholders like "N/A" or "—" count as empty, except in Call status, where "NA" means no answer.
  const at = (i: number | null) => (i === null ? "" : cellText(r[i]))
  const name =
    cleanText(at(m.full_name), 200) ?? cleanText([at(m.first_name), at(m.last_name)].filter(Boolean).join(" "), 200) ?? ""
  const phone = normalizePhone(at(m.phone))
  const status = m.call_status === null ? "" : (r[m.call_status] ?? "")
  const { market, timezone } = areaInfo(phone)
  return {
    full_name: name,
    phone_e164: phone,
    email: normalizeEmail(at(m.email)),
    linkedin_url: cleanLinkedIn(at(m.linkedin)),
    university: cleanText(at(m.university), 200),
    grad_date: cleanText(at(m.grad_date), 40),
    target_role: cleanText(at(m.target_role), 200),
    visa_status: cleanText(at(m.visa_status), 80),
    market,
    timezone,
    stage: m.call_status === null ? "new" : stageFromCallStatus(status),
    notes: cleanText(at(m.notes), 5000),
    dnc: m.call_status !== null && isDoNotCall(status),
  }
}

/** Why a cleaned row can't become a lead, or null when it can. */
export function missingReason(row: CleanRow, raw: string[], m: Mapping): string | null {
  if (!row.full_name) return "No name"
  if (!row.phone_e164 && !row.email) {
    const hadPhone = m.phone !== null && cellText(raw[m.phone]) !== ""
    return hadPhone ? "Phone number isn't valid and there's no email" : "No phone or email"
  }
  return null
}

/** True when a cell reads like a person's name: letters only (no digits, "@" or links), one to six words, and not a call status. */
export function looksLikeName(raw: unknown): boolean {
  const s = cellText(raw).replace(/\s+/g, " ")
  if (s.length < 2 || s.length > 80 || s.split(" ").length > 6) return false
  if (!/^\p{L}[\p{L}\p{M} .,'’-]*$/u.test(s)) return false
  return stageFromCallStatus(s) === "new" && !isDoNotCall(s) && !/^(new( lead)?|fresh|not (yet )?called|uncalled)$/i.test(s)
}

/** Share of rows a name column must fill with names; below it the column is probably the wrong one. */
export const NAME_SHARE = 0.8

/** Per column: how many rows look like a name, and how many different names there are. */
export type NameStats = { names: number; distinct: number }

export function nameStats(body: string[][], columns: number[]): NameStats[] {
  return columns.map((i) => {
    const names = body.map((r) => r[i]).filter(looksLikeName)
    return { names: names.length, distinct: new Set(names.map((n) => cellText(n).toLowerCase())).size }
  })
}

export type NameProblem = { field: NameField; column: number; reason: "few" | "same" }

/**
 * Name fields mapped to a column that isn't people's names: under NAME_SHARE of the rows look
 * like names, or the same few values repeat down the column (a list name like "Cold Leads").
 */
export function nameColumnProblems(m: Mapping, stats: NameStats[], rows: number): NameProblem[] {
  if (rows === 0) return []
  return NAME_FIELDS.flatMap((field): NameProblem[] => {
    const column = m[field]
    if (column === null) return []
    const { names, distinct } = stats[column] ?? { names: 0, distinct: 0 }
    if (names / rows < NAME_SHARE) return [{ field, column, reason: "few" }]
    if (rows >= 10 && distinct / names < 0.5) return [{ field, column, reason: "same" }]
    return []
  })
}

const NAME_FIELDS = ["full_name", "first_name", "last_name"] as const
type NameField = (typeof NAME_FIELDS)[number]
