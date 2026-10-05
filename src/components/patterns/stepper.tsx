import { CheckIcon } from "lucide-react"

import { cn } from "@/lib/utils"

export type Step = { label: string; optional?: boolean }

// DESIGN.md §8 "Stepper": 24px numbered circles, 12px labels, 1px connectors.
// Done = primary with a check, current = primary, upcoming = muted.
export function Stepper({ steps, current, className }: { steps: Step[]; current: number; className?: string }) {
  return (
    <ol className={cn("flex w-full items-start", className)}>
      {steps.map((step, i) => {
        const done = i < current
        const active = i === current
        return (
          <li key={step.label} className="flex flex-1 flex-col items-center gap-2 text-center" aria-current={active ? "step" : undefined}>
            <div className="flex w-full items-center">
              <span className={cn("h-px flex-1", i === 0 ? "invisible" : done || active ? "bg-brand" : "bg-border")} />
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full text-xs tabular",
                  done || active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                )}
              >
                {done ? <CheckIcon className="size-3.5" strokeWidth={2.5} /> : i + 1}
              </span>
              <span className={cn("h-px flex-1", i === steps.length - 1 ? "invisible" : done ? "bg-brand" : "bg-border")} />
            </div>
            <span className={cn("px-1 text-xs", active ? "font-medium text-foreground" : "text-muted-foreground")}>
              {step.label}
              {step.optional && <span className="block text-2xs text-muted-foreground">Optional</span>}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
