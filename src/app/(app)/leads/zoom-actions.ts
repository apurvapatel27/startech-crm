"use server"

import { refresh } from "next/cache"
import { z } from "zod"

import { must, run, type Result } from "@/lib/action-result"
import type { LeadStage } from "@/lib/database.types"
import { dialCheck } from "@/lib/dialing"
import { ActionError, requireAction } from "@/lib/session"
import { createClient } from "@/lib/supabase/server"

// Calling through Zoom Phone Smart Embed. The browser asks here before dialing (so the rules
// hold even if the page is out of date), then saves the call when Zoom says it ended.

export type DialTarget = {
  number: string
  lead: { id: string; full_name: string; timezone: string | null; stage: LeadStage }
}

export async function prepareZoomCall(input: { leadId: string }): Promise<Result<DialTarget>> {
  return run(async () => {
    const leadId = z.string().uuid().parse(input.leadId)
    await requireAction("logCalls")
    const supabase = await createClient()
    const { data: lead } = await supabase.from("leads").select("id, full_name, phone_e164, dnc, timezone, stage").eq("id", leadId).maybeSingle()
    if (!lead) throw new ActionError("Lead not found, or it isn't assigned to you.")
    const check = dialCheck(lead, new Date())
    if (!check.ok) throw new ActionError(check.reason)
    return { number: lead.phone_e164!, lead: { id: lead.id, full_name: lead.full_name, timezone: check.timeZone, stage: lead.stage } }
  })
}

const recordInput = z.object({
  leadId: z.string().uuid(),
  zoomCallId: z.string().trim().min(1).max(200),
  startedAt: z.string().datetime({ offset: true }),
  durationSec: z.number().int().min(0).max(24 * 3600).nullable(),
  direction: z.enum(["outbound", "inbound"]).default("outbound"),
})

/** Saves a call when it ends; returns the row to put the outcome on (null when already logged). */
export async function recordZoomCall(input: z.input<typeof recordInput>): Promise<Result<{ callId: string; needsOutcome: boolean }>> {
  return run(async () => {
    const v = recordInput.parse(input)
    await requireAction("logCalls")
    const supabase = await createClient()
    const [row] = must(
      await supabase.rpc("record_zoom_call", {
        p_lead_id: v.leadId,
        p_zoom_call_id: v.zoomCallId,
        p_started_at: v.startedAt,
        p_duration_sec: v.durationSec,
        p_direction: v.direction,
      }),
    )
    if (!row) throw new ActionError("Couldn't save the call.")
    refresh()
    return { callId: row.call_id, needsOutcome: row.outcome === null }
  })
}

export async function saveZoomRecording(input: { zoomCallId: string; url: string }): Promise<Result<boolean>> {
  return run(async () => {
    const v = z.object({ zoomCallId: z.string().trim().min(1).max(200), url: z.string().url().max(2000) }).parse(input)
    await requireAction("logCalls")
    const supabase = await createClient()
    const saved = must(await supabase.rpc("set_call_recording", { p_zoom_call_id: v.zoomCallId, p_url: v.url }))
    refresh()
    return saved
  })
}
