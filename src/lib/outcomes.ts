import type { CallOutcome } from "@/lib/database.types"
import type { Tone } from "@/lib/tones"

export const OUTCOMES: { key: CallOutcome; label: string; tone: Tone; hint: string }[] = [
  { key: "no_answer", label: "No answer", tone: "neutral", hint: "Retry tomorrow" },
  { key: "voicemail", label: "Left voicemail", tone: "secondary", hint: "Retry tomorrow" },
  { key: "busy", label: "Busy", tone: "neutral", hint: "Retry tomorrow" },
  { key: "call_back", label: "Call back", tone: "warning", hint: "Pick a time" },
  { key: "interested", label: "Interested", tone: "success", hint: "Follow up tomorrow" },
  { key: "consultation_booked", label: "Consultation booked", tone: "indigo", hint: "Pick the consultation time" },
  { key: "not_interested", label: "Not interested", tone: "destructive", hint: "Moves to Not interested" },
  { key: "wrong_number", label: "Wrong number", tone: "neutral", hint: "Moves to Bad data" },
  { key: "do_not_call", label: "Do not call", tone: "destructive", hint: "Removed from every queue" },
]

export const OUTCOME_LABEL = Object.fromEntries(OUTCOMES.map((o) => [o.key, o.label])) as Record<CallOutcome, string>
export const OUTCOME_TONE = Object.fromEntries(OUTCOMES.map((o) => [o.key, o.tone])) as Record<CallOutcome, Tone>

/** Outcomes that need a follow-up time from the caller. */
export const NEEDS_TIME: CallOutcome[] = ["call_back", "consultation_booked"]

/** One-tap buttons on the queue row. */
export const QUICK_OUTCOMES: CallOutcome[] = ["no_answer", "voicemail", "call_back", "interested", "not_interested"]
