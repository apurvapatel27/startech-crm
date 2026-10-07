import type { Metadata } from "next"
import { BarChart3Icon, StoreIcon } from "lucide-react"

import { CountList, TrendChart } from "@/components/charts/crm-charts"
import { EmptyState } from "@/components/patterns/empty-state"
import { ErrorCard } from "@/components/patterns/error-card"
import { RangeFilter } from "@/components/patterns/range-filter"
import { StatCard } from "@/components/patterns/stat-card"
import { PageHeader } from "@/components/shell/page-header"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { AppRole, VendorReportRow } from "@/lib/database.types"
import { formatDay, formatUsd } from "@/lib/format"
import { RANGES } from "@/lib/ranges"
import { OUTCOME_LABEL } from "@/lib/outcomes"
import { allowed } from "@/lib/roles"
import { requireArea } from "@/lib/session"
import { STAGE_META } from "@/lib/stages"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Reports" }

const SERIES = ["coral", "teal", "navy", "gold", "violet", "green"] as const

// Admin and Sales manager: everything. Career advisor: their own activity.
// Lead gen specialist: vendor and import quality only.
export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const session = await requireArea("reports")
  const { days: rawDays } = await searchParams
  const days = (RANGES as readonly number[]).includes(Number(rawDays)) ? Number(rawDays) : 30
  const role = session.profile.role
  const header = (subtitle: string) => (
    <>
      <PageHeader title="Reports" breadcrumbs={[{ label: "Insights" }, { label: "Reports" }]} actions={<RangeFilter value={days} />} />
      <p className="-mt-3 mb-5 text-sm text-muted-foreground">{subtitle}</p>
    </>
  )

  if (role === "lead_gen") {
    const data = await loadQuality(days)
    if (data.error) return <>{header("Vendor and import quality")}<ErrorCard what="the vendor report" /></>
    return (
      <>
        {header("Vendor and import quality")}
        <QualityReport {...data} days={days} role={role} />
      </>
    )
  }

  const own = !allowed(role, "seeTeam")
  const data = await loadActivity(days, own ? session.userId : null)
  if (data.error) return <>{header(own ? "Your activity" : "Team activity")}<ErrorCard what="the reports" /></>

  return (
    <>
      {header(own ? "Your calls and leads" : role === "admin" ? "Everyone's activity" : "Team activity")}
      <ActivityReport {...data} own={own} />
      {!own && (
        <div className="mt-6">
          <VendorSection days={days} role={role} />
        </div>
      )}
    </>
  )
}

// ─── Activity (Admin, Sales manager, Career advisor) ───────────────────────────

async function loadActivity(days: number, userId: string | null) {
  const supabase = await createClient()
  const [byDay, funnel, outcomes] = await Promise.all([
    supabase.rpc("report_calls_by_day", { p_days: days }),
    supabase.rpc("report_funnel"),
    supabase.rpc("report_outcomes", { p_days: days }),
  ])
  const error = byDay.error ?? funnel.error ?? outcomes.error
  // An advisor's report counts only calls they logged themselves.
  const rows = (byDay.data ?? []).filter((r) => !userId || r.user_id === userId)
  return { error, rows, funnel: funnel.data ?? [], outcomes: outcomes.data ?? [], now: new Date() }
}

