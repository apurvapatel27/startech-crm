import { NextResponse, type NextRequest } from "next/server"

import { getSession } from "@/lib/session"
import { createClient } from "@/lib/supabase/server"
import { fetchRecording, isApiRecordingUrl, zoomApiConfigured } from "@/lib/zoom/api"

// Plays a call recording for someone allowed to see the call (RLS decides). Links from the
// Smart Embed open Zoom's recording page; links from webhooks need the API token, so the audio
// is streamed through here and never handed out.

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "Sign in first." }, { status: 401 })
  const supabase = await createClient()
  const { data } = await supabase.from("calls").select("recording_url").eq("id", id).maybeSingle()
  const url = data?.recording_url
  if (!url) return NextResponse.json({ error: "No recording for this call." }, { status: 404 })
  if (!isApiRecordingUrl(url)) return NextResponse.redirect(url)
  if (!zoomApiConfigured()) return NextResponse.json({ error: "Zoom isn't connected, so the recording can't be fetched." }, { status: 503 })

  const res = await fetchRecording(url)
  if (!res.ok || !res.body) return NextResponse.json({ error: "Zoom didn't return the recording." }, { status: 502 })
  return new NextResponse(res.body, {
    headers: {
      "Content-Type": res.headers.get("content-type") ?? "audio/mpeg",
      "Content-Disposition": `inline; filename="call-${id}.mp3"`,
      "Cache-Control": "private, no-store",
    },
  })
}
