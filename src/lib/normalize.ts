// Contact clean-up shared by imports, the lead editor and duplicate checks.

// Cells people type when there's nothing to put: N/A, NA, none, null, unknown, dashes, "?".
const PLACEHOLDER = /^(?:n\s*\.?\s*\/?\s*a\.?|none|nil|null|unknown|not (?:available|applicable)|no (?:email|phone|number)|[-–—_.?]+)$/i

/** The cell's trimmed text, or "" when it's a placeholder like "N/A" or "—". */
export function cellText(raw: unknown): string {
  const s = raw === null || raw === undefined ? "" : String(raw).trim()
  return PLACEHOLDER.test(s) ? "" : s
}

/** Lowercased email with stray spaces removed ("ana@gmail. com"), or null when it doesn't look like an email. */
export function normalizeEmail(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null
  const s = String(raw)
    .replace(/\s+/g, "")
    .toLowerCase()
    .replace(/^mailto:/, "")
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) && s.length <= 320 ? s : null
}

/**
 * Canonical LinkedIn profile URL, "https://www.linkedin.com/in/<handle>", from any profile URL
 * (country subdomains, query strings, trailing slashes) or a bare handle. Null when not LinkedIn.
 */
export function cleanLinkedIn(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null
  const s = String(raw).trim()
  if (!s) return null
  const m = s.match(/linkedin\.com\/(in|pub)\/([^/?#\s]+)/i)
  if (m) {
    let handle = m[2]!
    try {
      handle = decodeURIComponent(handle)
    } catch {
      // keep the raw handle
    }
    // Profile handles are letters, digits, "-" and "_" (older ones may have other letters or dots).
    if (!/^[\p{L}\p{N}_.-]{2,100}$/u.test(handle)) return null
    return `https://www.linkedin.com/${m[1]!.toLowerCase()}/${handle.toLowerCase()}`
  }
  if (/^[a-z0-9][a-z0-9-]{2,99}$/i.test(s)) return `https://www.linkedin.com/in/${s.toLowerCase()}`
  return null
}

/** Trimmed text, or null when empty. */
export function cleanText(raw: unknown, max = 500): string | null {
  if (raw === null || raw === undefined) return null
  const s = String(raw).replace(/\s+/g, " ").trim()
  return s ? s.slice(0, max) : null
}
