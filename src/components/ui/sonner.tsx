"use client"

import { useTheme } from "@/components/theme/theme-provider"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

import { cn } from "@/lib/utils"

// DESIGN.md §8 "Toasts": white surface, radius 10, popover shadow, 34px soft-tint icon circle,
// bottom-right on desktop and bottom-centre on mobile, 4s auto-dismiss.
const iconCircle = "flex size-8.5 shrink-0 items-center justify-center rounded-full [&>svg]:size-4.5"

const Toaster = ({ ...props }: ToasterProps) => {
  const { resolvedTheme = "light" } = useTheme()

  return (
    <Sonner
      theme={resolvedTheme as ToasterProps["theme"]}
      position="bottom-right"
      // Clear of the Zoom Phone button docked bottom-right.
      offset={{ bottom: 72, right: 16 }}
      mobileOffset={{ bottom: 64 }}
      duration={4000}
      gap={12}
      icons={{
        success: <span className={cn(iconCircle, "bg-success-soft text-success-fg")}><CircleCheckIcon /></span>,
        info: <span className={cn(iconCircle, "bg-primary-soft text-primary-fg")}><InfoIcon /></span>,
        warning: <span className={cn(iconCircle, "bg-warning-soft text-warning-fg")}><TriangleAlertIcon /></span>,
        error: <span className={cn(iconCircle, "bg-destructive-soft text-destructive-fg")}><OctagonXIcon /></span>,
        loading: <span className={cn(iconCircle, "bg-muted text-muted-foreground")}><Loader2Icon className="animate-spin" /></span>,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "group flex w-full items-center gap-3 rounded-lg bg-popover p-3.5 pr-4 text-sm text-popover-foreground shadow-popover sm:w-(--width)",
          icon: "m-0! size-auto!",
          content: "flex min-w-0 flex-1 flex-col gap-0.5",
          title: "font-medium text-foreground",
          description: "text-muted-foreground",
          actionButton:
            "ml-auto h-8 shrink-0 rounded-pill px-3 text-sm text-primary-fg transition-colors hover:bg-primary-soft",
          cancelButton:
            "h-8 shrink-0 rounded-pill px-3 text-sm text-muted-foreground transition-colors hover:bg-accent",
          closeButton: "border-border! bg-popover! text-muted-foreground!",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