function ActivityReport({ rows, funnel, outcomes, own, now }: Awaited<ReturnType<typeof loadActivity>> & { own: boolean }) {
  const totalCalls = rows.reduce((s, r) => s + Number(r.calls), 0)
  const reached = rows.reduce((s, r) => s + Number(r.connected), 0)
  const callers = [...new Set(rows.map((r) => r.full_name))]
  const topCallers = callers
    .map((name) => ({ name, calls: rows.filter((r) => r.full_name === name).reduce((s, r) => s + Number(r.calls), 0) }))
    .sort((a, b) => b.calls - a.calls)
  const shown = topCallers.slice(0, SERIES.length).map((c) => c.name)
  const dayKeys = [...new Set(rows.map((r) => r.day))].sort()
  const chart = dayKeys.map((day) => {
    const point: Record<string, string | number> = { day: formatDay(`${day}T12:00:00Z`, now, "UTC") }
    for (const name of shown) point[name] = rows.filter((r) => r.day === day && r.full_name === name).reduce((s, r) => s + Number(r.calls), 0)
    if (callers.length > shown.length) point.Others = rows.filter((r) => r.day === day && !shown.includes(r.full_name)).reduce((s, r) => s + Number(r.calls), 0)
    return point
  })
  const categories = callers.length > shown.length ? [...shown, "Others"] : shown
  const started = Number(funnel.find((f) => f.stage === "new")?.leads ?? 0)
  const enrolled = Number(funnel.find((f) => f.stage === "enrolled")?.leads ?? 0)
  const interested = Number(funnel.find((f) => f.stage === "interested")?.leads ?? 0)

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Calls logged" value={totalCalls.toLocaleString()} tone="primary" />
        <StatCard title="Reached" value={reached.toLocaleString()} tone="secondary" percent={totalCalls ? Math.round((reached / totalCalls) * 100) : 0} caption="of calls" />
        <StatCard title="Got to Interested" value={interested.toLocaleString()} tone="info" percent={started ? Math.round((interested / started) * 100) : 0} caption="of all leads" />
        <StatCard title="Enrolled" value={enrolled.toLocaleString()} tone="success" percent={started ? Math.round((enrolled / started) * 100) : 0} caption="of all leads" />
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>{own ? "Your calls per day" : "Calls per person per day"}</CardTitle>
            <CardDescription className="mt-1">Business days, US Eastern</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {totalCalls === 0 ? (
            <EmptyState icon={<BarChart3Icon />} title="No calls in this period" description="Pick a longer range, or log calls from Today's calls." />
          ) : (
            <TrendChart data={chart} index="day" categories={categories} colors={[...SERIES]} type="stacked" className="h-72" legend={!own} />
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Funnel</CardTitle>
              <CardDescription className="mt-1">{own ? "Your leads" : "All leads"} that ever reached each stage</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {started === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No leads yet.</p>
            ) : (
              <CountList data={funnel.map((f) => ({ name: STAGE_META[f.stage].label, value: Number(f.leads) }))} />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Call outcomes</CardTitle>
              <CardDescription className="mt-1">{own ? "Calls on your leads" : "All calls"} in this period</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {outcomes.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No calls in this period.</p>
            ) : (
              <CountList sort data={outcomes.map((o) => ({ name: OUTCOME_LABEL[o.outcome], value: Number(o.calls) }))} />
            )}
          </CardContent>
        </Card>
      </div>

      {!own && topCallers.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>By person</CardTitle>
          </CardHeader>
          <CardContent className="px-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead className="text-right">Calls</TableHead>
                    <TableHead className="text-right">Reached</TableHead>
                    <TableHead className="text-right">Reach rate</TableHead>
                    <TableHead className="text-right">Calls per day</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {topCallers.map((c) => {
                    const mine = rows.filter((r) => r.full_name === c.name)
                    const got = mine.reduce((s, r) => s + Number(r.connected), 0)
                    const activeDays = new Set(mine.map((r) => r.day)).size
                    return (
                      <TableRow key={c.name}>
                        <TableCell className="font-medium">{c.name}</TableCell>
                        <TableCell className="text-right tabular">{c.calls.toLocaleString()}</TableCell>
                        <TableCell className="text-right tabular">{got.toLocaleString()}</TableCell>
                        <TableCell className="text-right tabular">{c.calls ? Math.round((got / c.calls) * 100) : 0}%</TableCell>
                        <TableCell className="text-right tabular">{activeDays ? Math.round(c.calls / activeDays) : 0}</TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

// ─── Vendor and import quality (Admin, Sales manager, Lead gen) ────────────────

async function loadQuality(days: number) {
  const supabase = await createClient()
  const [vendors, stats] = await Promise.all([supabase.rpc("report_vendors"), supabase.rpc("import_stats", { p_days: days })])
  return { error: vendors.error ?? stats.error, vendors: (vendors.data ?? []) as VendorReportRow[], stats: stats.data }
}

function QualityReport({ vendors, stats, days, role }: Awaited<ReturnType<typeof loadQuality>> & { days: number; role: AppRole }) {
  const s = stats ?? { batches: 0, rows_total: 0, rows_added: 0, rows_duplicate: 0, rows_missing_contact: 0 }
  const total = Number(s.rows_total)
  const pct = (n: number) => (total ? Math.round((Number(n) / total) * 100) : 0)
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title={role === "lead_gen" ? "Your rows imported" : "Rows imported"} value={total.toLocaleString()} tone="primary" caption={`${Number(s.batches)} files, last ${days} days`} />
        <StatCard title="Added as leads" value={Number(s.rows_added).toLocaleString()} tone="success" percent={pct(s.rows_added)} />
        <StatCard title="Duplicates" value={Number(s.rows_duplicate).toLocaleString()} tone="warning" percent={pct(s.rows_duplicate)} />
        <StatCard title="Missing contact" value={Number(s.rows_missing_contact).toLocaleString()} tone="destructive" percent={pct(s.rows_missing_contact)} />
      </div>
      <VendorTable vendors={vendors} />
    </div>
  )
}

async function VendorSection({ days, role }: { days: number; role: AppRole }) {
  const data = await loadQuality(days)
  if (data.error) return <ErrorCard what="the vendor report" />
  return <QualityReport {...data} days={days} role={role} />
}

function VendorTable({ vendors }: { vendors: VendorReportRow[] }) {
  const rate = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "—")
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Vendors</CardTitle>
          <CardDescription className="mt-1">All time. Spend uses each vendor&apos;s cost per lead from Settings.</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="px-0">
        {vendors.length === 0 ? (
          <EmptyState icon={<StoreIcon />} title="No vendors yet" description="Vendors are added when you import a file or in Settings > Vendors." />
        ) : (
          <div className="overflow-x-auto" data-testid="vendor-report">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Vendor</TableHead>
                  <TableHead className="text-right">Leads</TableHead>
                  <TableHead className="text-right">Called</TableHead>
                  <TableHead className="text-right">Reached</TableHead>
                  <TableHead className="text-right">Interested+</TableHead>
                  <TableHead className="text-right">Enrolled</TableHead>
                  <TableHead className="text-right">Bad data</TableHead>
                  <TableHead className="text-right">Dupes skipped</TableHead>
                  <TableHead className="text-right">No contact</TableHead>
                  <TableHead className="text-right">Spend</TableHead>
                  <TableHead className="text-right">Per enrollment</TableHead>
                  <TableHead className="text-right">Hours to 1st call</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vendors.map((v) => {
                  const leads = Number(v.leads)
                  return (
                    <TableRow key={v.vendor_id}>
                      <TableCell className="font-medium whitespace-nowrap">{v.vendor_name}</TableCell>
                      <TableCell className="text-right tabular">{leads.toLocaleString()}</TableCell>
                      <TableCell className="text-right tabular">{rate(Number(v.called), leads)}</TableCell>
                      <TableCell className="text-right tabular">{rate(Number(v.contacted), leads)}</TableCell>
                      <TableCell className="text-right tabular">{Number(v.interested).toLocaleString()}</TableCell>
                      <TableCell className="text-right tabular font-medium text-success-fg">{Number(v.enrolled).toLocaleString()}</TableCell>
                      <TableCell className="text-right tabular">{rate(Number(v.bad_data), leads)}</TableCell>
                      <TableCell className="text-right tabular">{Number(v.duplicates_skipped).toLocaleString()}</TableCell>
                      <TableCell className="text-right tabular">{Number(v.missing_contact).toLocaleString()}</TableCell>
                      <TableCell className="text-right tabular">{formatUsd(Number(v.spend_usd))}</TableCell>
                      <TableCell className="text-right tabular">{v.cost_per_enrollment_usd === null ? "—" : formatUsd(Number(v.cost_per_enrollment_usd))}</TableCell>
                      <TableCell className="text-right tabular">{v.avg_hours_to_first_call === null ? "—" : Number(v.avg_hours_to_first_call).toLocaleString()}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
