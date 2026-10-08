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
