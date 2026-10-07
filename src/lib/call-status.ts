// Maps a "call status" column from a vendor file or the old Lead Desk to a CRM stage.
// Same rules as the Lead Desk migration (PLAN.md "Data migration": stage names stay the same):
// the eight Lead Desk stages map one to one, and common free-text statuses map to the
// nearest stage. Anything unrecognised imports as New.

import type { LeadStage } from "@/lib/database.types"

const RULES: [RegExp, LeadStage][] = [
  // Exact Lead Desk stage keys and labels.
  [/^new( lead)?$|^fresh$|^not (yet )?called$|^uncalled$/, "new"],
  [/^attempting$|^attempted$|no ?answer|^na$|^nr$|^no response$|voice ?mail|^vm$|^lvm$|^left (a )?(message|vm)|busy|^ringing$|not reachable|unreachable|switched off|no pick ?up|didn'?t pick/, "attempting"],
  [/^call ?back$|^callback|call later|call again|follow ?up|^cb$|^reschedul/, "callback"],
  [/^interested$|^warm$|^hot$|^positive$|^prospect$/, "interested"],
  [/consult.*(booked|scheduled|set)|meeting (booked|scheduled|set)|^demo (booked|scheduled)|^appointment/, "consultation_booked"],
  [/consult.*(done|completed|held)|meeting (done|completed|held)|^demo (done|completed)/, "consultation_done"],
  [/proposal|quote sent|offer sent/, "proposal_sent"],
  [/payment pending|awaiting payment|invoice sent/, "payment_pending"],
  [/^enrolled$|^enrol|^won$|^closed won$|^paid$|^signed( up)?$|^converted$|^customer$/, "enrolled"],
  [/^nurture$|^later$|not now|future|next (year|semester|month)|^cold$/, "nurture"],
  [/^lost$|not interested|^ni$|^closed lost$|^no$|^declined$|^rejected$|do not call|^dnc$|^unsubscribe|stop calling/, "lost"],
  [/^invalid$|wrong (number|no|person)|bad (data|number|lead)|^invalid number|disconnected|not in service|^fake$|^spam$|^duplicate$/, "invalid"],
]

export function stageFromCallStatus(raw: unknown): LeadStage {
  if (raw === null || raw === undefined) return "new"
  const text = String(raw).toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim()
  if (!text) return "new"
  for (const [pattern, stage] of RULES) if (pattern.test(text)) return stage
  return "new"
}

/** True when the status marks the person as not to be called again. */
export const isDoNotCall = (raw: unknown) => /do not call|^dnc$|stop calling|unsubscribe/i.test(String(raw ?? "").trim())
