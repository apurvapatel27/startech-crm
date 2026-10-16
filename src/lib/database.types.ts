// Types for the Supabase schema in supabase/migrations, in the shape `supabase gen types`
// produces. Keep in step with the migrations when columns or functions change.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type AppRole = "admin" | "sales_manager" | "career_advisor" | "lead_gen"
export type LeadStage =
  | "new"
  | "attempting"
  | "callback"
  | "interested"
  | "consultation_booked"
  | "consultation_done"
  | "proposal_sent"
  | "payment_pending"
  | "enrolled"
  | "nurture"
  | "lost"
  | "invalid"
export type LeadMarket = "USA" | "Canada"
export type CallOutcome =
  | "no_answer"
  | "voicemail"
  | "busy"
  | "call_back"
  | "interested"
  | "consultation_booked"
  | "not_interested"
  | "wrong_number"
  | "do_not_call"

type Rel<Name extends string, Column extends string, Target extends string> = {
  foreignKeyName: Name
  columns: [Column]
  isOneToOne: false
  referencedRelation: Target
  referencedColumns: ["id"]
}

type Table<Row, Required extends keyof Row = never, Relationships extends unknown[] = []> = {
  Row: Row
  Insert: Partial<Row> & Pick<Row, Required>
  Update: Partial<Row>
  Relationships: Relationships
}

export type ProfileRow = {
  id: string
  full_name: string
  email: string
  role: AppRole
  active: boolean
  must_change_password: boolean
  zoom_user_id: string | null
  /** E.164, set by the user on My profile. */
  phone: string | null
  /** E.164 caller ID for Zoom calls from the CRM, set on My profile. Null: Zoom's default for the user. */
  zoom_caller_id: string | null
  /** Storage paths in the profile-images bucket ("<id>/avatar-….webp"). */
  avatar_path: string | null
  cover_path: string | null
  /** Light, dark or follow the device. */
  theme: "light" | "dark" | "system"
  /** Desktop sidebar collapsed to its icon rail. */
  sidebar_collapsed: boolean
  /** Set when the account was deleted; the row stays so history keeps the name. */
  deleted_at: string | null
  /** full_name, plus " (removed)" once deleted_at is set. Generated. */
  display_name: string
  created_at: string
  updated_at: string
}

