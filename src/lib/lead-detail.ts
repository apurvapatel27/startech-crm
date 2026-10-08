// Loads one lead with its call history and stage changes. Works with the browser client (drawer)
// and the server client (/leads/[id]); RLS decides what comes back, so an advisor asking for
// someone else's lead gets nothing, and a lead gen specialist gets no calls or history.

import type { SupabaseClient } from "@supabase/supabase-js"

import type { CallRow, Database, LeadRow, StageHistoryRow } from "@/lib/database.types"

export type LeadDetail = LeadRow & {
  owner: { full_name: string; avatar_path: string | null } | null
  vendor: { name: string } | null
  batch: { list_name: string; file_name: string } | null
  importer: { full_name: string } | null
}

type Who = { full_name: string; avatar_path: string | null } | null
export type CallEntry = CallRow & { user: Who }
export type StageEntry = StageHistoryRow & { user: Who }

export type LeadBundle = { lead: LeadDetail; calls: CallEntry[]; history: StageEntry[] }

export async function loadLead(
  supabase: SupabaseClient<Database>,
  id: string,
  { withHistory }: { withHistory: boolean },
): Promise<LeadBundle | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const leadQuery = supabase
    .from("leads")
    .select(
      "*, owner:profiles!leads_owner_id_fkey(full_name, avatar_path), vendor:vendors!leads_vendor_id_fkey(name), batch:import_batches!leads_batch_id_fkey(list_name, file_name), importer:profiles!leads_imported_by_fkey(full_name:display_name)",
    )
    .eq("id", id)
    .maybeSingle()

  if (!withHistory) {
    const { data, error } = await leadQuery
    if (error) throw error
    return data ? { lead: data as LeadDetail, calls: [], history: [] } : null
  }

  const [lead, calls, history] = await Promise.all([
    leadQuery,
    supabase
      .from("calls")
      .select("*, user:profiles!calls_user_id_fkey(full_name:display_name, avatar_path)")
      .eq("lead_id", id)
      .order("started_at", { ascending: false })
      .limit(200),
    supabase
      .from("stage_history")
      .select("*, user:profiles!stage_history_changed_by_fkey(full_name:display_name, avatar_path)")
      .eq("lead_id", id)
      .order("changed_at", { ascending: false })
      .limit(200),
  ])
  if (lead.error) throw lead.error
  if (!lead.data) return null
  return {
    lead: lead.data as LeadDetail,
    calls: (calls.data ?? []) as CallEntry[],
    history: (history.data ?? []) as StageEntry[],
  }
}

// People who may have been removed are selected as display_name ("Name (removed)").

/** Active people who can own leads (Admin, Sales manager, Career advisor), for owner pickers. */
export async function loadCallers(supabase: SupabaseClient<Database>) {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, role")
    .eq("active", true)
    .in("role", ["admin", "sales_manager", "career_advisor"])
    .order("full_name")
  if (error) throw error
  return data
}

export type Caller = Awaited<ReturnType<typeof loadCallers>>[number]
