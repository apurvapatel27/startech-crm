"use client"

import * as React from "react"
import { LoaderCircleIcon } from "lucide-react"
import { toast } from "sonner"

import { Field } from "@/components/patterns/field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { logCall } from "@/app/(app)/leads/actions"
import type { CallOutcome, LeadStage, LogCallResult } from "@/lib/database.types"
import { followUpLabel } from "@/lib/format"
import { NEEDS_TIME, OUTCOMES } from "@/lib/outcomes"
import { stageLabel } from "@/lib/stages"
import { tone } from "@/lib/tones"
import { cn } from "@/lib/utils"
import { FollowUpPicker, fromLocalInput } from "./follow-up-picker"

export type LogCallLead = { id: string; full_name: string; timezone: string | null; stage: LeadStage }

type LogCallFormProps = {
  lead: LogCallLead
  initialOutcome?: CallOutcome
  /** Completes a Zoom call that's already saved (its length came from Zoom). */
  callId?: string
  onDone?: (result: LogCallResult) => void
  onCancel?: () => void
}

/** Toast after a call is logged: what changed and when the next call is. */
export function announceCall(name: string, r: LogCallResult) {
  const moved = r.stage !== r.stage_before ? `Moved to ${stageLabel(r.stage)}. ` : ""
  const next = r.dnc
    ? "Marked do not call."
    : r.next_follow_up_at
      ? `Next call ${followUpLabel(r.next_follow_up_at, new Date()).replace(/^Today, /, "today, ").replace(/^Tomorrow, /, "tomorrow, ")}.`
      : "No follow-up."
  toast.success(`Call logged for ${name}`, { description: `${moved}${next}` })
}

// DESIGN.md §16 "Lead detail drawer": outcome chips, note, follow-up date, primary Save.
export function LogCallForm({ lead, initialOutcome, callId, onDone, onCancel }: LogCallFormProps) {
  const [outcome, setOutcome] = React.useState<CallOutcome | null>(initialOutcome ?? null)
  const [note, setNote] = React.useState("")
  const [followUp, setFollowUp] = React.useState("")
  const [minutes, setMinutes] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const [pending, startTransition] = React.useTransition()
  const needsTime = outcome !== null && NEEDS_TIME.includes(outcome)
  const showTime = outcome !== null && !["not_interested", "wrong_number", "do_not_call"].includes(outcome)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!outcome) return setError("Pick what happened on the call.")
    if (needsTime && !followUp) return setError(outcome === "call_back" ? "Pick when to call back." : "Pick the consultation time.")
    const followUpAt = fromLocalInput(followUp)
    if (followUpAt && new Date(followUpAt).getTime() < Date.now() - 60_000) return setError("Pick a time in the future.")
    setError(null)
    startTransition(async () => {
      const res = await logCall({
        leadId: lead.id,
        outcome,
        note,
        followUpAt,
        durationSec: minutes ? Math.round(Number(minutes) * 60) : null,
        callId: callId ?? null,
      })
      if (!res.ok) {
        setError(res.error)
        return
      }
      announceCall(lead.full_name, res.data)
      setNote("")
      setFollowUp("")
      setMinutes("")
      setOutcome(null)
      onDone?.(res.data)
    })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-foreground">What happened?</legend>
        <div role="radiogroup" className="flex flex-wrap gap-2">
          {OUTCOMES.map((o) => {
            const selected = outcome === o.key
            return (
              <button
                key={o.key}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => {
                  setOutcome(o.key)
                  setError(null)
                }}
                className={cn(
                  "inline-flex h-9 items-center rounded-pill border px-3.5 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
                  selected ? cn(tone[o.tone].solid, "border-transparent") : "border-input text-foreground hover:bg-accent",
                )}
              >
                {o.label}
              </button>
            )
          })}
        </div>
        {outcome && <p className="mt-2 text-xs text-muted-foreground">{OUTCOMES.find((o) => o.key === outcome)?.hint}</p>}
      </fieldset>

      {showTime && (
        <Field
          label={outcome === "consultation_booked" ? "Consultation time" : needsTime ? "Call back at" : "Next call"}
          htmlFor={`follow-${lead.id}`}
          optional={!needsTime}
        >
          <FollowUpPicker id={`follow-${lead.id}`} value={followUp} onChange={setFollowUp} timeZone={lead.timezone} required={needsTime} />
        </Field>
      )}

      <Field label="Note" htmlFor={`note-${lead.id}`} optional>
        <Textarea
          id={`note-${lead.id}`}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={4}
          maxLength={5000}
          placeholder="What did they say? What should the next caller know?"
        />
      </Field>

      {!callId && (
        <Field label="Call length (minutes)" htmlFor={`mins-${lead.id}`} optional className="max-w-48">
          <Input
            id={`mins-${lead.id}`}
            inputMode="decimal"
            value={minutes}
            onChange={(e) => setMinutes(e.target.value.replace(/[^0-9.]/g, ""))}
            placeholder="e.g. 5"
          />
        </Field>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive-fg">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="soft" tone="destructive" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={pending}>
          {pending && <LoaderCircleIcon className="animate-spin" />}
          {pending ? "Saving…" : "Save call"}
        </Button>
      </div>
    </form>
  )
}
