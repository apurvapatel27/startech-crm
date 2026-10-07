import type { Metadata } from "next"

import { LeadMissing } from "@/components/leads/lead-drawer"
import { PageHeader } from "@/components/shell/page-header"
import { Card, CardContent } from "@/components/ui/card"
import { allowed } from "@/lib/roles"
import { loadCallers, loadLead } from "@/lib/lead-detail"
import { requireArea } from "@/lib/session"
import { createClient } from "@/lib/supabase/server"
import { LeadPageClient } from "./lead-page-client"

export const metadata: Metadata = { title: "Lead" }

export default async function LeadPage({ params }: PageProps<"/leads/[id]">) {
  const { id } = await params
  const session = await requireArea("leads")
  const role = session.profile.role
  const supabase = await createClient()
  const [bundle, callers] = await Promise.all([
    loadLead(supabase, id, { withHistory: allowed(role, "seeCallHistory") }),
    allowed(role, "assign") ? loadCallers(supabase) : Promise.resolve([]),
  ])

  return (
    <>
      <PageHeader
        title={bundle?.lead.full_name ?? "Lead"}
        breadcrumbs={[{ label: role === "lead_gen" ? "My imported leads" : "All leads", href: "/leads" }, { label: bundle?.lead.full_name ?? "Not found" }]}
      />
      <Card className="max-w-3xl">
        <CardContent>{bundle ? <LeadPageClient bundle={bundle} callers={callers} /> : <LeadMissing />}</CardContent>
      </Card>
    </>
  )
}
