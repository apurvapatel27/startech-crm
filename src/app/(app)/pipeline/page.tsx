import type { Metadata } from "next"
import Link from "next/link"
import { SquareKanbanIcon } from "lucide-react"

import { OwnerFilter } from "@/components/leads/owner-filter"
import { EmptyState } from "@/components/patterns/empty-state"
import { ErrorCard } from "@/components/patterns/error-card"
import { PageHeader } from "@/components/shell/page-header"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { loadCallers } from "@/lib/lead-detail"
import { allowed, can } from "@/lib/roles"
import { requireArea } from "@/lib/session"
import { createClient } from "@/lib/supabase/server"
import { Board } from "./board"

export const metadata: Metadata = { title: "Pipeline" }

const PER_STAGE = 50

export default async function PipelinePage({ searchParams }: PageProps<"/pipeline">) {
  const session = await requireArea("pipeline")
  const { owner } = await searchParams
  const role = session.profile.role
  const team = allowed(role, "seeTeam")
  const ownerId = !team ? session.userId : typeof owner === "string" && /^[0-9a-f-]{36}$/i.test(owner) ? owner : null

  const supabase = await createClient()
  const [board, callers] = await Promise.all([
    supabase.rpc("pipeline_board", { p_owner_id: ownerId, p_per_stage: PER_STAGE }),
    team ? loadCallers(supabase) : Promise.resolve([]),
  ])

  const header = (
    <PageHeader
      title="Pipeline"
      breadcrumbs={[{ label: "Calling" }, { label: team && !ownerId ? "Team pipeline" : "My pipeline" }]}
      actions={team ? <OwnerFilter callers={callers} value={ownerId} allLabel="Whole team" /> : undefined}
    />
  )

  if (board.error) {
    return (
      <>
        {header}
        <ErrorCard what="the pipeline" />
      </>
    )
  }

  const rows = board.data ?? []
  return (
    <>
      {header}
      {rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={<SquareKanbanIcon />}
            title={team ? "No leads yet" : "No leads assigned to you yet"}
            description={
              team
                ? "Import a vendor list, then assign the leads to your career advisors."
                : "Your Sales manager assigns leads to you. They appear here and in Today's calls."
            }
            action={
              can(role, "import") ? (
                <Button asChild>
                  <Link href="/import">Import leads</Link>
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <Board rows={rows} showOwner={team && !ownerId} perStage={PER_STAGE} />
      )}
    </>
  )
}
