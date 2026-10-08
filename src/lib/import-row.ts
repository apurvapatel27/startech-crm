// Turns one raw row (cells as text) into a CleanRow using a column mapping. Shared by the file
// import (in a Web Worker) and Google Sheet sync (on the server), so both clean data the same way.

import { isDoNotCall, stageFromCallStatus } from "./call-status"
import type { CleanRow, Mapping } from "./import-fields"
import { cleanLinkedIn, cleanText, normalizeEmail } from "./normalize"
import { areaInfo, normalizePhone } from "./phone"

export function cleanRow(r: string[], m: Mapping): CleanRow {
  const at = (i: number | null) => (i === null ? "" : (r[i] ?? ""))
  const name =
    cleanText(at(m.full_name), 200) ?? cleanText([at(m.first_name), at(m.last_name)].filter(Boolean).join(" "), 200) ?? ""
  const phone = normalizePhone(at(m.phone))
  const status = at(m.call_status)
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
    const hadPhone = m.phone !== null && (raw[m.phone] ?? "") !== ""
    return hadPhone ? "Phone number isn't valid and there's no email" : "No phone or email"
  }
  return null
}
