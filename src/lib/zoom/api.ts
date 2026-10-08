import "server-only"

// Zoom REST API through a Server-to-Server OAuth app (free with the Zoom account). Used to find
// which CRM user a webhook call belongs to and to stream recordings to people allowed to hear
// them. Needs ZOOM_ACCOUNT_ID, ZOOM_CLIENT_ID and ZOOM_CLIENT_SECRET.

let cached: { token: string; expires: number } | null = null

export const zoomApiConfigured = () => !!(process.env.ZOOM_ACCOUNT_ID && process.env.ZOOM_CLIENT_ID && process.env.ZOOM_CLIENT_SECRET)

async function token() {
  if (cached && cached.expires > Date.now() + 60_000) return cached.token
  const basic = Buffer.from(`${process.env.ZOOM_CLIENT_ID}:${process.env.ZOOM_CLIENT_SECRET}`).toString("base64")
  const res = await fetch(`https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(process.env.ZOOM_ACCOUNT_ID!)}`, {
    method: "POST",
    headers: { Authorization: `Basic ${basic}` },
    cache: "no-store",
  })
  if (!res.ok) throw new Error(`Zoom token request failed (${res.status})`)
  const body = (await res.json()) as { access_token: string; expires_in: number }
  cached = { token: body.access_token, expires: Date.now() + body.expires_in * 1000 }
  return cached.token
}

/** The email of a Zoom user, or null when it can't be looked up. */
export async function zoomUserEmail(zoomUserId: string): Promise<string | null> {
  if (!zoomApiConfigured()) return null
  try {
    const res = await fetch(`https://api.zoom.us/v2/users/${encodeURIComponent(zoomUserId)}`, {
      headers: { Authorization: `Bearer ${await token()}` },
      cache: "no-store",
    })
    if (!res.ok) return null
    const body = (await res.json()) as { email?: string }
    return body.email?.toLowerCase() ?? null
  } catch {
    return null
  }
}

/** Recording links from webhooks need the API token; Smart Embed links open Zoom's own page. */
export const isApiRecordingUrl = (url: string) => /^https:\/\/(api\.)?zoom\.us\/v2\/phone\/recording\/download\//.test(url)

export async function fetchRecording(url: string) {
  return fetch(url, { headers: { Authorization: `Bearer ${await token()}` }, cache: "no-store", redirect: "follow" })
}
