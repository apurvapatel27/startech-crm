"use server"

import { refresh } from "next/cache"
import { z } from "zod"

import { must, run, type Result } from "@/lib/action-result"
import type { VendorRow } from "@/lib/database.types"
import { requireAction } from "@/lib/session"
import { createClient } from "@/lib/supabase/server"

// Vendors: Admin, Sales manager and Lead gen add and edit; only Admin deletes.
// The vendors_audit trigger writes every change to audit_log.

const vendorInput = z.object({
  name: z.string().trim().min(1, "Enter the vendor's name.").max(120),
  cost_per_lead_usd: z.coerce.number().min(0, "Cost can't be negative.").max(10_000).default(0),
  contact: z.string().trim().max(200).nullish(),
  notes: z.string().trim().max(2000).nullish(),
})

export async function createVendor(input: z.input<typeof vendorInput>): Promise<Result<VendorRow>> {
  return run(async () => {
    const v = vendorInput.parse(input)
    await requireAction("vendors")
    const supabase = await createClient()
    const data = must<VendorRow>(
      await supabase
        .from("vendors")
        .insert({ name: v.name, cost_per_lead_usd: v.cost_per_lead_usd, contact: v.contact || null, notes: v.notes || null })
        .select()
        .single(),
    )
    refresh()
    return data
  })
}

export async function updateVendor(id: string, input: z.input<typeof vendorInput>): Promise<Result<VendorRow>> {
  return run(async () => {
    const vid = z.string().uuid().parse(id)
    const v = vendorInput.parse(input)
    await requireAction("vendors")
    const supabase = await createClient()
    const data = must<VendorRow>(
      await supabase
        .from("vendors")
        .update({ name: v.name, cost_per_lead_usd: v.cost_per_lead_usd, contact: v.contact || null, notes: v.notes || null })
        .eq("id", vid)
        .select()
        .single(),
    )
    refresh()
    return data
  })
}

export async function deleteVendor(id: string): Promise<Result<null>> {
  return run(async () => {
    const vid = z.string().uuid().parse(id)
    await requireAction("deleteVendors")
    const supabase = await createClient()
    // Leads and batches keep their rows; their vendor becomes empty (on delete set null).
    must(await supabase.from("vendors").delete().eq("id", vid).select("id").single())
    refresh()
    return null
  })
}
