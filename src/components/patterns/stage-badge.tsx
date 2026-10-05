import { STAGE_META, type StageKey } from "@/lib/stages"
import { cn } from "@/lib/utils"

type StageBadgeProps = {
  stage: StageKey
  /** Show a leading colour dot (used on dense tables). */
  dot?: boolean
  size?: "default" | "sm"
  className?: string
}

// Status chip shape (radius 8) from DESIGN.md §8, coloured per stage (src/lib/stages.ts).
export function StageBadge({ stage, dot, size = "default", className }: StageBadgeProps) {
  const meta = STAGE_META[stage]
  return (
    <span
      data-stage={stage}
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-1.5 border border-transparent whitespace-nowrap",
        size === "sm" ? "h-5.5 rounded-sm px-2 text-2xs" : "h-6 rounded-md px-2.5 text-xs",
        meta.chip,
        className,
      )}
    >
      {dot && <span className={cn("size-1.5 rounded-full", meta.dot)} aria-hidden="true" />}
      {meta.label}
    </span>
  )
}

/** Small dot + label, for legends and dropdown items. */
export function StageDot({ stage, className }: { stage: StageKey; className?: string }) {
  const meta = STAGE_META[stage]
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span className={cn("size-2 shrink-0 rounded-full", meta.dot)} aria-hidden="true" />
      {meta.label}
    </span>
  )
}
