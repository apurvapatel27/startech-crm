import { Card } from "@/components/ui/card"
import { tone as toneClasses, type Tone } from "@/lib/tones"
import { cn } from "@/lib/utils"
import { MiniBars } from "./mini-bars"

export type Kpi = {
  label: string
  value: string
  tone: Tone
  /** Sparkline values, 8–10 points. */
  data: number[]
  hint?: string
}

// DESIGN.md §8 "Segmented KPI card": one card split into equal cells by 1px dividers, each with a
// 4px state bar on its left.
// 4 across from lg, 2 × 2 below (user decision). Dividers come from gap-px over the border colour.
export function KpiStrip({ items, className }: { items: Kpi[]; className?: string }) {
  return (
    <Card className={cn("grid grid-cols-2 gap-px overflow-hidden bg-border p-0 lg:grid-cols-4", className)}>
      {items.map((k) => (
        <div key={k.label} className="relative flex flex-col bg-card">
          <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1", toneClasses[k.tone].dot)} />
          <div className="flex flex-1 flex-col items-center gap-3 px-3 pt-5 pb-4 text-center sm:pt-6">
            <p className="text-sm font-medium text-foreground sm:text-lg">{k.label}</p>
            <MiniBars data={k.data} tone={k.tone} className="h-10" label={`${k.label} trend`} />
          </div>
          <div className="flex items-baseline justify-center gap-2 border-t px-3 py-3">
            <span className={cn("text-display tabular", toneClasses[k.tone].text)}>{k.value}</span>
            {k.hint && <span className="text-xs text-muted-foreground">{k.hint}</span>}
          </div>
        </div>
      ))}
    </Card>
  )
}
