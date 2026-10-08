"use client"

import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { CallOutcome, LogCallResult } from "@/lib/database.types"
import { LogCallForm, type LogCallLead } from "./log-call-form"

type LogCallDialogProps = {
  lead: LogCallLead | null
  initialOutcome?: CallOutcome
  /** A Zoom call that's saved and waiting for its outcome. */
  callId?: string
  /** "2:05 call saved from Zoom." */
  callSummary?: string
  onOpenChange: (open: boolean) => void
  onDone?: (result: LogCallResult) => void
}

export function LogCallDialog({ lead, initialOutcome, callId, callSummary, onOpenChange, onDone }: LogCallDialogProps) {
  return (
    <Dialog open={!!lead} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl" data-testid="log-call-dialog">
        <DialogHeader>
          <DialogTitle>Log call{lead ? ` · ${lead.full_name}` : ""}</DialogTitle>
          <DialogDescription>
            {callSummary ? `${callSummary} Pick what happened; ` : ""}
            {callSummary ? "the" : "The"} stage, attempt count and next follow-up update from the outcome.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {lead && (
            <LogCallForm
              key={`${lead.id}-${initialOutcome ?? ""}-${callId ?? ""}`}
              lead={lead}
              initialOutcome={initialOutcome}
              callId={callId}
              onCancel={() => onOpenChange(false)}
              onDone={(r) => {
                onOpenChange(false)
                onDone?.(r)
              }}
            />
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
