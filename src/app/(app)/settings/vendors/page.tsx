import type { Metadata } from "next"

import { ErrorCard } from "@/components/patterns/error-card"
import type { VendorRow } from "@/lib/database.types"
import { allowed } from "@/lib/roles"
import { requireArea } from "@/lib/session"
import { createClient } from "@/lib/supabase/server"
import { VendorsTable } from "./vendors-table"

export const metadata: Metadata = { title: "Vendors" }

export default async function VendorsPage() {
  const session = await requireArea("vendors")
  const supabase = await createClient()
  const [vendors, report] = await Promise.all([
    supabase.from("vendors").select("*").order("name"),
    // Lead counts per vendor across the whole CRM (aggregates only).
    supabase.rpc("report_vendors"),
  ])
  if (vendors.error) return <ErrorCard what="the vendor list" />
  const leads = new Map((report.data ?? []).map((r) => [r.vendor_id, Number(r.leads)]))
  return (
    <VendorsTable
      vendors={(vendors.data as VendorRow[]).map((v) => ({ ...v, leads: leads.get(v.id) ?? 0 }))}
      canDelete={allowed(session.profile.role, "deleteVendors")}
    />
  )
}
