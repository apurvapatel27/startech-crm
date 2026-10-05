// Lead stages. Keys are stored in the database; labels are shown in the UI.
// Keys for the original Lead Desk stages match startech-leads-migration.csv
// (new, attempting, callback, interested, enrolled, nurture, lost, invalid).

export const ACTIVE_STAGES = [
  "new",
  "attempting",
  "callback",
  "interested",
  "consultation_booked",
  "consultation_done",
  "proposal_sent",
  "payment_pending",
  "enrolled",
] as const

export const EXIT_STAGES = ["nurture", "lost", "invalid"] as const

export const STAGES = [...ACTIVE_STAGES, ...EXIT_STAGES] as const

export type StageKey = (typeof STAGES)[number]

type StageMeta = {
  label: string
  /** Chip classes: tinted background + contrast-safe text (DESIGN.md §7). */
  chip: string
  /** Solid marker colour for dots, column accents and chart bars. */
  dot: string
  /** Kanban column tint. */
  column: string
  exit: boolean
}

// Active stages each get their own hue, cool → warm → green as a lead moves toward enrollment.
// Exits use quiet desaturated tones so active stages stand out in tables and on the board.
export const STAGE_META: Record<StageKey, StageMeta> = {
  new: { label: "New", chip: "bg-primary-soft text-primary-fg", dot: "bg-brand", column: "bg-primary-soft/70", exit: false },
  attempting: { label: "Attempting", chip: "bg-secondary-soft text-secondary-fg", dot: "bg-secondary", column: "bg-secondary-soft/70", exit: false },
  callback: { label: "Call back", chip: "bg-warning-soft text-warning-fg", dot: "bg-warning", column: "bg-warning-soft/70", exit: false },
  interested: { label: "Interested", chip: "bg-info-soft text-info-fg", dot: "bg-info", column: "bg-info-soft/60", exit: false },
  consultation_booked: { label: "Consultation booked", chip: "bg-indigo-soft text-indigo-fg", dot: "bg-indigo", column: "bg-indigo-soft/60", exit: false },
  consultation_done: { label: "Consultation done", chip: "bg-teal-soft text-teal-fg", dot: "bg-teal", column: "bg-teal-soft/60", exit: false },
  proposal_sent: { label: "Proposal sent", chip: "bg-orange-soft text-orange-fg", dot: "bg-orange", column: "bg-orange-soft/60", exit: false },
  payment_pending: { label: "Payment pending", chip: "bg-destructive-soft text-destructive-fg", dot: "bg-destructive", column: "bg-destructive-soft/60", exit: false },
  enrolled: { label: "Enrolled", chip: "bg-success-soft text-success-fg", dot: "bg-success", column: "bg-success-soft/70", exit: false },
  nurture: { label: "Nurture", chip: "bg-slate-soft text-slate-fg", dot: "bg-slate-fg", column: "bg-slate-soft/70", exit: true },
  lost: { label: "Not interested", chip: "bg-mauve-soft text-mauve-fg", dot: "bg-mauve-fg", column: "bg-mauve-soft/70", exit: true },
  invalid: { label: "Bad data", chip: "border-dashed border-stone-line text-stone-fg", dot: "bg-stone-line", column: "bg-muted/60", exit: true },
}

export const stageLabel = (key: StageKey) => STAGE_META[key].label

export const isStageKey = (value: string): value is StageKey => value in STAGE_META
