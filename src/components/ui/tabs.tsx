"use client"

import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { Tabs as TabsPrimitive } from "radix-ui"

function Tabs({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn("group/tabs flex flex-col gap-5", className)}
      {...props}
    />
  )
}

// line    — reference text tabs: 48px, muted text, 2px brand underline on the active tab
// segment — reference calendar "Month / Week / Day" switch: bordered pill group, active = solid primary
// shrink-0: a scrolling row can otherwise be squeezed to nothing in a full-height flex column.
const tabsListVariants = cva("group/tabs-list flex max-w-full shrink-0 items-center overflow-x-auto", {
  variants: {
    variant: {
      line: "w-full gap-0 border-b",
      segment: "w-fit rounded-pill border border-input p-0.5",
    },
  },
  defaultVariants: {
    variant: "line",
  },
})

function TabsList({
  className,
  variant = "line",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> &
  VariantProps<typeof tabsListVariants>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-variant={variant}
      className={cn(tabsListVariants({ variant }), className)}
      {...props}
    />
  )
}

function TabsTrigger({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center gap-2 text-sm whitespace-nowrap text-muted-foreground transition-colors duration-150 outline-none",
        "hover:text-foreground disabled:pointer-events-none disabled:opacity-50",
        "focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-inset",
        "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4.5",
        // line
        "group-data-[variant=line]/tabs-list:h-12 group-data-[variant=line]/tabs-list:px-4",
        "group-data-[variant=line]/tabs-list:after:absolute group-data-[variant=line]/tabs-list:after:inset-x-0 group-data-[variant=line]/tabs-list:after:-bottom-px group-data-[variant=line]/tabs-list:after:h-0.5 group-data-[variant=line]/tabs-list:after:bg-brand group-data-[variant=line]/tabs-list:after:opacity-0 group-data-[variant=line]/tabs-list:after:transition-opacity",
        "group-data-[variant=line]/tabs-list:data-[state=active]:text-primary-fg group-data-[variant=line]/tabs-list:data-[state=active]:after:opacity-100",
        // segment
        "group-data-[variant=segment]/tabs-list:h-8 group-data-[variant=segment]/tabs-list:rounded-pill group-data-[variant=segment]/tabs-list:px-4",
        "group-data-[variant=segment]/tabs-list:data-[state=active]:bg-primary group-data-[variant=segment]/tabs-list:data-[state=active]:text-primary-foreground",
        className
      )}
      {...props}
    />
  )
}

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn("flex-1 text-sm outline-none", className)}
      {...props}
    />
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent, tabsListVariants }
