import { tone as toneClasses, type Tone } from "@/lib/tones"
import { cn } from "@/lib/utils"

type MiniBarsProps = {
  data: number[]
  tone?: Tone
  /** Height comes from the class (default h-8); bar heights are relative to the max value. */
  className?: string
  label?: string
}

// DESIGN.md §9 "Sparklines": 8–10 thin rounded bars in one colour.
export function MiniBars({ data, tone = "primary", className, label }: MiniBarsProps) {
  const max = Math.max(...data, 1)
  return (
    <div role="img" aria-label={label ?? "Trend"} className={cn("flex h-8 items-end gap-1", className)}>
      {data.map((v, i) => (
        <span
          key={i}
          className={cn("w-1 min-h-0.5 rounded-full", toneClasses[tone].dot)}
          style={{ height: `${(v / max) * 100}%` }}
        />
      ))}
    </div>
  )
}
