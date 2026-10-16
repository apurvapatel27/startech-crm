// Zoom Phone Smart Embed: where it lives and how its events describe a call.

export const ZOOM_ORIGIN = "https://applications.zoom.us"
export const ZOOM_EMBED_URL = `${ZOOM_ORIGIN}/integration/phone/embeddablephone/home`

/** Zoom sends lengths as seconds or "hh:mm:ss". */
export function parseZoomDuration(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return Math.max(0, Math.round(v))
  if (typeof v !== "string" || !v.trim()) return null
  if (/^\d+$/.test(v.trim())) return Number(v.trim())
  const parts = v.trim().split(":").map(Number)
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null
  return parts.reduce((total, n) => total * 60 + n, 0)
}

/** The last 10 digits, to compare a Zoom number with the lead's E.164. */
export const lastDigits = (s: unknown) => (typeof s === "string" ? s.replace(/\D/g, "").slice(-10) : "")

/** Zoom's own ready signal. Zoom sends zp-ready today; its docs name onZoomPhoneIframeApiReady. */
export const isZoomReady = (type: unknown) => type === "zp-ready" || type === "onZoomPhoneIframeApiReady"

/** "No available device" or a caller ID problem: the user's Zoom setup, not the CRM, is in the way. */
export const DEVICE_OR_CALLER_ID = /no available device|caller ?id/i

/**
 * Zoom's reason when an embed event reports a problem, else null. Zoom doesn't document error
 * events, so this reads any zp- event named like an error, or carrying one of the errors above.
 */
export function zoomErrorReason(event: { type?: unknown; data?: unknown }): string | null {
  const texts: string[] = []
  const walk = (v: unknown, depth: number) => {
    if (typeof v === "string") texts.push(v)
    else if (v && typeof v === "object" && depth < 4) Object.values(v).forEach((x) => walk(x, depth + 1))
  }
  walk(event.data, 0)
  const named = typeof event.type === "string" && /error|fail/i.test(event.type)
  const known = texts.find((t) => DEVICE_OR_CALLER_ID.test(t))
  if (!named && !known) return null
  const data = (event.data ?? {}) as Record<string, unknown>
  const message = [data.message, data.errorMessage, data.reason, data.error, data.msg, data.description].find((v) => typeof v === "string" && v)
  const reason = known ?? (message as string | undefined) ?? (typeof event.type === "string" ? event.type : "Unknown Zoom error")
  // Shown in the CRM and logged, so without numbers or emails.
  return String(redactZoomEvent(reason)).slice(0, 300)
}

const PERSONAL_KEY = /number|phone|caller|callee|name|email|contact|user|peer|display|address/i
const PHONE_TEXT = /\+?\d[\d\s().-]{5,}\d/g
const EMAIL_TEXT = /[^\s@]+@[^\s@]+\.[^\s@]+/g

/** A copy of a Zoom event safe for the browser console: no phone numbers, names or emails. */
export function redactZoomEvent(value: unknown, key = "", depth = 0): unknown {
  if (value === null || typeof value === "boolean") return value
  if (key && PERSONAL_KEY.test(key) && (typeof value === "string" || typeof value === "number")) return "[redacted]"
  // Zoom's IDs (callId, recordingId…) are long digit strings, not phone numbers; keep them.
  if (typeof value === "string" && /id$/i.test(key)) return value
  if (typeof value === "string") return value.replace(EMAIL_TEXT, "[redacted]").replace(PHONE_TEXT, "[redacted]")
  if (typeof value === "number") return value
  if (Array.isArray(value)) return depth > 5 ? "[…]" : value.map((v) => redactZoomEvent(v, key, depth + 1))
  if (typeof value === "object") {
    if (depth > 5) return "[…]"
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redactZoomEvent(v, k, depth + 1)]))
  }
  return undefined
}
