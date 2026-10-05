import * as React from "react"
import { cn } from "@/lib/utils"

// DESIGN.md §8 "Inputs": 44px, radius 10, 1px #DEE2E6 border; focus = 2px brand border, no glow.
// The focus ring is drawn as a 1px inset ring on top of the 1px border, so nothing shifts.
export const fieldBase = [
  "w-full min-w-0 rounded-lg border border-input bg-transparent text-sm text-foreground transition-[border-color,box-shadow] duration-150 ease-standard outline-none",
  "placeholder:text-muted-foreground",
  "hover:border-muted-foreground/40",
  "focus-visible:border-brand focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-brand",
  "aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive",
  "data-[state=success]:border-success",
  "disabled:cursor-not-allowed disabled:bg-muted/50 disabled:text-muted-foreground disabled:hover:border-input",
  "read-only:bg-muted/40",
]

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        fieldBase,
        "h-11 px-3.5 file:mr-3 file:inline-flex file:h-7 file:rounded-pill file:border-0 file:bg-primary-soft file:px-3 file:text-xs file:text-primary-fg",
        className
      )}
      {...props}
    />
  )
}

export { Input }
