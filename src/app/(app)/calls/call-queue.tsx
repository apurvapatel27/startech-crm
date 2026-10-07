"use client"

import * as React from "react"
import Link from "next/link"
import { PartyPopperIcon } from "lucide-react"
import { toast } from "sonner"

import { LogCallDialog } from "@/components/leads/log-call-dialog"
import { announceCall } from "@/components/leads/log-call-form"
import { useOpenLead } from "@/components/leads/lead-drawer"
import { EmptyState } from "@/components/patterns/empty-state"
import { QueueRow } from "@/components/patterns/queue-row"
import { Button } from "@/components/ui/button"
import { logCall } from "@/app/(app)/leads/actions"
import type { CallOutcome, QueueRow as QueueLead } from "@/lib/database.types"
import { NEEDS_TIME } from "@/lib/outcomes"
import { useHydrated } from "@/lib/use-hydrated"

const BUCKETS: { key: QueueLead["bucket"]; label: string; hint: string }[] = [
  { key: "warm", label: "Warm leads due", hint: "Call backs and interested leads whose time has come" },
  { key: "new", label: "New leads", hint: "Never called, oldest first" },
  { key: "retry", label: "Retries due", hint: "No answer last time" },
  { key: "later", label: "Later today", hint: "Follow-ups scheduled for later today" },
]

type CallQueueProps = { rows: QueueLead[]; showOwner: boolean }

export function CallQueue({ rows, showOwner }: CallQueueProps) {
  const openLead = useOpenLead()
  const hydrated = useHydrated()
  const [now, setNow] = React.useState(() => new Date())
  const [dialog, setDialog] = React.useState<{ lead: QueueLead; outcome?: CallOutcome } | null>(null)
  const [pending, setPending] = React.useState<Set<string>>(new Set())
  // Rows logged from here leave the list at once; the server refresh confirms it.
  const [visible, hide] = React.useOptimistic(rows, (current, id: string) => current.filter((r) => r.id !== id))
  const [, startTransition] = React.useTransition()

  // Keeps "due in" labels and local times current.
  React.useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(t)
  }, [])

  const quickLog = (lead: QueueLead, outcome: CallOutcome) => {
    if (NEEDS_TIME.includes(outcome)) return setDialog({ lead, outcome })
    setPending((p) => new Set(p).add(lead.id))
    startTransition(async () => {
      hide(lead.id)
      const res = await logCall({ leadId: lead.id, outcome })
      setPending((p) => {
        const next = new Set(p)
        next.delete(lead.id)
        return next
      })
      if (!res.ok) toast.error(`Couldn't log the call for ${lead.full_name}`, { description: res.error })
      else announceCall(lead.full_name, res.data)
    })
  }

  if (visible.length === 0) {
    return (
      <EmptyState
        tone="success"
        icon={<PartyPopperIcon />}
        title="Queue clear"
        description="No calls are due right now. New leads and follow-ups appear here as soon as they're due."
        action={
          <Button asChild variant="soft">
            <Link href="/pipeline">Open the pipeline</Link>
          </Button>
        }
      />
    )
  }

  let rank = 0
  return (
    <>
      <div className="flex flex-col gap-5" data-testid="call-queue" data-hydrated={hydrated || undefined}>
        {BUCKETS.map((bucket) => {
          const items = visible.filter((r) => r.bucket === bucket.key)
          if (items.length === 0) return null
          return (
            <section key={bucket.key} aria-labelledby={`bucket-${bucket.key}`}>
              <div className="flex items-baseline gap-2 px-3 pb-1 sm:px-4">
                <h3 id={`bucket-${bucket.key}`} className="text-sm font-semibold text-foreground">
                  {bucket.label}
                </h3>
                <span className="text-xs text-muted-foreground tabular">{items.length}</span>
                <span className="hidden text-xs text-muted-foreground sm:inline">· {bucket.hint}</span>
              </div>
              <ul className="flex flex-col gap-1">
                {items.map((lead) => (
                  <QueueRow
                    key={lead.id}
                    rank={++rank}
                    lead={lead}
                    now={now}
                    showOwner={showOwner}
                    pending={pending.has(lead.id)}
                    onOpen={() => openLead(lead.id)}
                    onLogCall={() => setDialog({ lead })}
                    onOutcome={(o) => quickLog(lead, o)}
                  />
                ))}
              </ul>
            </section>
          )
        })}
      </div>
      <LogCallDialog
        lead={dialog?.lead ?? null}
        initialOutcome={dialog?.outcome}
        onOpenChange={(open) => !open && setDialog(null)}
      />
    </>
  )
}
