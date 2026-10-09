import { CalendarClockIcon, EllipsisVerticalIcon, MailIcon, PhoneIcon, PlusIcon, TrendingUpIcon } from "lucide-react"

import { InitialsAvatar } from "@/components/patterns/initials-avatar"
import { KpiStrip } from "@/components/patterns/kpi-strip"
import { StatCard } from "@/components/patterns/stat-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { leads, vendors } from "@/app/(app)/styleguide/_components/sample-data"
import { cn } from "@/lib/utils"
import { Group, Section } from "../_components/section"

const KPIS = [
  { label: "Calls due now", value: "9", tone: "primary" as const, data: [3, 5, 4, 7, 6, 8, 5, 9], hint: "3 overdue" },
  { label: "Calls logged today", value: "46", tone: "secondary" as const, data: [12, 18, 9, 22, 30, 26, 38, 46] },
  { label: "Warm leads", value: "18", tone: "destructive" as const, data: [10, 12, 11, 14, 13, 16, 15, 18] },
  { label: "Enrolled this month", value: "7", tone: "success" as const, data: [0, 1, 1, 2, 3, 4, 6, 7] },
]

const CONTACT_RATES = [
  { vendor: vendors[2]!, rate: 41 },
  { vendor: vendors[0]!, rate: 36 },
  { vendor: vendors[1]!, rate: 29 },
  { vendor: vendors[4]!, rate: 22 },
  { vendor: vendors[3]!, rate: 14 },
]

export function CardsSection() {
  return (
    <Section
      id="cards"
      title="Cards"
      description="Card surface with the theme's radius (16px light, 19px dark), hairline border and theme shadow, 30px padding (20px on phones). Cards never lift on hover."
    >
      <Group label="Segmented KPI card" note="Today's calls KPI row · 4 across on desktop, 2 × 2 on phones" className="block w-full">
        <KpiStrip items={KPIS} />
      </Group>

      <Group label="Stat cards" className="grid w-full gap-6 md:grid-cols-3">
        <StatCard
          title="Contact rate"
          value="38%"
          caption={
            <span className="inline-flex items-center gap-1">
              <TrendingUpIcon className="size-4 text-success-fg" /> 4% higher than last week
            </span>
          }
          percent={38}
        />
        <StatCard title="Follow-ups due" value="23" caption="9 now · 14 later today" tone="warning" percent={61} icon={<CalendarClockIcon />} />
        <StatCard title="Enrolled this month" value="7" caption="Target 12 · $20,860 collected" tone="success" percent={58} />
      </Group>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card nested>
          <CardHeader>
            <div>
              <CardTitle>Card title</CardTitle>
              <CardDescription className="mt-1">Muted 14px subtitle</CardDescription>
            </div>
            <CardAction>
              <Button variant="ghost" size="icon" aria-label="Options">
                <EllipsisVerticalIcon />
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Plain header with an action. Used for charts, stat panels and lists. This one is nested, so it has a
            border instead of a shadow.
          </CardContent>
        </Card>

        <Card nested>
          <CardHeader divided>
            <CardTitle>Divided header</CardTitle>
            <Button size="sm">
              <PlusIcon /> Add vendor
            </Button>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Header bar with a 1px divider, for tables and settings panels.
          </CardContent>
          <CardFooter className="justify-end gap-2">
            <Button variant="soft" tone="destructive">
              Cancel
            </Button>
            <Button>Save</Button>
          </CardFooter>
        </Card>

        <Card nested>
          <CardHeader>
            <CardTitle>Vendor contact rate</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-4">
              {CONTACT_RATES.map(({ vendor, rate }) => (
                <li key={vendor.id} className="flex items-center gap-3">
                  <InitialsAvatar name={vendor.name} size="sm" />
                  <span className="min-w-0 flex-1 truncate text-sm text-foreground">{vendor.name}</span>
                  <Badge tone={rate >= 35 ? "success" : rate >= 25 ? "primary" : rate >= 20 ? "warning" : "destructive"}>{rate}%</Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <Group label="Contact list" note="Reference “My Contacts”: avatar, name, secondary line, round soft icon buttons" className="block w-full">
        <Card nested>
          <CardContent className="pt-5 sm:pt-7.5">
            <ul className="flex flex-col gap-1">
              {leads.slice(0, 4).map((lead, i) => (
                <li
                  key={lead.id}
                  className={cn("flex items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-accent/50", i === 1 && "bg-accent")}
                >
                  <InitialsAvatar name={lead.fullName} size="lg" online={i === 0} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-medium text-foreground">{lead.fullName}</p>
                    <p className="truncate text-sm text-muted-foreground">{lead.university}</p>
                  </div>
                  <Button variant="soft" size="icon" aria-label={`Email ${lead.fullName}`} className="hidden sm:inline-flex">
                    <MailIcon />
                  </Button>
                  <Button variant="soft" tone="success" size="icon" aria-label={`Call ${lead.fullName}`}>
                    <PhoneIcon />
                  </Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </Group>
    </Section>
  )
}
