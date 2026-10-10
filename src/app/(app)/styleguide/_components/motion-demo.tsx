"use client"

import * as React from "react"
import { ChartColumnIcon, LayoutDashboardIcon, MenuIcon, PhoneCallIcon, SquareKanbanIcon, UsersIcon, type LucideIcon } from "lucide-react"

import { ACCENT_BAR, useAccentBar } from "@/components/shell/sidebar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

// Styleguide demos for DESIGN.md §13. They use the sidebar's own classes (globals.css) and
// accent bar hook, so what you see here is what the app does.

type DemoItem = { label: string; icon: LucideIcon; count?: number }

const SECTIONS: { label: string; items: DemoItem[] }[] = [
  { label: "Overview", items: [{ label: "Dashboard", icon: LayoutDashboardIcon }] },
  {
    label: "Calling",
    items: [
      { label: "Today's calls", icon: PhoneCallIcon, count: 4 },
      { label: "Pipeline", icon: SquareKanbanIcon },
    ],
  },
  {
    label: "Leads",
    items: [
      { label: "All leads", icon: UsersIcon },
      { label: "Reports", icon: ChartColumnIcon },
    ],
  },
]

function ItemBody({ item, current }: { item: DemoItem; current?: boolean }) {
  const Icon = item.icon
  return (
    <>
      <span aria-hidden className="nav-layer" data-shape="full" />
      <span aria-hidden className="nav-layer" data-shape="rail" />
      <span className="nav-icon relative">
        <Icon className="size-5 shrink-0" strokeWidth={1.5} />
      </span>
      <span className="side-fade relative flex-1 truncate text-left">{item.label}</span>
      {item.count !== undefined && (
        <Badge shape="count" variant="solid" tone="primary" className={cn("side-fade relative", current && "bg-card text-primary-fg")}>
          {item.count}
        </Badge>
      )}
    </>
  )
}

const ITEM = "nav-item relative flex min-h-10 w-full items-center gap-3 rounded-pill pr-3 pl-3.5 text-sm outline-none"
const itemColour = (current: boolean) =>
  current ? "text-sidebar-primary-foreground" : "text-sidebar-foreground hover:text-sidebar-accent-foreground"

const STATES: { label: string; force?: string; current?: boolean }[] = [
  { label: "Rest" },
  { label: "Hover: lift 2px, glow, icon nudge", force: "hover" },
  { label: "Pressed: 95%", force: "press" },
  { label: "Keyboard focus", force: "focus" },
  { label: "Current page", current: true },
]

/** Every nav item state, frozen. */
export function NavStates() {
  const { listRef, barRef } = useAccentBar("states")
  return (
    <div className="w-64 rounded-lg bg-sidebar px-3 py-3 shadow-card">
      <div ref={listRef} className="relative">
        <span ref={barRef} aria-hidden data-ready="false" className={ACCENT_BAR} />
        <ul className="flex flex-col gap-2">
          {STATES.map((s) => (
            <li key={s.label}>
              <div data-force={s.force} aria-current={s.current ? "page" : undefined} className={cn(ITEM, itemColour(!!s.current))}>
                <ItemBody item={{ label: s.label, icon: s.current ? PhoneCallIcon : LayoutDashboardIcon }} current={s.current} />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

/** A working sidebar: click items to move the bar, collapse it to the 72px rail. */
export function SidebarDemo() {
  const [current, setCurrent] = React.useState("Today's calls")
  const [collapsed, setCollapsed] = React.useState(false)
  const { listRef, barRef } = useAccentBar(current)

  return (
    <div className="flex flex-col gap-3">
      <Button variant="outline" size="sm" className="self-start" onClick={() => setCollapsed((c) => !c)} aria-pressed={collapsed}>
        <MenuIcon /> {collapsed ? "Expand" : "Collapse"}
      </Button>
      <div className="relative h-88 overflow-hidden rounded-lg border bg-background">
        <div
          data-collapsed={collapsed}
          className="side-shell absolute inset-y-0 -left-8 w-[calc(var(--spacing-sidebar)+--spacing(8))] overflow-clip bg-sidebar pl-8 shadow-sidebar"
        >
          <div className="side-track h-full px-3 py-3">
            <div ref={listRef} className="relative">
              <span ref={barRef} aria-hidden data-ready="false" className={ACCENT_BAR} />
              {SECTIONS.map((section) => (
                <div key={section.label} className="mt-3 first:mt-0">
                  <p className="mb-2 border-b-[1.5px] border-dashed border-border px-3.5 pb-2 text-2xs font-extrabold tracking-[0.12em] text-muted-foreground uppercase">
                    <span className="side-fade block">{section.label}</span>
                  </p>
                  <ul className="flex flex-col gap-1">
                    {section.items.map((item) => {
                      const on = item.label === current
                      return (
                        <li key={item.label}>
                          <button
                            type="button"
                            aria-current={on ? "page" : undefined}
                            aria-label={collapsed ? item.label : undefined}
                            onClick={() => setCurrent(item.label)}
                            className={cn(ITEM, itemColour(on))}
                          >
                            <ItemBody item={item} current={on} />
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div
          className={cn(
            "absolute inset-y-0 right-0 left-sidebar flex flex-col gap-3 p-4 transition-[translate] duration-350 ease-bounce motion-reduce:transition-none",
            collapsed && "-translate-x-[calc(var(--spacing-sidebar)-var(--spacing-rail))]",
          )}
        >
          <p className="text-card-title text-foreground">{current}</p>
          <div className="h-3 w-3/4 rounded-full bg-muted" />
          <div className="h-3 w-1/2 rounded-full bg-muted" />
        </div>
      </div>
    </div>
  )
}
