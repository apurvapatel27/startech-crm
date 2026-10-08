import { NextResponse, type NextRequest } from "next/server"

import { normalizePhone } from "@/lib/phone"
import { createAdminClient } from "@/lib/supabase/server"
import { zoomUserEmail } from "@/lib/zoom/api"
import { parseZoomCallEvent, urlValidation, verifyZoomSignature, type ZoomCall } from "@/lib/zoom/webhook"

// Zoom Phone webhooks (Event Subscriptions in the Zoom Marketplace app). Logs calls made
// outside the CRM, matched to a lead by phone number, and saves recording links. Every request
// must carry Zoom's signature made with ZOOM_WEBHOOK_SECRET_TOKEN; the proxy lets this path
// through without a session.

type Admin = ReturnType<typeof createAdminClient>

/** The CRM user on our side of the call: by email, by a Zoom ID seen before, or by asking Zoom. */
async function crmUser(db: Admin, call: ZoomCall): Promise<string | null> {
  if (call.userEmail) {
    const { data } = await db.from("profiles").select("id").ilike("email", call.userEmail).maybeSingle()
    if (data) return data.id
  }
  if (!call.zoomUserId) return null
  const { data: known } = await db.from("profiles").select("id").eq("zoom_user_id", call.zoomUserId).maybeSingle()
  if (known) return known.id
  const email = await zoomUserEmail(call.zoomUserId)
  if (!email) return null
  const { data: found } = await db.from("profiles").select("id").ilike("email", email).maybeSingle()
  if (found) await db.from("profiles").update({ zoom_user_id: call.zoomUserId }).eq("id", found.id)
  return found?.id ?? null
}

export async function POST(request: NextRequest) {
  const secret = process.env.ZOOM_WEBHOOK_SECRET_TOKEN ?? ""
  const raw = await request.text()
  const ok = verifyZoomSignature({
    secret,
    timestamp: request.headers.get("x-zm-request-timestamp"),
    signature: request.headers.get("x-zm-signature"),
    body: raw,
  })
  if (!ok) return NextResponse.json({ error: "Bad signature." }, { status: 401 })

  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return NextResponse.json({ error: "Not JSON." }, { status: 400 })
  }
  const event = body as { event?: string; payload?: { plainToken?: string } }
  if (event.event === "endpoint.url_validation" && typeof event.payload?.plainToken === "string") {
    return NextResponse.json(urlValidation(secret, event.payload.plainToken))
  }

  const db = createAdminClient()
  let saved = 0
  let skipped = 0
  for (const call of parseZoomCallEvent(body)) {
    const phone = normalizePhone(call.externalNumber ?? "")
    if (!phone) {
      skipped++
      continue
    }
    const { data, error } = await db.rpc("zoom_webhook_call", {
      p: {
        zoom_call_id: call.zoomCallId,
        phone,
        user_id: await crmUser(db, call),
        direction: call.direction,
        started_at: call.startedAt,
        duration_sec: call.durationSec,
        recording_url: call.recordingUrl,
      },
    })
    if (error) {
      console.error("zoom webhook", error)
      return NextResponse.json({ error: "Couldn't save the call." }, { status: 500 })
    }
    if (data) saved++
    else skipped++
  }
  return NextResponse.json({ saved, skipped })
}
