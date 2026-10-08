// Zoom Phone webhooks: signature checks and turning the call events into one shape. Kept free of
// network and database calls so it can be tested.
//
// Zoom signs each request: x-zm-signature = "v0=" + HMAC-SHA256(secret token,
// "v0:{x-zm-request-timestamp}:{raw body}") in hex. When the endpoint URL is saved, Zoom sends
// endpoint.url_validation and expects { plainToken, encryptedToken = HMAC-SHA256(secret, plainToken) }.

import { createHmac, timingSafeEqual } from "node:crypto"

/** Events to subscribe to in the Zoom app (older and newer names of the same call data). */
export const ZOOM_CALL_EVENTS = [
  "phone.caller_call_element_completed",
  "phone.callee_call_element_completed",
  "phone.caller_call_history_completed",
  "phone.callee_call_history_completed",
  "phone.caller_call_log_completed",
  "phone.callee_call_log_completed",
  "phone.recording_completed",
] as const

const MAX_SKEW_SECONDS = 300

const hmac = (secret: string, text: string) => createHmac("sha256", secret).update(text).digest("hex")

export function signZoomRequest(secret: string, timestamp: string, body: string) {
  return `v0=${hmac(secret, `v0:${timestamp}:${body}`)}`
}

export function verifyZoomSignature({
  secret,
  timestamp,
  signature,
  body,
  now = Date.now(),
}: {
  secret: string
  timestamp: string | null
  signature: string | null
  body: string
  now?: number
}) {
  if (!secret || !timestamp || !signature || !/^\d+$/.test(timestamp)) return false
  // Zoom sends seconds; accept milliseconds too.
  const ts = Number(timestamp) > 1e12 ? Number(timestamp) / 1000 : Number(timestamp)
  if (Math.abs(now / 1000 - ts) > MAX_SKEW_SECONDS) return false
  const expected = Buffer.from(signZoomRequest(secret, timestamp, body))
  const given = Buffer.from(signature)
  return expected.length === given.length && timingSafeEqual(expected, given)
}

export const urlValidation = (secret: string, plainToken: string) => ({ plainToken, encryptedToken: hmac(secret, plainToken) })

export type ZoomCall = {
  zoomCallId: string
  direction: "inbound" | "outbound"
  /** The other party's number as Zoom sent it (not yet E.164). */
  externalNumber: string | null
  startedAt: string | null
  durationSec: number | null
  recordingUrl: string | null
  /** The Zoom user on our side of the call. */
  zoomUserId: string | null
  userEmail: string | null
}

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v)
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null)
const first = (o: Obj, keys: string[]) => keys.map((k) => str(o[k])).find((v) => v !== null) ?? null

const ITEM_LISTS = ["call_elements", "call_logs", "call_history", "call_histories", "recordings"]

/** The calls in a Zoom Phone event, or [] for events we don't use. */
export function parseZoomCallEvent(body: unknown): ZoomCall[] {
  if (!isObj(body) || typeof body.event !== "string" || !(ZOOM_CALL_EVENTS as readonly string[]).includes(body.event)) return []
  const event = body.event
  const object = isObj(body.payload) && isObj(body.payload.object) ? body.payload.object : null
  if (!object) return []
  const list = ITEM_LISTS.map((k) => object[k]).find(Array.isArray) as unknown[] | undefined
  const items = list ?? [object]
  // The webhook names whose side it is: callee events are about an incoming call.
  const fallbackDirection = event.includes(".callee_") ? "inbound" : "outbound"

  return items.filter(isObj).flatMap((item) => {
    const zoomCallId = first(item, ["call_id", "call_history_uuid", "call_log_id", "id"])
    if (!zoomCallId) return []
    const direction = item.direction === "inbound" || item.direction === "outbound" ? item.direction : fallbackDirection
    const them = direction === "outbound" ? "callee" : "caller"
    const us = direction === "outbound" ? "caller" : "callee"
    const duration = Number(item.duration ?? item.call_duration)
    const recording = str(item.download_url) ?? str(item.recording_url)
    const owner = isObj(item.owner) && item.owner.type === "user" ? str(item.owner.id) : null
    return [
      {
        zoomCallId,
        direction,
        externalNumber: first(item, [`${them}_number`, `${them}_did_number`, `${them}_phone_number`]),
        startedAt: first(item, ["start_time", "date_time", "answer_time"]),
        durationSec: Number.isFinite(duration) && duration >= 0 ? Math.round(duration) : null,
        recordingUrl: recording && recording.startsWith("https://") ? recording : null,
        zoomUserId: str(item.user_id) ?? owner ?? str(object.user_id),
        userEmail: first(item, [`${us}_email`])?.toLowerCase() ?? null,
      },
    ]
  })
}
