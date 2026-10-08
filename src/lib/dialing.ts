// Who the CRM lets you dial, checked in the browser for instant feedback and again on the
// server before the number goes to Zoom: never a Do Not Call lead, and only 8 am to 9 pm in the
// lead's own time zone.

import { formatClock, zoneLabel } from "./format"
import { areaInfo } from "./phone"

export const CALL_HOURS = { from: 8, to: 21 } as const

export type DialLead = { phone_e164: string | null; dnc: boolean; timezone: string | null }
export type DialCheck =
  | { ok: true; timeZone: string }
  | { ok: false; code: "no_phone" | "dnc" | "hours"; reason: string; timeZone: string }

/** The lead's time zone: saved on the lead, else from the phone's area code, else Eastern. */
export const leadTimeZone = (lead: Pick<DialLead, "phone_e164" | "timezone">) =>
  lead.timezone ?? areaInfo(lead.phone_e164).timezone ?? "America/New_York"

const hourIn = (timeZone: string, now: Date) =>
  Number(new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" }).format(now))

export function dialCheck(lead: DialLead, now: Date): DialCheck {
  const timeZone = leadTimeZone(lead)
  if (!lead.phone_e164) return { ok: false, code: "no_phone", reason: "This lead has no phone number.", timeZone }
  if (lead.dnc) return { ok: false, code: "dnc", reason: "This lead is on the Do Not Call list.", timeZone }
  const hour = hourIn(timeZone, now)
  if (hour < CALL_HOURS.from || hour >= CALL_HOURS.to) {
    return {
      ok: false,
      code: "hours",
      reason: `It's ${formatClock(now, timeZone)} ${zoneLabel(timeZone)} for this lead. Calls are allowed 8 am to 9 pm their time.`,
      timeZone,
    }
  }
  return { ok: true, timeZone }
}
