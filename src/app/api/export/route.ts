import { NextResponse, type NextRequest } from "next/server"

import { applyFilters, parseFilters } from "@/lib/lead-filters"
import { allowed } from "@/lib/roles"
import { getSession } from "@/lib/session"
import { createClient } from "@/lib/supabase/server"

// CSV export of the All leads view (same filters). Admin and Sales manager only; the
// database function log_export re-checks the role and writes the export to the audit log.

const MAX_ROWS = 50_000
const PAGE = 1000

const COLUMNS =
  "id, full_name, phone_e164, email, linkedin_url, university, grad_date, target_role, visa_status, market, timezone, stage, attempts, last_called_at, next_follow_up_at, dnc, notes, created_at, owner:profiles!leads_owner_id_fkey(full_name), vendor:vendors!leads_vendor_id_fkey(name), batch:import_batches!leads_batch_id_fkey(list_name)"

const HEADER = [
  "Name",
  "Phone",
  "Email",
  "LinkedIn",
  "University",
  "Graduated",
  "Target role",
  "Visa",
  "Market",
  "Time zone",
  "Stage",
  "Advisor",
  "Vendor",
  "List",
  "Attempts",
  "Last called",
  "Next follow-up",
  "Do not call",
  "Notes",
  "Added",
  "Lead ID",
]

/** Quotes a CSV cell and defuses spreadsheet formulas (=, +, -, @ at the start). */
function cell(value: unknown) {
  if (value === null || value === undefined) return ""
  let s = String(value)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

type Row = Record<string, unknown> & {
  owner: { full_name: string } | null
  vendor: { name: string } | null
  batch: { list_name: string } | null
}

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session?.profile.active) return NextResponse.json({ error: "Sign in first." }, { status: 401 })
  if (!allowed(session.profile.role, "export")) return NextResponse.json({ error: "Your role can't export leads." }, { status: 403 })

  const filters = parseFilters(request.nextUrl.searchParams)
  const supabase = await createClient()
  const rows: Row[] = []
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await applyFilters(supabase.from("leads").select(COLUMNS), filters).range(from, from + PAGE - 1)
    if (error) return NextResponse.json({ error: "Couldn't read the leads." }, { status: 500 })
    rows.push(...(data as unknown as Row[]))
    if (!data || data.length < PAGE) break
  }

  const { error: auditError } = await supabase.rpc("log_export", {
    p_rows: rows.length,
    p_filters: { ...filters, page: undefined },
  })
  if (auditError) return NextResponse.json({ error: "Your role can't export leads." }, { status: 403 })

  const lines = [HEADER.join(",")]
  for (const r of rows) {
    lines.push(
      [
        r.full_name,
        r.phone_e164,
        r.email,
        r.linkedin_url,
        r.university,
        r.grad_date,
        r.target_role,
        r.visa_status,
        r.market,
        r.timezone,
        r.stage,
        r.owner?.full_name,
        r.vendor?.name,
        r.batch?.list_name,
        r.attempts,
        r.last_called_at,
        r.next_follow_up_at,
        r.dnc ? "yes" : "no",
        r.notes,
        r.created_at,
        r.id,
      ]
        .map(cell)
        .join(","),
    )
  }

  const date = new Date().toISOString().slice(0, 10)
  // BOM so Excel opens UTF-8 names correctly.
  return new NextResponse(`﻿${lines.join("\r\n")}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="startech-leads-${date}.csv"`,
      "Cache-Control": "private, no-store",
    },
  })
}
