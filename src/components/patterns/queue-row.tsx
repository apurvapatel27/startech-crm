"use client"

import { ClockIcon, MoonIcon, NotebookPenIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { CallButton } from "@/components/zoom/call-button"
import type { CallOutcome, QueueRow as QueueLead } from "@/lib/database.types"
import { dueLabel, formatClock, zoneLabel } from "@/lib/format"
import { OUTCOME_LABEL, OUTCOME_TONE, QUICK_OUTCOMES } from "@/lib/outcomes"
import { formatPhone, inCallingHours } from "@/lib/phone"
import { cn } from "@/lib/utils"
import { CopyButton } from "./copy-button"
import { InitialsAvatar } from "./initials-avatar"
import { ViewLinkedInButton } from "./linkedin"
import { StageBadge } from "./stage-badge"

export type QueueRowLead = Pick<
  QueueLead,
  "id" | "full_name" | "phone_e164" | "university" | "visa_status" | "timezone" | "stage" | "attempts" | "next_follow_up_at"
> & { owner_name?: string | null; linkedin_url?: string | null; dnc?: boolean; bucket?: QueueLead["bucket"] }

type QueueRowProps = {
  rank: number
  lead: QueueRowLead
  now: Date
  /** Shows the advisor's name (team queue). */
  showOwner?: boolean
  /** Quick outcome tapped. Omit to hide the outcome buttons. */
  onOutcome?: (outcome: CallOutcome) => void
  onOpen?: () => void
  onLogCall?: () => void
  pending?: boolean
  className?: string
}

// Ranked call queue row, from the reference "My Contacts" list (avatar, name, secondary line,
// round soft icon buttons) plus a "Browser Stats" style priority chip and quick outcome buttons.
export function QueueRow({ rank, lead, now, showOwner, onOutcome, onOpen, onLogCall, pending, className }: QueueRowProps) {
  const due = lead.next_follow_up_at
  const overdue = due !== null && new Date(due).getTime() < now.getTime() - 5 * 60_000
  const tz = lead.timezone ?? "America/New_York"
  const awake = inCallingHours(lead.timezone, now)
  // Flip7 left accent bar for state: red when the follow-up is overdue, amber for warm leads.
  const state = overdue ? "bg-destructive" : lead.bucket === "warm" ? "bg-warning" : null
  const secondary = [lead.university, lead.visa_status, showOwner ? lead.owner_name ?? "Unassigned" : null].filter(Boolean).join(" · ")

  return (
    <li
      data-lead-id={lead.id}
      aria-busy={pending || undefined}
      className={cn(
        "relative flex flex-col gap-3 rounded-lg px-3 py-3 transition-[background-color,opacity] hover:bg-accent/50 sm:px-4",
        pending && "pointer-events-none opacity-50",
        className,
      )}
    >
      {state && <span aria-hidden data-testid="queue-state" className={cn("absolute inset-y-3 left-0 w-1 rounded-full", state)} />}
      <div className="flex items-center gap-3">
        <span className="w-5 shrink-0 text-center text-xs text-muted-foreground tabular">{rank}</span>
        <InitialsAvatar name={lead.full_name} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {onOpen ? (
              <button
                type="button"
                onClick={onOpen}
                className="truncate rounded-sm text-left text-base font-medium text-foreground outline-none hover:text-primary-fg hover:underline focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                {lead.full_name}
              </button>
            ) : (
              <span className="truncate text-base font-medium text-foreground">{lead.full_name}</span>
            )}
            <StageBadge stage={lead.stage} size="sm" />
          </div>
          {secondary && <p className="truncate text-sm text-muted-foreground">{secondary}</p>}
          <p className={cn("mt-0.5 flex items-center gap-1.5 text-xs", awake ? "text-muted-foreground" : "text-warning-fg")}>
            {awake ? <ClockIcon className="size-3.5" strokeWidth={1.5} /> : <MoonIcon className="size-3.5" strokeWidth={1.5} />}
            {formatClock(now, tz)} {zoneLabel(tz)} local{awake ? "" : " · outside calling hours"} · {lead.attempts}{" "}
            {lead.attempts === 1 ? "attempt" : "attempts"}
          </p>
        </div>
        {due && (
          <Badge shape="chip" tone={overdue ? "destructive" : "warning"} className="hidden sm:inline-flex">
            {dueLabel(due, now)}
          </Badge>
        )}
        <div className="flex items-center gap-1">
          <ViewLinkedInButton url={lead.linkedin_url} size="sm" className="mr-1 max-sm:hidden" />
          {lead.phone_e164 && <CopyButton value={formatPhone(lead.phone_e164)} label="phone" className="hidden sm:inline-flex" />}
          {onLogCall && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="soft" tone="secondary" size="icon" onClick={onLogCall} aria-label={`Log a call with ${lead.full_name}`}>
                  <NotebookPenIcon />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Log call with a note</TooltipContent>
            </Tooltip>
          )}
          <CallButton lead={{ ...lead, dnc: lead.dnc ?? false }} />
        </div>
      </div>
      {(onOutcome || due || lead.linkedin_url) && (
        <div className="flex flex-wrap gap-2 pl-8 sm:pl-21">
          {due && (
            <Badge shape="chip" tone={overdue ? "destructive" : "warning"} className="sm:hidden">
              {dueLabel(due, now)}
            </Badge>
          )}
          {lead.linkedin_url && <ViewLinkedInButton url={lead.linkedin_url} size="sm" className="sm:hidden" />}
          {onOutcome &&
            QUICK_OUTCOMES.map((o) => (
              <Button key={o} variant="soft" tone={OUTCOME_TONE[o]} size="sm" onClick={() => onOutcome(o)} disabled={pending}>
                {o === "voicemail" ? "Voicemail" : OUTCOME_LABEL[o]}
              </Button>
            ))}
        </div>
      )}
    </li>
  )
}
