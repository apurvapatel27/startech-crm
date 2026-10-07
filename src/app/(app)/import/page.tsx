import type { Metadata } from "next"
import Link from "next/link"
import { HistoryIcon } from "lucide-react"

import { ErrorCard } from "@/components/patterns/error-card"
import { PageHeader } from "@/components/shell/page-header"
import { Button } from "@/components/ui/button"
import { requireArea } from "@/lib/session"
import { createClient } from "@/lib/supabase/server"
import { ImportWizard } from "./import-wizard"

export const metadata: Metadata = { title: "Import leads" }

export default async function ImportPage() {
  await requireArea("import")
  const supabase = await createClient()
  const { data: vendors, error } = await supabase.from("vendors").select("id, name").order("name")

  return (
    <>
      <PageHeader
        title="Import leads"
        breadcrumbs={[{ label: "Leads" }, { label: "Import leads" }]}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/import/history">
              <HistoryIcon />
              Import history
            </Link>
          </Button>
        }
      />
      {error ? <ErrorCard what="the vendor list" /> : <ImportWizard vendors={vendors ?? []} />}
    </>
  )
}
