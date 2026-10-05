import * as React from "react"
import { cn } from "@/lib/utils"

// DESIGN.md §8 "Cards": white surface, radius 10, soft shadow, 30px padding (20px below sm).
// `nested` cards (inside another card) use a 1px border instead of a shadow.
function Card({
  className,
  nested = false,
  ...props
}: React.ComponentProps<"div"> & { nested?: boolean }) {
  return (
    <div
      data-slot="card"
      data-nested={nested || undefined}
      className={cn(
        "flex min-w-0 flex-col rounded-lg bg-card text-card-foreground",
        nested ? "border" : "shadow-card",
        className
      )}
      {...props}
    />
  )
}

// `divided` turns the header into a bar with a bottom border (tables, settings).
function CardHeader({
  className,
  divided = false,
  ...props
}: React.ComponentProps<"div"> & { divided?: boolean }) {
  return (
    <div
      data-slot="card-header"
      data-divided={divided || undefined}
      className={cn(
        "flex flex-wrap items-start justify-between gap-x-4 gap-y-3 px-5 sm:px-7.5",
        divided ? "border-b py-4" : "pt-5 pb-5 sm:pt-7.5 sm:pb-6",
        className
      )}
      {...props}
    />
  )
}

function CardTitle({ className, ...props }: React.ComponentProps<"h2">) {
  return (
    <h2
      data-slot="card-title"
      className={cn("font-heading text-lg font-bold text-foreground", className)}
      {...props}
    />
  )
}

function CardDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="card-description"
      className={cn("mt-0.5 text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-action"
      className={cn("flex shrink-0 items-center gap-2", className)}
      {...props}
    />
  )
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-content"
      className={cn(
        "px-5 pb-5 first:pt-5 sm:px-7.5 sm:pb-7.5 sm:first:pt-7.5",
        "[[data-divided]+&]:pt-5 sm:[[data-divided]+&]:pt-7.5",
        className
      )}
      {...props}
    />
  )
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn("flex flex-wrap items-center gap-3 border-t px-5 py-4 sm:px-7.5", className)}
      {...props}
    />
  )
}

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
}
