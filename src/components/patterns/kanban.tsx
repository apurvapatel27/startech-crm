import { CalendarIcon, EllipsisVerticalIcon, PlusIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { followUpLabel } from "@/lib/format"
import type { Lead } from "@/lib/sample-data"
import { STAGE_META, type StageKey } from "@/lib/stages"
import { cn } from "@/lib/utils"

type KanbanColumnProps = {
  stage: StageKey
  count: number
  children?: React.ReactNode
  className?: string
}

// DESIGN.md §8 "Kanban": tinted columns (radius 10), 16/500 title with + and ⋮ icon buttons.
export function KanbanColumn({ stage, count, children, className }: KanbanColumnProps) {
  const meta = STAGE_META[stage]
  return (
    <section
      aria-label={meta.label}
      className={cn("flex w-72 shrink-0 snap-start flex-col gap-3 rounded-lg p-4", meta.column, className)}
    >
      <header className="flex items-center gap-2">
        <span className={cn("size-2 rounded-full", meta.dot)} aria-hidden="true" />
        <h3 className="flex-1 truncate text-base font-medium text-foreground">{meta.label}</h3>
        <span className="text-xs text-muted-foreground tabular">{count}</span>
        <Button variant="ghost" size="icon-sm" aria-label={`Add lead to ${meta.label}`}>
          <PlusIcon />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label={`${meta.label} options`}>
          <EllipsisVerticalIcon />
        </Button>
      </header>
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  )
}

type KanbanCardProps = {
  lead: Lead
  now: Date
  vendorName?: string
  dragging?: boolean
  className?: string
}

// White card, radius 10, card shadow (1px border in dark mode). Footer: follow-up date + solid tag.
export function KanbanCard({ lead, now, vendorName, dragging, className }: KanbanCardProps) {
  const due = lead.nextFollowUpAt
  const overdue = due !== null && new Date(due) < now
  return (
    <article
      className={cn(
        "flex flex-col gap-1 rounded-lg bg-card p-4 shadow-card transition-shadow duration-300 dark:border",
        dragging && "rotate-2 opacity-95 shadow-popover",
        className,
      )}
    >
      <h4 className="text-sm font-medium text-foreground">{lead.fullName}</h4>
      <p className="text-xs text-muted-foreground">{lead.university}</p>
      <p className="text-xs text-muted-foreground">
        {lead.targetRole} · {lead.visaStatus}
      </p>
      <footer className="mt-3 flex items-center gap-2">
        <span className={cn("inline-flex shrink-0 items-center gap-1.5 text-xs whitespace-nowrap", overdue ? "text-destructive-fg" : "text-muted-foreground")}>
          <CalendarIcon className="size-3.5" strokeWidth={1.5} />
          {due ? followUpLabel(due, now, lead.timezone) : "No follow-up"}
        </span>
        {vendorName && (
          <Badge shape="tag" variant="solid" tone={overdue ? "destructive" : "primary"} className="ml-auto min-w-0 shrink justify-start">
            <span className="truncate">{vendorName}</span>
          </Badge>
        )}
      </footer>
    </article>
  )
}
