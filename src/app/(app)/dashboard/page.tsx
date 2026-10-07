import type { Metadata } from "next"
import Link from "next/link"
import { AlarmClockIcon, InboxIcon, UploadIcon, UsersIcon } from "lucide-react"

import { CountList, TrendChart } from "@/components/charts/crm-charts"
import { OwnerFilter } from "@/components/leads/owner-filter"
import { EmptyState } from "@/components/patterns/empty-state"
import { ErrorCard } from "@/components/patterns/error-card"
import { KpiStrip } from "@/components/patterns/kpi-strip"
import { StageBadge } from "@/components/patterns/stage-badge"
import { PageHeader } from "@/components/shell/page-header"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { AppRole, LeadStage, TrendRow } from "@/lib/database.types"
import { dueLabel, formatDay } from "@/lib/format"
import { loadCallers } from "@/lib/lead-detail"
import { OUTCOME_LABEL } from "@/lib/outcomes"
import { allowed, can } from "@/lib/roles"
import { requireArea, type Session } from "@/lib/session"
import { STAGE_META } from "@/lib/stages"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Dashboard" }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ACTIVE: LeadStage[] = ["new", "attempting", "callback", "interested", "consultation_booked", "consultation_done", "proposal_sent", "payment_pending", "enrolled"]

/** "Oct 7" for a yyyy-mm-dd business day. */
const dayLabel = (day: string, now: Date) => formatDay(`${day}T12:00:00Z`, now, "UTC")

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const session = await requireArea("dashboard")
  const role = session.profile.role
  if (role === "lead_gen") return <ImportDashboard session={session} />

  const { owner } = await searchParams
  const team = allowed(role, "seeTeam")
  // Admin: everyone. Sales manager: the team. Advisor: their own numbers.
  const ownerId = !team ? session.userId : typeof owner === "string" && UUID.test(owner) ? owner : null
  return <SalesDashboard role={role} team={team} ownerId={ownerId} />
}

async function loadSales(team: boolean, ownerId: string | null) {
  const supabase = await createClient()
  const now = new Date()
  let overdue = supabase
    .from("leads")
    .select("id, full_name, stage, next_follow_up_at, timezone, owner:profiles!leads_owner_id_fkey(full_name)")
    .eq("dnc", false)
    .not("stage", "in", "(enrolled,lost,invalid)")
    .lt("next_follow_up_at", now.toISOString())
    .order("next_follow_up_at", { ascending: true })
    .limit(8)
  if (ownerId) overdue = overdue.eq("owner_id", ownerId)

  const [kpis, trends, stages, outcomes, today, due, callers, imports] = await Promise.all([
    supabase.rpc("dashboard_kpis", { p_owner_id: ownerId }),
    supabase.rpc("dashboard_trends", { p_days: 14, p_owner_id: ownerId }),
    supabase.rpc("stage_counts", { p_owner_id: ownerId }),
    supabase.rpc("report_outcomes", { p_days: 30 }),
    team ? supabase.rpc("report_calls_by_day", { p_days: 1 }) : Promise.resolve({ data: [], error: null }),
    overdue,
    team ? loadCallers(supabase) : Promise.resolve([]),
    team
      ? supabase
          .from("import_batches")
          .select("id, list_name, rows_added, imported_at, status, vendor:vendors!import_batches_vendor_id_fkey(name)")
          .neq("status", "undone")
          .order("imported_at", { ascending: false })
          .limit(5)
      : Promise.resolve({ data: [], error: null }),
  ])
  return { kpis, trends, stages, outcomes, today, due, callers, imports, now }
}

type OverdueLead = {
  id: string
  full_name: string
  stage: LeadStage
  next_follow_up_at: string
  owner: { full_name: string } | null
}

