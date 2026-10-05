import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"
import { tone as toneClasses, TONES, type Tone } from "@/lib/tones"

// DESIGN.md §8 "Badges / chips":
//   chip   — metric chip, radius 16, 26px tall (e.g. "25%")
//   status — table status chip, radius 8
//   tag    — small solid tag on kanban cards
//   count  — round count badge in the sidebar
const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1.5 border border-transparent font-normal whitespace-nowrap tabular [&>svg]:pointer-events-none [&>svg]:size-3.5",
  {
    variants: {
      variant: {
        soft: "",
        solid: "",
        outline: "bg-transparent",
      },
      shape: {
        chip: "h-6.5 rounded-xl px-3 text-xs",
        status: "h-6 rounded-md px-2.5 text-xs",
        tag: "h-5.5 rounded-sm px-2 text-2xs",
        count: "size-5.5 rounded-full p-0 text-2xs",
      },
      tone: Object.fromEntries(TONES.map((t) => [t, ""])) as Record<Tone, string>,
    },
    compoundVariants: TONES.flatMap((t) => [
      { variant: "soft" as const, tone: t, className: toneClasses[t].soft },
      { variant: "solid" as const, tone: t, className: toneClasses[t].solid },
      { variant: "outline" as const, tone: t, className: toneClasses[t].outline },
    ]),
    defaultVariants: {
      variant: "soft",
      shape: "chip",
      tone: "primary",
    },
  }
)

function Badge({
  className,
  variant,
  shape,
  tone,
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span"

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant, shape, tone }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
