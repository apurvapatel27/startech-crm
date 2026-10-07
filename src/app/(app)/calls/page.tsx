import type { Metadata } from "next"
import { AlarmClockIcon, PhoneOutgoingIcon } from "lucide-react"

import { KpiStrip } from "@/components/patterns/kpi-strip"
import { StatCard } from "@/components/patterns/stat-card"
import { PageHeader } from "@/components/shell/page-header"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ErrorCard } from "@/components/patterns/error-card"
import { OwnerFilter } from "@/components/leads/owner-filter"
import { allowed } from "@/lib/roles"
import { loadCallers } from "@/lib/lead-detail"
import { requireArea } from "@/lib/session"
import { createClient } from "@/lib/supabase/server"
import { CallQueue } from "./call-queue"

export const metadata: Metadata = { title: "Today's calls" }

export default async function CallsPage({ searchParams }: PageProps<"/calls">) {
  const session = await requireArea("calls")
  const { owner } = await searchParams
  const role = session.profile.role
  const team = allowed(role, "seeTeam")
  // Advisors always get their own queue; managers see the team or one person.
  const ownerId = !team ? session.userId : typeof owner === "string" && /^[0-9a-f-]{36}$/i.test(owner) ? owner : null

  const supabase = await createClient()
  const [queue, kpis, trends, callers] = await Promise.all([
    supabase.rpc("call_queue", { p_owner_id: ownerId }),
    supabase.rpc("dashboard_kpis", { p_owner_id: ownerId }),
    supabase.rpc("dashboard_trends", { p_days: 10, p_owner_id: ownerId }),
    team ? loadCallers(supabase) : Promise.resolve([]),
  ])

  if (queue.error || kpis.error || trends.error || !kpis.data) {
    return (
      <>
        <PageHeader title="Today's calls" breadcrumbs={[{ label: "Calling" }, { label: "Today's calls" }]} />
        <ErrorCard what="today's call queue" />
      </>
    )
  }

  const k = kpis.data
  const t = trends.data ?? []
  const calls = t.reduce((s, d) => s + Number(d.calls), 0)
  const connected = t.reduce((s, d) => s + Number(d.connected), 0)
  const contactRate = calls ? Math.round((connected / calls) * 100) : 0
  const series = (key: "calls" | "connected" | "enrolled" | "warm") => t.map((d) => Number(d[key]))

  return (
    <>
      <PageHeader
        title="Today's calls"
        breadcrumbs={[{ label: "Calling" }, { label: "Today's calls" }]}
        stats={[
          { label: "Calls today", value: String(k.calls_logged_today), tone: "primary", data: series("calls") },
          { label: "Enrolled this month", value: String(k.enrolled_this_month), tone: "success", data: series("enrolled") },
        ]}
      />

      <KpiStrip
        className="mb-6"
        items={[
          { label: "Calls due now", value: String(k.calls_due_now), tone: "primary", data: series("calls"), hint: "in the queue" },
          { label: "Calls logged today", value: String(k.calls_logged_today), tone: "secondary", data: series("calls") },
          { label: "Warm leads", value: String(k.warm_leads), tone: "warning", data: series("warm"), hint: "call back + interested + booked" },
          { label: "Enrolled this month", value: String(k.enrolled_this_month), tone: "success", data: series("enrolled") },
        ]}
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
            <CardTitle>{team && !ownerId ? "Team queue" : ownerId === session.userId || !team ? "My queue" : "Queue"}</CardTitle>
            {team && <OwnerFilter callers={callers} value={ownerId} allLabel="Whole team" />}
          </CardHeader>
          <CardContent className="px-2 sm:px-3">
            <CallQueue rows={queue.data ?? []} showOwner={team && !ownerId} />
          </CardContent>
        </Card>
        <div className="grid content-start gap-6 sm:grid-cols-2 xl:grid-cols-1">
          <StatCard
            title="Overdue follow-ups"
            value={String(k.overdue)}
            tone={k.overdue > 0 ? "destructive" : "success"}
            icon={<AlarmClockIcon />}
            caption="More than a day late"
          />
          <StatCard
            title="Contact rate"
            value={`${contactRate}%`}
            tone="secondary"
            percent={contactRate}
            icon={<PhoneOutgoingIcon />}
            caption={`${connected} of ${calls} calls reached the person, last 10 days`}
          />
        </div>
      </div>
    </>
  )
}
