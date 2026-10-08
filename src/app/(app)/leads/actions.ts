"use server"

import { refresh } from "next/cache"
import { z } from "zod"

import { must, run, type Result } from "@/lib/action-result"
import type { LeadStage, LogCallResult } from "@/lib/database.types"
import { cleanLinkedIn } from "@/lib/normalize"
import { areaInfo, normalizePhone } from "@/lib/phone"
import { requireAction } from "@/lib/session"
import { STAGES } from "@/lib/stages"
import { createClient } from "@/lib/supabase/server"

// Every lead change goes through these Server Functions. Each re-checks the caller's role
// (Server Functions are plain POST requests), then RLS and the database functions check again.
// stage_history and audit_log rows are written by database triggers.

const uuid = z.string().uuid()
const ids = z.array(uuid).min(1, "Select at least one lead.").max(5000)
const stage = z.enum(STAGES)
const outcome = z.enum([
  "no_answer",
  "voicemail",
  "busy",
  "call_back",
  "interested",
  "consultation_booked",
  "not_interested",
  "wrong_number",
  "do_not_call",
])

const logCallInput = z.object({
  leadId: uuid,
  outcome,
  note: z.string().max(5000).optional(),
  followUpAt: z.string().datetime({ offset: true }).nullish(),
  durationSec: z.number().int().min(0).max(6 * 3600).nullish(),
  /** A Zoom call already saved for this lead, waiting for its outcome. */
  callId: uuid.nullish(),
})

export async function logCall(input: z.input<typeof logCallInput>): Promise<Result<LogCallResult>> {
  return run(async () => {
    const v = logCallInput.parse(input)
    await requireAction("logCalls")
    const supabase = await createClient()
    const data = must(
      await supabase.rpc("log_call", {
        p_lead_id: v.leadId,
        p_outcome: v.outcome,
        p_note: v.note?.trim() || null,
        p_follow_up_at: v.followUpAt ?? null,
        p_duration_sec: v.durationSec ?? null,
        p_call_id: v.callId ?? null,
      }),
    )
    refresh()
    return data
  })
}

export async function changeStage(input: { leadIds: string[]; stage: LeadStage; source?: "board" | "bulk" | "edit" }): Promise<Result<number>> {
  return run(async () => {
    const v = z.object({ leadIds: ids, stage, source: z.enum(["board", "bulk", "edit"]).default("edit") }).parse(input)
    await requireAction("editLeads")
    const supabase = await createClient()
    const count = must(await supabase.rpc("change_stage", { p_lead_ids: v.leadIds, p_stage: v.stage, p_source: v.source }))
    refresh()
    return count
  })
}

const text = (max: number) =>
  z
    .string()
    .max(max)
    .transform((s) => s.trim() || null)
    .nullish()

const leadEdit = z.object({
  id: uuid,
  full_name: z.string().trim().min(1, "Name is required.").max(200),
  phone: z.string().max(40).nullish(),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(320)
    .refine((s) => s === "" || z.string().email().safeParse(s).success, "Enter a valid email address.")
    .nullish(),
  linkedin_url: text(500),
  university: text(200),
  grad_date: text(40),
  target_role: text(200),
  visa_status: text(80),
  market: z.enum(["USA", "Canada"]).nullish(),
  timezone: text(64),
  next_follow_up_at: z.string().datetime({ offset: true }).nullish(),
  notes: text(10000),
  dnc: z.boolean().optional(),
})

export async function updateLead(input: z.input<typeof leadEdit>): Promise<Result<null>> {
  return run(async () => {
    const v = leadEdit.parse(input)
    await requireAction("editLeads")
    const phone = v.phone?.trim() ? normalizePhone(v.phone) : null
    if (v.phone?.trim() && !phone) throw new z.ZodError([{ code: "custom", path: ["phone"], message: "Enter a valid phone number." }])
    const email = v.email || null
    const linkedin = v.linkedin_url ? cleanLinkedIn(v.linkedin_url) : null
    if (v.linkedin_url && !linkedin)
      throw new z.ZodError([{ code: "custom", path: ["linkedin_url"], message: "Enter a LinkedIn profile link, like linkedin.com/in/name." }])
    if (!phone && !email) throw new z.ZodError([{ code: "custom", path: ["phone"], message: "A lead needs a phone number or an email." }])
    const inferred = areaInfo(phone)
    const supabase = await createClient()
    must(
      await supabase
        .from("leads")
        .update({
          full_name: v.full_name,
          phone_e164: phone,
          email,
          linkedin_url: linkedin,
          university: v.university,
          grad_date: v.grad_date,
          target_role: v.target_role,
          visa_status: v.visa_status,
          market: v.market ?? inferred.market,
          timezone: v.timezone ?? inferred.timezone,
          next_follow_up_at: v.next_follow_up_at ?? null,
          notes: v.notes,
          ...(v.dnc === undefined ? {} : { dnc: v.dnc }),
        })
        .eq("id", v.id)
        .select("id")
        .single(),
    )
    refresh()
    return null
  })
}

export async function assignLeads(input: { leadIds: string[]; ownerId: string | null }): Promise<Result<number>> {
  return run(async () => {
    const v = z.object({ leadIds: ids, ownerId: uuid.nullable() }).parse(input)
    await requireAction("assign")
    const supabase = await createClient()
    const count = must(await supabase.rpc("assign_leads", { p_lead_ids: v.leadIds, p_owner_id: v.ownerId }))
    refresh()
    return count
  })
}

/** Splits the given leads (or the whole Unassigned pool) evenly across active career advisors. */
export async function autoAssign(input: { leadIds?: string[] }): Promise<Result<{ full_name: string; assigned: number }[]>> {
  return run(async () => {
    const v = z.object({ leadIds: ids.optional() }).parse(input)
    await requireAction("assign")
    const supabase = await createClient()
    const rows = must(await supabase.rpc("auto_assign", { p_lead_ids: v.leadIds ?? null }))
    refresh()
    return rows.map((r) => ({ full_name: r.full_name, assigned: r.assigned }))
  })
}

export async function deleteLeads(input: { leadIds: string[] }): Promise<Result<number>> {
  return run(async () => {
    const v = z.object({ leadIds: ids }).parse(input)
    await requireAction("deleteLeads")
    const supabase = await createClient()
    const rows = must(await supabase.from("leads").delete().in("id", v.leadIds).select("id"))
    refresh()
    return rows.length
  })
}
