// Contact clean-up shared by imports, the lead editor and duplicate checks.

/** Lowercased, trimmed email, or null when it doesn't look like an email. */
export function normalizeEmail(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null
  const s = String(raw).trim().toLowerCase().replace(/^mailto:/, "")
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
