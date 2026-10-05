import { ClockIcon, PhoneIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { dueLabel, formatClock, zoneLabel } from "@/lib/format"
import { formatPhone, type Lead } from "@/lib/sample-data"
import { cn } from "@/lib/utils"
import { CopyButton } from "./copy-button"
import { InitialsAvatar } from "./initials-avatar"
import { StageBadge } from "./stage-badge"

export const QUICK_OUTCOMES = [
  { key: "no_answer", label: "No answer", tone: "neutral" },
  { key: "voicemail", label: "Voicemail", tone: "secondary" },
  { key: "call_back", label: "Call back", tone: "warning" },
  { key: "interested", label: "Interested", tone: "success" },
  { key: "not_interested", label: "Not interested", tone: "destructive" },
] as const

type QueueRowProps = {
  rank: number
  lead: Lead
  now: Date
  className?: string
}

// Ranked call queue row, from the reference "My Contacts" list (avatar, name, secondary line,
// round soft icon buttons) plus a "Browser Stats" style priority chip and quick outcome buttons.
export function QueueRow({ rank, lead, now, className }: QueueRowProps) {
  const due = lead.nextFollowUpAt
  const overdue = due !== null && new Date(due).getTime() < now.getTime() - 5 * 60_000
  const phone = formatPhone(lead.phoneE164)

  return (
    <li className={cn("flex flex-col gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-accent/50 sm:px-4", className)}>
      <div className="flex items-center gap-3">
        <span className="w-5 shrink-0 text-center text-xs text-muted-foreground tabular">{rank}</span>
        <InitialsAvatar name={lead.fullName} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="truncate text-base font-medium text-foreground">{lead.fullName}</span>
            <StageBadge stage={lead.stage} size="sm" />
          </div>
          <p className="truncate text-sm text-muted-foreground">
            {lead.university} · {lead.visaStatus}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
            <ClockIcon className="size-3.5" strokeWidth={1.5} />
            {formatClock(now, lead.timezone)} {zoneLabel(lead.timezone)} local · {lead.attempts} attempts
          </p>
        </div>
        {due && (
          <Badge shape="chip" tone={overdue ? "destructive" : "warning"} className="hidden sm:inline-flex">
            {dueLabel(due, now)}
          </Badge>
        )}
        <div className="flex items-center gap-1">
          <CopyButton value={phone} label="phone" className="hidden sm:inline-flex" />
          <Button asChild variant="soft" tone="primary" size="icon" aria-label={`Call ${lead.fullName}`}>
            <a href={`tel:${lead.phoneE164}`}>
              <PhoneIcon />
            </a>
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 pl-8 sm:pl-21">
        {due && (
          <Badge shape="chip" tone={overdue ? "destructive" : "warning"} className="sm:hidden">
            {dueLabel(due, now)}
          </Badge>
        )}
        {QUICK_OUTCOMES.map((o) => (
          <Button key={o.key} variant="soft" tone={o.tone} size="sm">
            {o.label}
          </Button>
        ))}
      </div>
    </li>
  )
}
