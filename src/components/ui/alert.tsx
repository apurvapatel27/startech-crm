import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

// DESIGN.md §8: alerts follow the reference — radius 10, 12px/500 text,
// three styles: soft (tint), filled (solid) and outlined.
const alertVariants = cva(
  "group/alert relative grid w-full items-start gap-0.5 rounded-lg border border-transparent px-4 py-3 text-left text-sm has-[>svg]:grid-cols-[auto_1fr] has-[>svg]:gap-x-3 *:[svg]:row-span-2 *:[svg]:mt-0.5 *:[svg]:size-4.5 *:[svg]:text-current",
  {
    variants: {
      variant: {
        soft: "",
        filled: "",
        outlined: "bg-transparent",
      },
      tone: {
        info: "",
        primary: "",
        success: "",
        warning: "",
        destructive: "",
      },
    },
    compoundVariants: [
      { variant: "soft", tone: "info", className: "bg-info-soft text-info-fg" },
      { variant: "soft", tone: "primary", className: "bg-primary-soft text-primary-fg" },
      { variant: "soft", tone: "success", className: "bg-success-soft text-success-fg" },
      { variant: "soft", tone: "warning", className: "bg-warning-soft text-warning-fg" },
      { variant: "soft", tone: "destructive", className: "bg-destructive-soft text-destructive-fg" },
      { variant: "filled", tone: "info", className: "bg-info text-info-foreground" },
      { variant: "filled", tone: "primary", className: "bg-primary text-primary-foreground" },
      { variant: "filled", tone: "success", className: "bg-success text-success-foreground" },
      { variant: "filled", tone: "warning", className: "bg-warning text-warning-foreground" },
      { variant: "filled", tone: "destructive", className: "bg-destructive text-destructive-foreground" },
      { variant: "outlined", tone: "info", className: "border-info text-info-fg" },
      { variant: "outlined", tone: "primary", className: "border-brand text-primary-fg" },
      { variant: "outlined", tone: "success", className: "border-success text-success-fg" },
      { variant: "outlined", tone: "warning", className: "border-warning text-warning-fg" },
      { variant: "outlined", tone: "destructive", className: "border-destructive text-destructive-fg" },
    ],
    defaultVariants: {
      variant: "soft",
      tone: "info",
    },
  }
)

function Alert({
  className,
  variant,
  tone,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div data-slot="alert" role="alert" className={cn(alertVariants({ variant, tone }), className)} {...props} />
  )
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn("font-medium group-has-[>svg]/alert:col-start-2", className)}
      {...props}
    />
  )
}

function AlertDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn("text-sm opacity-95 group-has-[>svg]/alert:col-start-2 [&_a]:underline [&_a]:underline-offset-3", className)}
      {...props}
    />
  )
}

function AlertAction({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="alert-action" className={cn("col-start-2 mt-2 flex gap-2", className)} {...props} />
}

export { Alert, AlertTitle, AlertDescription, AlertAction }
