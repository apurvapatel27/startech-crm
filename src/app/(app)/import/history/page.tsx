import type { Metadata } from "next"
import Link from "next/link"
import { HistoryIcon, UploadIcon } from "lucide-react"

import { EmptyState } from "@/components/patterns/empty-state"
import { ErrorCard } from "@/components/patterns/error-card"
import { PageHeader } from "@/components/shell/page-header"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { can } from "@/lib/roles"
import { requireArea } from "@/lib/session"
import { createClient } from "@/lib/supabase/server"
import { HistoryTable, type BatchItem } from "./history-table"

export const metadata: Metadata = { title: "Import history" }

const PAGE = 50

async function loadBatches(page: number) {
  const supabase = await createClient()
  // RLS: Admin and Sales manager see every batch, a Lead gen specialist their own.
  const res = await supabase
    .from("import_batches")
    .select(
      "id, file_name, sheet_name, list_name, rows_total, rows_added, rows_duplicate, rows_in_file_duplicate, rows_missing_contact, rows_removed, status, imported_at, imported_by, undone_at, vendor:vendors!import_batches_vendor_id_fkey(name), importer:profiles!import_batches_imported_by_fkey(full_name:display_name), undoer:profiles!import_batches_undone_by_fkey(full_name:display_name)",
      { count: "exact" },
    )
    .order("imported_at", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1)
  return { ...res, now: Date.now() }
}

export default async function ImportHistoryPage({ searchParams }: PageProps<"/import/history">) {
  const session = await requireArea("import_history")
  const { page: rawPage } = await searchParams
  const page = Math.max(1, Math.min(1000, Number(rawPage) || 1))
  const { data, error, count, now } = await loadBatches(page)
  const role = session.profile.role
  const header = (
    <PageHeader
      title="Import history"
      breadcrumbs={[{ label: "Leads" }, { label: "Import history" }]}
      actions={
        can(role, "import") && (
          <Button asChild size="sm">
            <Link href="/import">
              <UploadIcon />
              Import leads
            </Link>
          </Button>
        )
      }
    />
  )

  if (error) {
    return (
      <>
        {header}
        <ErrorCard what="import history" />
      </>
    )
  }

  const batches = (data ?? []) as unknown as BatchItem[]
  const total = count ?? batches.length

  return (
    <>
      {header}
      {batches.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={<HistoryIcon />}
              title="No imports yet"
              description="Every vendor file you import shows up here with its counts. You can undo an import for 24 hours."
              action={
                can(role, "import") && (
                  <Button asChild>
                    <Link href="/import">Import a file</Link>
                  </Button>
                )
              }
            />
          </CardContent>
        </Card>
      ) : (
        <HistoryTable batches={batches} now={now} userId={session.userId} role={role} page={page} pages={Math.max(1, Math.ceil(total / PAGE))} total={total} />
      )}
    </>
  )
}