export type VendorRow = {
  id: string
  name: string
  cost_per_lead_usd: number
  contact: string | null
  notes: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export type ImportBatchRow = {
  id: string
  vendor_id: string | null
  file_name: string
  sheet_name: string | null
  list_name: string
  rows_total: number
  rows_added: number
  rows_duplicate: number
  rows_in_file_duplicate: number
  rows_missing_contact: number
  rows_removed: number
  status: "importing" | "completed" | "undone"
  imported_by: string | null
  imported_at: string
  completed_at: string | null
  undone_at: string | null
  undone_by: string | null
}

export type LeadRow = {
  id: string
  full_name: string
  phone_e164: string | null
  email: string | null
  linkedin_url: string | null
  university: string | null
  grad_date: string | null
  target_role: string | null
  visa_status: string | null
  market: LeadMarket | null
  timezone: string | null
  stage: LeadStage
  owner_id: string | null
  vendor_id: string | null
  batch_id: string | null
  imported_by: string | null
  attempts: number
  last_called_at: string | null
  next_follow_up_at: string | null
  dnc: boolean
  notes: string | null
  created_at: string
  updated_at: string
}

export type CallRow = {
  id: string
  lead_id: string
  user_id: string | null
  direction: "outbound" | "inbound"
  started_at: string
  duration_sec: number | null
  /** Empty while a Zoom call waits for its outcome. */
  outcome: CallOutcome | null
  note: string | null
  stage_before: LeadStage | null
  stage_after: LeadStage | null
  follow_up_at: string | null
  zoom_call_id: string | null
  zoom_alt_id: string | null
  recording_url: string | null
  summary: string | null
  /** crm: logged by hand; zoom: placed from the CRM; zoom_webhook: made outside the CRM. */
  source: "crm" | "zoom" | "zoom_webhook"
  created_at: string
}

export type StageHistoryRow = {
  id: number
  lead_id: string
  from_stage: LeadStage | null
  to_stage: LeadStage
  changed_by: string | null
  changed_at: string
  source: string
}

export type AuditLogRow = {
  id: number
  user_id: string | null
  action: string
  entity: string
  entity_id: string | null
  details: Json
  created_at: string
}

export type QueueRow = {
  id: string
  full_name: string
  phone_e164: string | null
  email: string | null
  university: string | null
  visa_status: string | null
  target_role: string | null
  market: LeadMarket | null
  timezone: string | null
  stage: LeadStage
  owner_id: string | null
  owner_name: string | null
  attempts: number
  last_called_at: string | null
  next_follow_up_at: string | null
  created_at: string
  bucket: "warm" | "new" | "retry" | "later"
  rank: number
  linkedin_url: string | null
}

export type BoardRow = {
  id: string
  full_name: string
  university: string | null
  target_role: string | null
  visa_status: string | null
  timezone: string | null
  stage: LeadStage
  owner_id: string | null
  owner_name: string | null
  vendor_name: string | null
  attempts: number
  next_follow_up_at: string | null
  updated_at: string
  stage_total: number
}

export type Kpis = {
  calls_due_now: number
  calls_logged_today: number
  warm_leads: number
  enrolled_this_month: number
  overdue: number
  unassigned: number
}

export type TrendRow = { day: string; calls: number; connected: number; leads_added: number; enrolled: number; warm: number }

export type ImportStats = {
  batches: number
  rows_total: number
  rows_added: number
  rows_duplicate: number
  rows_missing_contact: number
}

export type VendorReportRow = {
  vendor_id: string
  vendor_name: string
  cost_per_lead_usd: number
  leads: number
  called: number
  contacted: number
  interested: number
  enrolled: number
  bad_data: number
  duplicates_skipped: number
  missing_contact: number
  spend_usd: number
  cost_per_enrollment_usd: number | null
  avg_hours_to_first_call: number | null
}

export type LogCallResult = {
  call_id: string
  stage_before: LeadStage
  stage: LeadStage
  attempts: number
  next_follow_up_at: string | null
  dnc: boolean
}

export type SheetSyncRow = {
  id: string
  spreadsheet_id: string
  spreadsheet_title: string
  sheet_id: number
  sheet_title: string
  mapping: Json
  vendor_id: string | null
  list_name: string
  batch_id: string | null
  enabled: boolean
  created_by: string | null
  created_at: string
  running_since: string | null
  last_synced_at: string | null
  last_status: "ok" | "partial" | "failed" | null
  last_error: string | null
}

export type SheetSyncLinkRow = { sync_id: string; lead_id: string; linked_at: string }

export type SheetSyncRunRow = {
  id: string
  sync_id: string
  trigger: "schedule" | "manual" | "setup"
  run_by: string | null
  started_at: string
  finished_at: string | null
  status: "running" | "ok" | "partial" | "failed"
  rows_added: number
  rows_updated: number
  rows_matched: number
  rows_skipped: number
  rows_errors: number
  messages: Json
  error: string | null
}

export type Database = {
  public: {
    Tables: {
      profiles: Table<ProfileRow, "id" | "full_name" | "email">
      vendors: Table<VendorRow, "name">
      import_batches: Table<
        ImportBatchRow,
        "file_name" | "list_name",
        [
          Rel<"import_batches_vendor_id_fkey", "vendor_id", "vendors">,
          Rel<"import_batches_imported_by_fkey", "imported_by", "profiles">,
          Rel<"import_batches_undone_by_fkey", "undone_by", "profiles">,
        ]
      >
      leads: Table<
        LeadRow,
        "full_name",
        [
          Rel<"leads_owner_id_fkey", "owner_id", "profiles">,
          Rel<"leads_imported_by_fkey", "imported_by", "profiles">,
          Rel<"leads_vendor_id_fkey", "vendor_id", "vendors">,
          Rel<"leads_batch_id_fkey", "batch_id", "import_batches">,
        ]
      >
      calls: Table<
        CallRow,
        "lead_id",
        [Rel<"calls_lead_id_fkey", "lead_id", "leads">, Rel<"calls_user_id_fkey", "user_id", "profiles">]
      >
      stage_history: Table<
        StageHistoryRow,
        "lead_id" | "to_stage",
        [Rel<"stage_history_lead_id_fkey", "lead_id", "leads">, Rel<"stage_history_changed_by_fkey", "changed_by", "profiles">]
      >
      audit_log: Table<AuditLogRow, "action" | "entity", [Rel<"audit_log_user_id_fkey", "user_id", "profiles">]>
      sheet_syncs: Table<
        SheetSyncRow,
        "spreadsheet_id" | "sheet_id" | "sheet_title" | "mapping" | "list_name",
        [
          Rel<"sheet_syncs_vendor_id_fkey", "vendor_id", "vendors">,
          Rel<"sheet_syncs_batch_id_fkey", "batch_id", "import_batches">,
          Rel<"sheet_syncs_created_by_fkey", "created_by", "profiles">,
        ]
      >
      sheet_sync_links: Table<
        SheetSyncLinkRow,
        "sync_id" | "lead_id",
        [Rel<"sheet_sync_links_sync_id_fkey", "sync_id", "sheet_syncs">, Rel<"sheet_sync_links_lead_id_fkey", "lead_id", "leads">]
      >
      sheet_sync_runs: Table<
        SheetSyncRunRow,
        "sync_id" | "trigger",
        [Rel<"sheet_sync_runs_sync_id_fkey", "sync_id", "sheet_syncs">, Rel<"sheet_sync_runs_run_by_fkey", "run_by", "profiles">]
      >
    }
    Views: { [_ in never]: never }
    Functions: {
      my_role: { Args: never; Returns: AppRole | null }
      log_call: {
        Args: {
          p_lead_id: string
          p_outcome: CallOutcome
          p_note?: string | null
          p_follow_up_at?: string | null
          p_duration_sec?: number | null
          p_call_id?: string | null
        }
        Returns: LogCallResult
      }
      record_zoom_call: {
        Args: { p_lead_id: string; p_zoom_call_id: string; p_started_at: string; p_duration_sec: number | null; p_direction?: string }
        Returns: { call_id: string; outcome: CallOutcome | null }[]
      }
      set_call_recording: { Args: { p_zoom_call_id: string; p_url: string }; Returns: boolean }
      zoom_webhook_call: { Args: { p: Json }; Returns: string | null }
      change_stage: { Args: { p_lead_ids: string[]; p_stage: LeadStage; p_source?: string }; Returns: number }
      assign_leads: { Args: { p_lead_ids: string[]; p_owner_id: string | null }; Returns: number }
      auto_assign: {
        Args: { p_lead_ids?: string[] | null }
        Returns: { owner_id: string; full_name: string; assigned: number }[]
      }
      call_queue: { Args: { p_owner_id?: string | null }; Returns: QueueRow[] }
      dashboard_kpis: { Args: { p_owner_id?: string | null }; Returns: Kpis }
      dashboard_trends: { Args: { p_days?: number; p_owner_id?: string | null }; Returns: TrendRow[] }
      import_stats: { Args: { p_days?: number }; Returns: ImportStats }
      pipeline_board: { Args: { p_owner_id?: string | null; p_per_stage?: number }; Returns: BoardRow[] }
      find_existing_contacts: {
        Args: { p_phones: string[]; p_emails: string[]; p_linkedins: string[] }
        Returns: { kind: "phone" | "email" | "linkedin"; value: string }[]
      }
      import_leads: { Args: { p_batch_id: string; p_rows: Json }; Returns: number }
      undo_import: { Args: { p_batch_id: string }; Returns: number }
      remove_user: { Args: { p_user_id: string; p_new_owner_id?: string | null }; Returns: number }
      log_export: { Args: { p_rows: number; p_filters: Json }; Returns: undefined }
      report_calls_by_day: {
        Args: { p_days?: number }
        Returns: { day: string; user_id: string; full_name: string; calls: number; connected: number }[]
      }
      report_funnel: { Args: never; Returns: { stage: LeadStage; leads: number }[] }
      stage_counts: { Args: { p_owner_id?: string | null }; Returns: { stage: LeadStage; leads: number }[] }
      report_outcomes: { Args: { p_days?: number }; Returns: { outcome: CallOutcome; calls: number }[] }
      report_vendors: { Args: never; Returns: VendorReportRow[] }
      sheet_sync_insert: {
        Args: { p_sync_id: string; p_rows: Json }
        Returns: { row_idx: number; new_lead_id: string | null; problem: string | null }[]
      }
      sheet_sync_prune_runs: { Args: never; Returns: number }
      sheet_sync_link: { Args: { p_sync_id: string; p_lead_ids: string[] }; Returns: number }
      sheet_sync_update: { Args: { p_rows: Json }; Returns: { out_lead_id: string; problem: string | null }[] }
      sheet_sync_status: {
        Args: { p_lead_ids: string[] }
        Returns: { lead_id: string; stage: string; owner_name: string | null; next_follow_up_at: string | null; last_outcome: string | null }[]
      }
    }
    Enums: {
      app_role: AppRole
      lead_stage: LeadStage
      lead_market: LeadMarket
      call_outcome: CallOutcome
    }
    CompositeTypes: { [_ in never]: never }
  }
}
