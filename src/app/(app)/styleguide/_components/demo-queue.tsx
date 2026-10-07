"use client"

import { toast } from "sonner"

import { QueueRow } from "@/components/patterns/queue-row"
import { OUTCOME_LABEL } from "@/lib/outcomes"
import { asRow, leads, SAMPLE_NOW } from "./sample-data"

/** Queue rows with working (demo) buttons; the styleguide page itself is a Server Component. */
export function DemoQueue() {
  const queue = [leads[0]!, leads[1]!, leads[4]!]
  return (
    <ul className="flex flex-col gap-1">
      {queue.map((lead, i) => (
        <QueueRow
          key={lead.id}
          rank={i + 1}
          lead={asRow(lead)}
          now={SAMPLE_NOW}
          onOutcome={(o) => toast.success(`Demo: ${OUTCOME_LABEL[o]}`)}
          onLogCall={() => toast.info("Demo: opens the log call dialog")}
        />
      ))}
    </ul>
  )
}
