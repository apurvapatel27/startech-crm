"use client"

import { BarChart } from "@/components/charts/tremor/BarChart"
import { BarList } from "@/components/charts/tremor/BarList"
import { DonutChart } from "@/components/charts/tremor/DonutChart"
import { ProgressCircle } from "@/components/charts/tremor/ProgressCircle"
import { SparkBarChart } from "@/components/charts/tremor/SparkChart"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Section } from "../_components/section"

const CALLS_PER_DAY = [
  { day: "Mon", Rahul: 42, Ayesha: 35, Daniel: 28 },
  { day: "Tue", Rahul: 38, Ayesha: 41, Daniel: 30 },
  { day: "Wed", Rahul: 51, Ayesha: 37, Daniel: 22 },
  { day: "Thu", Rahul: 45, Ayesha: 44, Daniel: 33 },
  { day: "Fri", Rahul: 36, Ayesha: 29, Daniel: 25 },
  { day: "Sat", Rahul: 18, Ayesha: 22, Daniel: 12 },
  { day: "Sun", Rahul: 9, Ayesha: 14, Daniel: 6 },
]

const FUNNEL = [
  { name: "New", value: 1240 },
  { name: "Attempting", value: 860 },
  { name: "Call back", value: 410 },
  { name: "Interested", value: 236 },
  { name: "Consultation booked", value: 118 },
  { name: "Consultation done", value: 92 },
  { name: "Proposal sent", value: 61 },
  { name: "Payment pending", value: 24 },
  { name: "Enrolled", value: 19 },
]

const MARKET = [
  { market: "USA", leads: 1830 },
  { market: "Canada", leads: 420 },
]

const SPARK = [12, 18, 9, 22, 30, 26, 38, 46].map((v, i) => ({ i, calls: v }))

export function ChartsSection() {
  return (
    <Section id="charts" title="Charts" description="Tremor components restyled: thin rounded bars, dashed grid, series in coral → teal → ink → gold → violet → green, from each theme's chart colours.">
      <div className="grid gap-6 lg:grid-cols-3">
        <Card nested className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Calls per caller</CardTitle>
              <CardDescription className="mt-1">Last 7 days</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <BarChart
              className="h-72"
              data={CALLS_PER_DAY}
              index="day"
              categories={["Rahul", "Ayesha", "Daniel"]}
              colors={["coral", "teal", "ink"]}
              type="stacked"
              barSize={12}
              yAxisWidth={36}
              legendPosition="right"
            />
          </CardContent>
        </Card>

        <Card nested>
          <CardHeader>
            <CardTitle>Leads by market</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-6">
            <DonutChart
              className="h-44"
              data={MARKET}
              category="market"
              value="leads"
              colors={["coral", "teal"]}
              showLabel
              label="2,250"
              valueFormatter={(v) => v.toLocaleString("en-US")}
            />
            <ul className="flex gap-6 text-sm">
              {MARKET.map((m, i) => (
                <li key={m.market} className="flex items-center gap-2">
                  <span className={i === 0 ? "size-2 rounded-full bg-chart-1" : "size-2 rounded-full bg-chart-2"} />
                  <span className="text-foreground">{m.market}</span>
                  <span className="text-muted-foreground tabular">{m.leads.toLocaleString("en-US")}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card nested className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Funnel by stage</CardTitle>
              <CardDescription className="mt-1">Leads that reached each stage this quarter</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <BarList data={FUNNEL} valueFormatter={(v) => v.toLocaleString("en-US")} sortOrder="none" />
          </CardContent>
        </Card>

        <Card nested>
          <CardHeader>
            <CardTitle>Small charts</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs text-muted-foreground">Calls logged today</p>
                <p className="text-xl font-medium text-secondary-fg tabular">46</p>
              </div>
              <SparkBarChart data={SPARK} index="i" categories={["calls"]} colors={["teal"]} className="h-10 w-28" />
            </div>
            <div className="flex items-center gap-6">
              <ProgressCircle value={72} radius={32} strokeWidth={8}>
                <span className="text-xs font-medium text-foreground tabular">72%</span>
              </ProgressCircle>
              <ProgressCircle value={38} radius={32} strokeWidth={8} variant="success">
                <span className="text-xs font-medium text-foreground tabular">38%</span>
              </ProgressCircle>
              <ProgressCircle value={15} radius={32} strokeWidth={8} variant="warning">
                <span className="text-xs font-medium text-foreground tabular">15%</span>
              </ProgressCircle>
            </div>
          </CardContent>
        </Card>
      </div>
    </Section>
  )
}
