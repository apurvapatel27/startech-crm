"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ChevronDownIcon } from "lucide-react"

import { InitialsAvatar } from "@/components/patterns/initials-avatar"
import { Badge } from "@/components/ui/badge"
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { ROLE_LABEL } from "@/lib/roles"
import { cn } from "@/lib/utils"
import { navFor, type NavItem } from "./nav"
import { AccountMenuItems } from "./account-menu"
import { useUser } from "./user-context"

type SidebarContentProps = {
  onNavigate?: () => void
  callsDue?: number
  /** Desktop icon rail: labels fade out and each item shows its label as a tooltip. */
  collapsed?: boolean
  /** Phone drawer: items enter one after another. */
  stagger?: boolean
}

// DESIGN.md §2 and §13: profile banner, section labels with a dashed rule, pill nav items with
// Flip7's bounce, and one accent bar that slides to the current page. The motion itself lives in
// globals.css (.nav-item, .nav-layer, .nav-bar, .side-fade).
export function SidebarContent({ onNavigate, callsDue, collapsed = false, stagger = false }: SidebarContentProps) {
  const pathname = usePathname()
  const user = useUser()
  const { listRef, barRef } = useAccentBar(pathname)

  let order = 0
  const enter = () => (stagger ? { style: { animationDelay: `${order++ * 30}ms` }, className: "motion-safe:animate-nav-enter" } : {})

  return (
    <div className="flex h-full flex-col" data-collapsed={collapsed}>
      <ProfileBanner />
      <nav aria-label="Main" className="flex-1 overflow-x-hidden overflow-y-auto px-3 pt-2 pb-6">
        <div ref={listRef} className="relative">
          <span
            ref={barRef}
            aria-hidden
            data-ready="false"
            className={ACCENT_BAR}
          />
          {navFor(user.role).map((section) => {
            const heading = enter()
            return (
              <div key={section.label} className="mt-4 first:mt-2">
                <p
                  style={heading.style}
                  className={cn(
                    "mb-2 border-b-[1.5px] border-dashed border-border px-3.5 pb-2 text-2xs font-extrabold tracking-[0.12em] text-muted-foreground uppercase",
                    heading.className,
                  )}
                >
                  <span className="side-fade block">{section.label}</span>
                </p>
                <ul className="flex flex-col gap-1">
                  {section.items.map((item) => {
                    const motion = enter()
                    return (
                      <li key={item.href} style={motion.style} className={motion.className}>
                        <NavLink
                          item={item}
                          pathname={pathname}
                          collapsed={collapsed}
                          count={item.countKey === "callsDue" ? callsDue : undefined}
                          onNavigate={onNavigate}
                        />
                      </li>
                    )
                  })}
                </ul>
              </div>
            )
          })}
        </div>
      </nav>
    </div>
  )
}

/**
 * One accent bar shared by every item in a list: it slides to the item marked aria-current="page"
 * whenever `current` changes. The first placement doesn't animate, and a hidden list (below lg)
 * is placed once it shows.
 */
export function useAccentBar(current: unknown) {
  const listRef = React.useRef<HTMLDivElement>(null)
  const barRef = React.useRef<HTMLSpanElement>(null)

  React.useLayoutEffect(() => {
    const list = listRef.current
    const bar = barRef.current
    if (!list || !bar) return
    const place = () => {
      if (!list.offsetHeight) return
      const item = list.querySelector<HTMLElement>('[aria-current="page"]')?.closest("li")
      if (!item) {
        bar.style.opacity = "0"
        return
      }
      const top = item.getBoundingClientRect().top - list.getBoundingClientRect().top
      bar.style.translate = `0 ${top + (item.offsetHeight - bar.offsetHeight) / 2}px`
      bar.style.opacity = "1"
      if (bar.dataset.ready === "false") requestAnimationFrame(() => (bar.dataset.ready = "true"))
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(list)
    return () => observer.disconnect()
  }, [current])

  return { listRef, barRef }
}

/** The bar itself; sits inside the list's padding at the sidebar's left edge. */
export const ACCENT_BAR = "nav-bar absolute top-0 -left-3 h-6 w-1 rounded-r-full bg-sidebar-primary shadow-glow-nav"

type NavLinkProps = { item: NavItem; pathname: string; collapsed: boolean; count?: number; onNavigate?: () => void }

function NavLink({ item, pathname, collapsed, count, onNavigate }: NavLinkProps) {
  // Only the rail shows tooltips; the open sidebar already shows the label.
  const [tip, setTip] = React.useState(false)
  // "/import" must not light up on "/import/history".
  const active =
    pathname === item.href || (pathname.startsWith(`${item.href}/`) && !(item.href === "/import" && pathname.startsWith("/import/history")))
  const Icon = item.icon
  const due = count !== undefined && count > 0 ? (count > 99 ? "99+" : String(count)) : null

  return (
    <Tooltip open={collapsed && tip} onOpenChange={setTip}>
      <TooltipTrigger asChild>
        <Link
          href={item.href}
          onClick={onNavigate}
          aria-current={active ? "page" : undefined}
          className={cn(
            "nav-item relative flex min-h-10 items-center gap-3 rounded-pill pr-3 pl-3.5 text-sm outline-none",
            active ? "text-sidebar-primary-foreground" : "text-sidebar-foreground hover:text-sidebar-accent-foreground",
          )}
        >
          <span aria-hidden className="nav-layer" data-shape="full" />
          <span aria-hidden className="nav-layer" data-shape="rail" />
          <span className="nav-icon relative">
            <Icon className="size-5 shrink-0" strokeWidth={1.5} />
            {due && (
              // In the rail the count sits on the icon.
              <span
                aria-hidden
                className={cn(
                  "side-rail-only absolute -top-1.5 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-2xs leading-none tabular",
                  active ? "bg-card text-primary-fg" : "bg-primary text-primary-foreground",
                )}
              >
                {due}
              </span>
            )}
          </span>
          <span className="side-fade relative flex-1 truncate">{item.label}</span>
          {due && (
            <Badge
              shape="count"
              variant="solid"
              tone="primary"
              className={cn("side-fade relative", active && "bg-card text-primary-fg")}
              aria-label={`${count} calls due now`}
            >
              {due}
            </Badge>
          )}
        </Link>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={10}>
        {item.label}
        {due && ` · ${due} due`}
      </TooltipContent>
    </Tooltip>
  )
}

function ProfileBanner() {
  const user = useUser()
  return (
    <div className="relative h-36 shrink-0 overflow-hidden bg-brand-pattern">
      {user.coverUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- Storage URL, already resized to 1600px
        <img src={user.coverUrl} alt="" className="absolute inset-0 size-full object-cover" />
      )}
      <div className="absolute top-5 left-3">
        <InitialsAvatar name={user.name} src={user.avatarUrl} size="lg" className="ring-2 ring-pattern-foreground/80" />
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger className="absolute inset-x-0 bottom-0 flex h-11 items-center gap-2 bg-overlay px-4 text-left text-pattern-foreground outline-none focus-visible:ring-2 focus-visible:ring-pattern-foreground/60 focus-visible:ring-inset">
          <span className="side-fade min-w-0 flex-1">
            <span className="block truncate text-sm leading-tight">{user.name}</span>
            <span className="block truncate text-2xs leading-tight text-pattern-foreground/80">{ROLE_LABEL[user.role]}</span>
          </span>
          <ChevronDownIcon className="size-4.5" strokeWidth={1.5} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <AccountMenuItems />
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
