"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { ChevronDownIcon, LogOutIcon, UserRoundIcon } from "lucide-react"

import { InitialsAvatar } from "@/components/patterns/initials-avatar"
import { Badge } from "@/components/ui/badge"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { currentUser, ROLE_LABEL } from "@/lib/sample-data"
import { cn } from "@/lib/utils"
import { NAV } from "./nav"

// DESIGN.md §2: 256px white sidebar, profile banner, section labels, pill nav items.
// Active item is the solid coral pill with navy text; hover is a coral tint.
export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()

  return (
    <div className="flex h-full flex-col">
      <ProfileBanner />
      <nav aria-label="Main" className="flex-1 overflow-y-auto px-4 pt-2 pb-6">
        {NAV.map((section) => (
          <div key={section.label} className="mt-4 first:mt-2">
            <p className="px-4 pb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {section.label}
            </p>
            <ul className="flex flex-col gap-1">
              {section.items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`)
                const Icon = item.icon
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group/nav flex h-11 items-center gap-3 rounded-pill px-4 text-sm transition-colors duration-150 ease-standard outline-none",
                        "focus-visible:ring-2 focus-visible:ring-ring/40",
                        active
                          ? "bg-sidebar-primary text-sidebar-primary-foreground"
                          : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                      )}
                    >
                      <Icon className="size-5 shrink-0" strokeWidth={1.5} />
                      <span className="flex-1 truncate">{item.label}</span>
                      {item.count !== undefined && (
                        <Badge
                          shape="count"
                          variant="solid"
                          tone="primary"
                          className={cn(active && "bg-card text-primary-fg")}
                        >
                          {item.count}
                        </Badge>
                      )}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  )
}

function ProfileBanner() {
  return (
    <div className="relative h-36 shrink-0 overflow-hidden bg-brand-pattern">
      <div className="absolute top-5 left-4">
        <InitialsAvatar name={currentUser.name} size="lg" className="ring-2 ring-topbar-foreground/80" />
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger className="absolute inset-x-0 bottom-0 flex h-11 items-center gap-2 bg-overlay px-4 text-left text-topbar-foreground outline-none focus-visible:ring-2 focus-visible:ring-topbar-foreground/60 focus-visible:ring-inset">
          <span className="flex-1 truncate">{currentUser.name}</span>
          <ChevronDownIcon className="size-4.5" strokeWidth={1.5} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel>
            <span className="block text-foreground">{currentUser.name}</span>
            <span className="block text-xs font-normal">{ROLE_LABEL[currentUser.role]}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem>
            <UserRoundIcon /> My profile
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive">
            <LogOutIcon /> Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
