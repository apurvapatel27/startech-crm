import Link from "next/link"
import { ChevronRightIcon } from "lucide-react"

import { MiniBars } from "@/components/patterns/mini-bars"
import { tone as toneClasses, type Tone } from "@/lib/tones"
import { cn } from "@/lib/utils"

export type MiniStat = { label: string; value: string; tone: Tone; data: number[] }

type PageHeaderProps = {
  title: string
  breadcrumbs?: { label: string; href?: string }[]
  stats?: MiniStat[]
  actions?: React.ReactNode
  className?: string
}

// DESIGN.md §2 "Page header": 20/700 serif title + breadcrumb on the left, mini-stats with bar
// sparklines on the right. Stacks on mobile with the stats on one row below.
export function PageHeader({ title, breadcrumbs, stats, actions, className }: PageHeaderProps) {
  return (
    <div className={cn("mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between", className)}>
      <div className="min-w-0">
        <h1 className="font-heading text-xl font-bold text-foreground">{title}</h1>
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="mt-1">
            <ol className="flex flex-wrap items-center gap-1.5 text-sm">
              {breadcrumbs.map((crumb, i) => {
                const last = i === breadcrumbs.length - 1
                return (
                  <li key={crumb.label} className="inline-flex items-center gap-1.5">
                    {crumb.href && !last ? (
                      <Link href={crumb.href} className="text-muted-foreground transition-colors hover:text-primary-fg">
                        {crumb.label}
                      </Link>
                    ) : (
                      <span aria-current={last ? "page" : undefined} className={last ? "text-foreground" : "text-muted-foreground"}>
                        {crumb.label}
                      </span>
                    )}
                    {!last && <ChevronRightIcon className="size-3.5 text-muted-foreground" aria-hidden="true" />}
                  </li>
                )
              })}
            </ol>
          </nav>
        )}
      </div>
      {(stats || actions) && (
        <div className="flex items-center gap-6">
          {stats?.map((s) => (
            <div key={s.label} className="flex items-center gap-3">
              <div>
                <p className="text-xs text-muted-foreground">{s.label}</p>
                <p className={cn("text-lg font-medium tabular", toneClasses[s.tone].text)}>{s.value}</p>
              </div>
              <MiniBars data={s.data} tone={s.tone} label={`${s.label} trend`} />
            </div>
          ))}
          {actions}
        </div>
      )}
    </div>
  )
}
