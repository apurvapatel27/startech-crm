import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"
import { tone as toneClasses, TONES, type Tone } from "@/lib/tones"

// DESIGN.md §8: pill buttons in the theme's sans at 500 (Flip7). Primary fills add a gloss
// highlight and a glow in their own colour; every button shrinks to 95% while pressed (globals.css).
const GLOSS = [
  "relative shadow-glow-primary disabled:shadow-none",
  "before:pointer-events-none before:absolute before:inset-0 before:rounded-[inherit] before:bg-linear-to-b before:from-white/20 before:to-transparent before:to-40% disabled:before:hidden",
]

const buttonVariants = cva(
  [
    "group/button inline-flex shrink-0 items-center justify-center gap-2 rounded-pill border border-transparent font-medium whitespace-nowrap select-none",
    "outline-none",
    "focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    "disabled:pointer-events-none disabled:border-transparent disabled:bg-muted disabled:text-muted-foreground",
    "aria-invalid:ring-2 aria-invalid:ring-destructive/40",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4.5",
  ],
  {
    variants: {
      variant: {
        solid: "hover:brightness-95 dark:hover:brightness-110",
        soft: "hover:brightness-95 dark:hover:brightness-125",
        outline: "border bg-transparent disabled:bg-transparent",
        ghost: "bg-transparent disabled:bg-transparent",
        link: "h-auto! rounded-sm px-0! text-primary-fg underline-offset-4 hover:underline",
        // Aliases used by shadcn internals.
        default: "hover:brightness-95 dark:hover:brightness-110",
        secondary: "hover:brightness-95 dark:hover:brightness-110",
        destructive: "hover:brightness-95 dark:hover:brightness-110",
      },
      tone: Object.fromEntries(TONES.map((t) => [t, ""])) as Record<Tone, string>,
      size: {
        sm: "h-8 px-2.5 text-xs [&_svg:not([class*='size-'])]:size-4",
        default: "h-9 px-4 text-sm",
        lg: "h-10.5 px-5.5 text-base",
        "icon-sm": "size-7 rounded-full [&_svg:not([class*='size-'])]:size-4",
        icon: "size-8.5 rounded-full",
        "icon-lg": "size-10 rounded-full",
        fab: "size-14 rounded-full shadow-popover [&_svg:not([class*='size-'])]:size-6",
        "fab-sm": "size-10 rounded-full shadow-popover",
        // Alias used by shadcn internals.
        xs: "h-7 px-2 text-xs",
        "icon-xs": "size-6 rounded-full [&_svg:not([class*='size-'])]:size-3.5",
      },
    },
    compoundVariants: [
      ...TONES.flatMap((t) => [
        { variant: "solid" as const, tone: t, className: toneClasses[t].solid },
        { variant: "soft" as const, tone: t, className: toneClasses[t].soft },
        { variant: "outline" as const, tone: t, className: toneClasses[t].outline },
        { variant: "ghost" as const, tone: t, className: toneClasses[t].ghost },
      ]),
      { variant: "default", className: toneClasses.primary.solid },
      { variant: ["solid", "default"], tone: "primary", className: GLOSS },
      { variant: "secondary", className: toneClasses.secondary.solid },
      { variant: "destructive", className: toneClasses.destructive.solid },
    ],
    defaultVariants: {
      variant: "solid",
      tone: "primary",
      size: "default",
    },
  }
)

type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }

function Button({
  className,
  variant = "solid",
  tone,
  size = "default",
  asChild = false,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button"
  // Ghost and outline default to neutral when no tone is given (shadcn internals rely on this).
  const resolvedTone = tone ?? (variant === "ghost" || variant === "outline" ? "neutral" : "primary")

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, tone: resolvedTone, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants, type ButtonProps }
