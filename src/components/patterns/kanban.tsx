import { CalendarIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import type { BoardRow } from "@/lib/database.types"
import { followUpLabel } from "@/lib/format"
import { STAGE_META, type StageKey } from "@/lib/stages"
import { cn } from "@/lib/utils"

type KanbanColumnProps = {
  stage: StageKey
  count: number
  /** Header buttons, e.g. a column menu. */
  actions?: React.ReactNode
  children?: React.ReactNode
  className?: string
} & Omit<React.ComponentProps<"section">, "children">

// DESIGN.md §8 "Kanban": tinted columns (radius 12), 16/500 title, count, optional header actions.
export function KanbanColumn({ stage, count, actions, children, className, ...props }: KanbanColumnProps) {
  const meta = STAGE_META[stage]
  return (
    <section
      aria-label={`${meta.label}, ${count} leads`}
      className={cn("flex w-72 shrink-0 snap-start flex-col gap-3 rounded-lg p-4", meta.column, className)}
      {...props}
    >
      <header className="flex h-7 items-center gap-2">
        <span className={cn("size-2 rounded-full", meta.dot)} aria-hidden="true" />
        <h3 className="flex-1 truncate text-base font-medium text-foreground">{meta.label}</h3>
        <span className="text-xs text-muted-foreground tabular">{count}</span>
        {actions}
      </header>
      <div className="flex min-h-16 flex-col gap-3">{children}</div>
    </section>
  )
}

export type KanbanLead = Pick<
  BoardRow,
  "id" | "full_name" | "university" | "target_role" | "visa_status" | "timezone" | "next_follow_up_at" | "vendor_name"
> & { owner_name?: string | null }

type KanbanCardProps = {
  lead: KanbanLead
  now: Date
  dragging?: boolean
  /** Shows the advisor's name (team board). */
  showOwner?: boolean
  /** Extra controls in the card header (e.g. a "Move to" menu). */
  actions?: React.ReactNode
  onOpen?: () => void
  className?: string
}

// White card, radius 12, card shadow (1px border in dark mode). Footer: follow-up date + solid tag.
export function KanbanCard({ lead, now, dragging, showOwner, actions, onOpen, className }: KanbanCardProps) {
  const due = lead.next_follow_up_at
  const overdue = due !== null && new Date(due) < now
  const detail = [lead.target_role, lead.visa_status].filter(Boolean).join(" · ")
  return (
    <article
      className={cn(
        "flex flex-col gap-1 rounded-lg bg-card p-4 shadow-card transition-shadow duration-300 dark:border",
        dragging && "rotate-2 opacity-95 shadow-popover",
        className,
      )}
    >
      <div className="flex items-start gap-2">
        <h4 className="min-w-0 flex-1 text-sm font-medium text-foreground">
          {onOpen ? (
            <button
              type="button"
              onClick={onOpen}
              onPointerDown={(e) => e.stopPropagation()}
              className="rounded-sm text-left outline-none hover:text-primary-fg hover:underline focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              {lead.full_name}
            </button>
          ) : (
            lead.full_name
          )}
        </h4>
        {actions}
      </div>
      {lead.university && <p className="text-xs text-muted-foreground">{lead.university}</p>}
      {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
      {showOwner && <p className="text-xs text-muted-foreground">Advisor: {lead.owner_name ?? "Unassigned"}</p>}
      <footer className="mt-3 flex items-center gap-2">
        <span className={cn("inline-flex shrink-0 items-center gap-1.5 text-xs whitespace-nowrap", overdue ? "text-destructive-fg" : "text-muted-foreground")}>
          <CalendarIcon className="size-3.5" strokeWidth={1.5} />
          {due ? followUpLabel(due, now, lead.timezone ?? undefined) : "No follow-up"}
        </span>
        {lead.vendor_name && (
          <Badge shape="tag" variant="solid" tone={overdue ? "destructive" : "primary"} className="ml-auto min-w-0 shrink justify-start">
            <span className="truncate">{lead.vendor_name}</span>
          </Badge>
        )}
      </footer>
    </article>
  )
}
