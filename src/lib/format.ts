// Formatting helpers. Output is built by hand from Intl parts so the server and the
// browser produce identical strings (ICU versions differ on spaces in "7:30 PM").

const partsCache = new Map<string, Intl.DateTimeFormat>()

function formatter(timeZone: string, options: Intl.DateTimeFormatOptions) {
  const key = timeZone + JSON.stringify(options)
  let f = partsCache.get(key)
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone, ...options })
    partsCache.set(key, f)
  }
  return f
}

function part(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes) {
  return parts.find((p) => p.type === type)?.value ?? ""
}

/** "7:30 pm" in the given IANA time zone. */
export function formatClock(iso: string | Date, timeZone = "America/New_York") {
  const parts = formatter(timeZone, { hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(new Date(iso))
  return `${part(parts, "hour")}:${part(parts, "minute")} ${part(parts, "dayPeriod").toLowerCase()}`
}

/** "Oct 6" or "Oct 6, 2025" when the year differs from `now`. */
export function formatDay(iso: string | Date, now: Date, timeZone = "America/New_York") {
  const parts = formatter(timeZone, { month: "short", day: "numeric", year: "numeric" }).formatToParts(new Date(iso))
  const year = part(parts, "year")
  const sameYear = year === String(now.getFullYear())
  return `${part(parts, "month")} ${part(parts, "day")}${sameYear ? "" : `, ${year}`}`
}

/** Short time-zone label such as "ET", "CT", "MT", "PT". */
export function zoneLabel(timeZone: string) {
  if (timeZone.includes("Phoenix")) return "MST"
  if (/New_York|Toronto|Indiana/.test(timeZone)) return "ET"
  if (/Chicago|Winnipeg/.test(timeZone)) return "CT"
  if (/Denver|Edmonton/.test(timeZone)) return "MT"
  if (/Los_Angeles|Vancouver/.test(timeZone)) return "PT"
  return timeZone.split("/").pop() ?? timeZone
}

/** "20h overdue", "Due in 15m", "Due now", "In 2d". */
export function dueLabel(iso: string, now: Date) {
  const minutes = Math.round((new Date(iso).getTime() - now.getTime()) / 60_000)
  const abs = Math.abs(minutes)
  const span = abs < 60 ? `${abs}m` : abs < 48 * 60 ? `${Math.round(abs / 60)}h` : `${Math.round(abs / 1440)}d`
  if (abs <= 5) return "Due now"
  return minutes < 0 ? `${span} overdue` : `Due in ${span}`
}

/**
 * Follow-up label for tables and cards: "20h overdue", "Due now", "Today, 8:15 pm",
 * "Tomorrow, 9:00 am" or "Oct 9". Day boundaries use the lead's time zone.
 */
export function followUpLabel(iso: string, now: Date, timeZone = "America/New_York") {
  const minutes = (new Date(iso).getTime() - now.getTime()) / 60_000
  if (minutes < -5) return dueLabel(iso, now)
  if (minutes <= 5) return "Due now"
  const day = (d: Date | string) => formatDay(d, now, timeZone)
  const tomorrow = new Date(now.getTime() + 86_400_000)
  if (day(iso) === day(now)) return `Today, ${formatClock(iso, timeZone)}`
  if (day(iso) === day(tomorrow)) return `Tomorrow, ${formatClock(iso, timeZone)}`
  return day(iso)
}

export function formatDuration(seconds: number) {
  if (seconds <= 0) return "0:00"
  const m = Math.floor(seconds / 60)
  const s = String(seconds % 60).padStart(2, "0")
  return `${m}:${s}`
}

export const formatUsd = (value: number) =>
  `$${value.toLocaleString("en-US", { minimumFractionDigits: value % 1 ? 2 : 0, maximumFractionDigits: 2 })}`

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("")
