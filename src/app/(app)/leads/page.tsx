import type { Metadata } from "next"

import { ErrorCard } from "@/components/patterns/error-card"
import { PageHeader } from "@/components/shell/page-header"
import { applyFilters, PAGE_SIZE, parseFilters } from "@/lib/lead-filters"
import { loadCallers } from "@/lib/lead-detail"
import { allowed } from "@/lib/roles"
import { requireArea } from "@/lib/session"
import { createClient } from "@/lib/supabase/server"
import { LeadsTable, type LeadListRow } from "./leads-table"

export const metadata: Metadata = { title: "All leads" }

const COLUMNS =
  "id, full_name, phone_e164, email, linkedin_url, university, visa_status, market, timezone, stage, owner_id, vendor_id, batch_id, attempts, next_follow_up_at, last_called_at, dnc, created_at, owner:profiles!leads_owner_id_fkey(full_name, avatar_path), vendor:vendors!leads_vendor_id_fkey(name)"

export default async function LeadsPage({ searchParams }: PageProps<"/leads">) {
  const session = await requireArea("leads")
  const role = session.profile.role
  const filters = parseFilters(await searchParams)
  const supabase = await createClient()
  const from = (filters.page - 1) * PAGE_SIZE

  const [leads, vendors, callers, unassigned, batch] = await Promise.all([
    applyFilters(supabase.from("leads").select(COLUMNS, { count: "exact" }), filters).range(from, from + PAGE_SIZE - 1),
    supabase.from("vendors").select("id, name").order("name"),
    allowed(role, "assign") ? loadCallers(supabase) : Promise.resolve([]),
    allowed(role, "assign")
      ? supabase.from("leads").select("id", { count: "exact", head: true }).is("owner_id", null).not("stage", "in", "(enrolled,lost,invalid)")
      : Promise.resolve({ count: 0 }),
    filters.batch ? supabase.from("import_batches").select("list_name, file_name").eq("id", filters.batch).maybeSingle() : Promise.resolve({ data: null }),
  ])

  const title = role === "lead_gen" ? "My imported leads" : role === "career_advisor" ? "My leads" : "All leads"
  const header = <PageHeader title={title} breadcrumbs={[{ label: "Leads" }, { label: title }]} />

  if (leads.error) {
    return (
      <>
        {header}
        <ErrorCard what="leads" />
      </>
    )
  }

  return (
    <>
      {header}
      <LeadsTable
        rows={(leads.data ?? []) as unknown as LeadListRow[]}
        total={leads.count ?? 0}
        filters={filters}
        vendors={vendors.data ?? []}
        callers={callers}
        unassignedCount={unassigned.count ?? 0}
        batchLabel={batch.data ? `${batch.data.list_name} (${batch.data.file_name})` : null}
      />
    </>
  )
}