async function SalesDashboard({ role, team, ownerId }: { role: AppRole; team: boolean; ownerId: string | null }) {
  const { kpis, trends, stages, outcomes, today, due, callers, imports, now } = await loadSales(team, ownerId)
  const scope = !team ? "Your numbers" : ownerId ? callers.find((c) => c.id === ownerId)?.full_name ?? "One advisor" : role === "admin" ? "Everyone" : "Whole team"
  const header = (
    <PageHeader
      title="Dashboard"
      breadcrumbs={[{ label: "Overview" }, { label: "Dashboard" }]}
      actions={team && <OwnerFilter callers={callers} value={ownerId} allLabel={role === "admin" ? "Everyone" : "Whole team"} />}
    />
  )

  if (kpis.error || !kpis.data || trends.error || stages.error) {
    return (
      <>
        {header}
        <ErrorCard what="the dashboard" />
      </>
    )
  }

  const k = kpis.data
  const t = (trends.data ?? []) as TrendRow[]
  const series = (key: "calls" | "connected" | "enrolled" | "warm" | "leads_added") => t.slice(-10).map((d) => Number(d[key]))
  const chart = t.map((d) => ({ day: dayLabel(d.day, now), Calls: Number(d.calls), Reached: Number(d.connected) }))
  const stageCounts = new Map((stages.data ?? []).map((s) => [s.stage, Number(s.leads)]))
  const openLeads = ACTIVE.filter((s) => s !== "enrolled").reduce((sum, s) => sum + (stageCounts.get(s) ?? 0), 0)
  const overdue = (due.data ?? []) as unknown as OverdueLead[]
  const callsToday = new Map<string, { name: string; calls: number; reached: number }>()
  for (const r of today.data ?? []) {
    const prev = callsToday.get(r.user_id) ?? { name: r.full_name, calls: 0, reached: 0 }
    callsToday.set(r.user_id, { name: r.full_name, calls: prev.calls + Number(r.calls), reached: prev.reached + Number(r.connected) })
  }
  const leaderboard = [...callsToday.values()].sort((a, b) => b.calls - a.calls)
  const outcomeTotal = (outcomes.data ?? []).reduce((s, o) => s + Number(o.calls), 0)

  return (
    <>
      {header}
      <p className="-mt-3 mb-5 text-sm text-muted-foreground">
        {scope} · today, {formatDay(now, now)}
      </p>

      {allowed(role, "assign") && k.unassigned > 0 && (
        <Alert tone="warning" className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <InboxIcon />
          <AlertDescription className="flex-1">
            <strong className="font-medium">{k.unassigned.toLocaleString()}</strong> {k.unassigned === 1 ? "lead is" : "leads are"} waiting in the Unassigned pool.
          </AlertDescription>
          <Button asChild size="sm" variant="outline" tone="warning">
            <Link href="/leads?owner=none">Assign them</Link>
          </Button>
        </Alert>
      )}

      <KpiStrip
        className="mb-6"
        items={[
          { label: "Calls due now", value: k.calls_due_now.toLocaleString(), tone: "primary", data: series("calls"), hint: "in the queue" },
          { label: "Calls logged today", value: k.calls_logged_today.toLocaleString(), tone: "secondary", data: series("calls") },
          { label: "Warm leads", value: k.warm_leads.toLocaleString(), tone: "warning", data: series("warm"), hint: "call back to booked" },
          { label: "Enrolled this month", value: k.enrolled_this_month.toLocaleString(), tone: "success", data: series("enrolled") },
        ]}
      />

      <div className="mb-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Calls, last 14 days</CardTitle>
              <CardDescription className="mt-1">Reached means the person picked up (not no answer, voicemail, busy or wrong number).</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {chart.some((d) => d.Calls > 0) ? (
              <TrendChart data={chart} index="day" categories={["Calls", "Reached"]} colors={["coral", "teal"]} className="h-64" />
            ) : (
              <EmptyState icon={<AlarmClockIcon />} title="No calls logged yet" description="Calls logged from Today's calls or a lead show up here." />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Pipeline now</CardTitle>
              <CardDescription className="mt-1">{openLeads.toLocaleString()} open leads</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <CountList
              data={ACTIVE.map((s) => ({
                name: STAGE_META[s].label,
                value: stageCounts.get(s) ?? 0,
                href: can(role, "leads") ? `/leads?stage=${s}${ownerId ? `&owner=${ownerId}` : ""}` : undefined,
              }))}
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className={team ? "" : "xl:col-span-2"}>
          <CardHeader className="flex-row items-center justify-between gap-3">
            <div>
              <CardTitle>Overdue follow-ups</CardTitle>
              <CardDescription className="mt-1">{k.overdue.toLocaleString()} more than a day late</CardDescription>
            </div>
            <Button asChild size="sm" variant="outline">
              <Link href={ownerId && team ? `/calls?owner=${ownerId}` : "/calls"}>Open queue</Link>
            </Button>
          </CardHeader>
          <CardContent className="px-2 sm:px-3">
            {overdue.length === 0 ? (
              <EmptyState icon={<AlarmClockIcon />} tone="success" title="Nothing overdue" description="Every follow-up is on time." className="py-8" />
            ) : (
              <ul className="flex flex-col" data-testid="overdue-list">
                {overdue.map((l) => (
                  <li key={l.id}>
                    <Link href={`?lead=${l.id}${ownerId && team ? `&owner=${ownerId}` : ""}`} scroll={false} className="flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-muted/60">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-foreground">{l.full_name}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {team ? `${l.owner?.full_name ?? "Unassigned"} · ` : ""}
                          <span className="text-destructive-fg">{dueLabel(l.next_follow_up_at, now)}</span>
                        </span>
                      </span>
                      <StageBadge stage={l.stage} size="sm" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {team && (
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Calls today by person</CardTitle>
                <CardDescription className="mt-1">Logged since midnight Eastern</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {leaderboard.length === 0 ? (
                <EmptyState icon={<UsersIcon />} title="No calls yet today" className="py-8" />
              ) : (
                <ul className="flex flex-col gap-3">
                  {leaderboard.map((p) => (
                    <li key={p.name} className="flex items-center justify-between gap-3 text-sm">
                      <span className="truncate text-foreground">{p.name}</span>
                      <span className="shrink-0 text-muted-foreground tabular">
                        <strong className="font-medium text-foreground">{p.calls}</strong> calls · {p.reached} reached
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Call outcomes</CardTitle>
              <CardDescription className="mt-1">Last 30 days · {outcomeTotal.toLocaleString()} calls</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {outcomeTotal === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No calls in the last 30 days.</p>
            ) : (
              <CountList sort data={(outcomes.data ?? []).map((o) => ({ name: OUTCOME_LABEL[o.outcome], value: Number(o.calls) }))} />
            )}
          </CardContent>
        </Card>

        {team && (imports.data?.length ?? 0) > 0 && (
          <Card className="xl:col-span-3">
            <CardHeader className="flex-row items-center justify-between gap-3">
              <CardTitle>Recent imports</CardTitle>
              <Button asChild size="sm" variant="outline">
                <Link href="/import/history">Import history</Link>
              </Button>
            </CardHeader>
            <CardContent className="px-2 sm:px-3">
              <ul className="grid gap-1 md:grid-cols-2 xl:grid-cols-5">
                {(imports.data as unknown as { id: string; list_name: string; rows_added: number; imported_at: string; vendor: { name: string } | null }[]).map((b) => (
                  <li key={b.id}>
                    <Link href={`/leads?batch=${b.id}`} className="block rounded-lg px-3 py-2.5 transition-colors hover:bg-muted/60">
                      <span className="block truncate text-sm font-medium text-foreground">{b.list_name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {b.rows_added.toLocaleString()} leads · {b.vendor?.name ?? "No vendor"} · {formatDay(b.imported_at, now)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </div>
    </>
  )
}

// ─── Lead generation specialist: import stats only ─────────────────────────────

async function loadImports() {
  const supabase = await createClient()
  const now = new Date()
  // RLS limits every one of these to the specialist's own imports.
  const [stats, trends, stages, batches, daily] = await Promise.all([
    supabase.rpc("import_stats", { p_days: 30 }),
    supabase.rpc("dashboard_trends", { p_days: 14 }),
    supabase.rpc("stage_counts", {}),
    supabase
      .from("import_batches")
      .select("id, list_name, file_name, rows_total, rows_added, rows_duplicate, rows_in_file_duplicate, rows_missing_contact, imported_at, status, vendor:vendors!import_batches_vendor_id_fkey(name)")
      .order("imported_at", { ascending: false })
      .limit(6),
    supabase
      .from("import_batches")
      .select("imported_at, rows_added, rows_duplicate, rows_in_file_duplicate, rows_missing_contact")
      .gte("imported_at", new Date(now.getTime() - 15 * 86_400_000).toISOString()),
  ])
  return { stats, trends, stages, batches, daily, now }
}

type RecentBatch = {
  id: string
  list_name: string
  file_name: string
  rows_total: number
  rows_added: number
  rows_duplicate: number
  rows_in_file_duplicate: number
  rows_missing_contact: number
  imported_at: string
  status: string
  vendor: { name: string } | null
}

async function ImportDashboard({ session }: { session: Session }) {
  const { stats, trends, stages, batches, daily, now } = await loadImports()
  const header = (
    <PageHeader
      title="Dashboard"
      breadcrumbs={[{ label: "Overview" }, { label: "Dashboard" }]}
      actions={
        <Button asChild size="sm">
          <Link href="/import">
            <UploadIcon />
            Import leads
          </Link>
        </Button>
      }
    />
  )
  if (stats.error || !stats.data || trends.error || batches.error) {
    return (
      <>
        {header}
        <ErrorCard what="your import stats" />
      </>
    )
  }

  const s = stats.data
  const t = (trends.data ?? []) as TrendRow[]
  const added = t.map((d) => Number(d.leads_added))
  // Per-day sparklines for the batch counts, bucketed by Eastern day like dashboard_trends.
  const easternDay = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" })
  const perDay = (pick: (b: NonNullable<typeof daily.data>[number]) => number) =>
    t.map((d) => (daily.data ?? []).filter((b) => easternDay.format(new Date(b.imported_at)) === d.day).reduce((sum, b) => sum + pick(b), 0))
  const quality = s.rows_total ? Math.round((s.rows_added / s.rows_total) * 100) : 0
  const recent = (batches.data ?? []) as unknown as RecentBatch[]
  const stageCounts = (stages.data ?? []).filter((r) => Number(r.leads) > 0)

  return (
    <>
      {header}
      <p className="-mt-3 mb-5 text-sm text-muted-foreground">
        {session.profile.full_name.split(" ")[0]}, here are your imports from the last 30 days.
      </p>

      <KpiStrip
        className="mb-6"
        items={[
          { label: "Files imported", value: Number(s.batches).toLocaleString(), tone: "primary", data: perDay(() => 1) },
          { label: "Leads added", value: Number(s.rows_added).toLocaleString(), tone: "success", data: added, hint: `${quality}% of rows` },
          { label: "Duplicates skipped", value: Number(s.rows_duplicate).toLocaleString(), tone: "warning", data: perDay((b) => b.rows_duplicate + b.rows_in_file_duplicate) },
          { label: "Missing contact", value: Number(s.rows_missing_contact).toLocaleString(), tone: "destructive", data: perDay((b) => b.rows_missing_contact) },
        ]}
      />

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex-row items-center justify-between gap-3">
            <CardTitle>Recent imports</CardTitle>
            <Button asChild size="sm" variant="outline">
              <Link href="/import/history">Import history</Link>
            </Button>
          </CardHeader>
          <CardContent className="px-2 sm:px-3">
            {recent.length === 0 ? (
              <EmptyState
                icon={<UploadIcon />}
                title="No imports yet"
                description="Upload a vendor's CSV or Excel file. Duplicates are skipped for you."
                action={
                  <Button asChild>
                    <Link href="/import">Import a file</Link>
                  </Button>
                }
              />
            ) : (
              <ul className="flex flex-col">
                {recent.map((b) => (
                  <li key={b.id}>
                    <Link href={`/leads?batch=${b.id}`} className="flex flex-col gap-1 rounded-lg px-3 py-3 transition-colors hover:bg-muted/60 sm:flex-row sm:items-center sm:gap-4">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-foreground">{b.list_name}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {b.vendor?.name ?? "No vendor"} · {formatDay(b.imported_at, now)}
                          {b.status === "undone" ? " · undone" : ""}
                        </span>
                      </span>
                      <span className="flex shrink-0 gap-3 text-xs text-muted-foreground tabular">
                        <span>
                          <strong className="font-medium text-success-fg">{b.rows_added.toLocaleString()}</strong> added
                        </span>
                        <span>{(b.rows_duplicate + b.rows_in_file_duplicate).toLocaleString()} dupes</span>
                        <span>{b.rows_missing_contact.toLocaleString()} no contact</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Where your leads are now</CardTitle>
              <CardDescription className="mt-1">Stage of every lead you imported</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {stageCounts.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No leads yet.</p>
            ) : (
              <CountList data={stageCounts.map((r) => ({ name: STAGE_META[r.stage].label, value: Number(r.leads) }))} />
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-3">
          <CardHeader>
            <CardTitle>Leads added, last 14 days</CardTitle>
          </CardHeader>
          <CardContent>
            <TrendChart data={t.map((d) => ({ day: dayLabel(d.day, now), "Leads added": Number(d.leads_added) }))} index="day" categories={["Leads added"]} colors={["teal"]} legend={false} className="h-56" />
          </CardContent>
        </Card>
      </div>
    </>
  )
}
