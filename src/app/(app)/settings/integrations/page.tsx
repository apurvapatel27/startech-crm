import type { Metadata } from "next"

import { ErrorCard } from "@/components/patterns/error-card"
import { requireArea } from "@/lib/session"
import { serviceAccountEmail } from "@/lib/sheets/google"
import { createClient } from "@/lib/supabase/server"
import { SheetsIntegration, type RunItem, type SyncItem } from "./sheets-integration"

export const metadata: Metadata = { title: "Integrations" }
// Connecting a sheet runs its first sync inside the Server Function.
export const maxDuration = 60

export default async function IntegrationsPage() {
  await requireArea("integrations")
  const supabase = await createClient()
  const [syncs, runs, vendors] = await Promise.all([
    supabase
      .from("sheet_syncs")
      .select(
        "id, spreadsheet_id, spreadsheet_title, sheet_id, sheet_title, mapping, vendor_id, list_name, enabled, running_since, last_synced_at, last_status, last_error, vendor:vendors!sheet_syncs_vendor_id_fkey(name)",
      )
      .order("created_at"),
    supabase
      .from("sheet_sync_runs")
      .select("id, sync_id, trigger, started_at, finished_at, status, rows_added, rows_updated, rows_matched, rows_skipped, rows_errors, messages, error, user:profiles!sheet_sync_runs_run_by_fkey(full_name:display_name)")
      .order("started_at", { ascending: false })
      .limit(50),
    supabase.from("vendors").select("id, name").order("name"),
  ])
  if (syncs.error || runs.error || vendors.error) return <ErrorCard what="the integrations" />

  return (
    <SheetsIntegration
      email={serviceAccountEmail()}
      syncs={syncs.data as unknown as SyncItem[]}
      runs={runs.data as unknown as RunItem[]}
      vendors={vendors.data}
      now={new Date().toISOString()}
    />
  )
}
