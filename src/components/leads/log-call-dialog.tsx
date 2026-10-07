"use client"

import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { CallOutcome, LogCallResult } from "@/lib/database.types"
import { LogCallForm, type LogCallLead } from "./log-call-form"

type LogCallDialogProps = {
  lead: LogCallLead | null
  initialOutcome?: CallOutcome
  onOpenChange: (open: boolean) => void
  onDone?: (result: LogCallResult) => void
}

export function LogCallDialog({ lead, initialOutcome, onOpenChange, onDone }: LogCallDialogProps) {
  return (
    <Dialog open={!!lead} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Log call{lead ? ` · ${lead.full_name}` : ""}</DialogTitle>
          <DialogDescription>The stage, attempt count and next follow-up update from the outcome.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          {lead && (
            <LogCallForm
              key={`${lead.id}-${initialOutcome ?? ""}`}
              lead={lead}
              initialOutcome={initialOutcome}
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
