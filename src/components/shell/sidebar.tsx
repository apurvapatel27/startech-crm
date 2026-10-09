"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { ChevronDownIcon } from "lucide-react"

import { InitialsAvatar } from "@/components/patterns/initials-avatar"
import { Badge } from "@/components/ui/badge"
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { ROLE_LABEL } from "@/lib/roles"
import { cn } from "@/lib/utils"
import { navFor } from "./nav"
import { AccountMenuItems } from "./account-menu"
import { useUser } from "./user-context"

// DESIGN.md §2: 256px white sidebar, profile banner, section labels, pill nav items.
// Active item is a solid pill in the theme's sidebar colour; hover is a neutral tint.
export function SidebarContent({ onNavigate, callsDue }: { onNavigate?: () => void; callsDue?: number }) {
  const pathname = usePathname()
  const user = useUser()

  return (
    <div className="flex h-full flex-col">
      <ProfileBanner />
      <nav aria-label="Main" className="flex-1 overflow-y-auto px-4 pt-2 pb-6">
        {navFor(user.role).map((section) => (
          <div key={section.label} className="mt-4 first:mt-2">
            <p className="px-4 pb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {section.label}
            </p>
            <ul className="flex flex-col gap-1">
              {section.items.map((item) => {
                // "/import" must not light up on "/import/history".
                const active =
                  pathname === item.href ||
                  (pathname.startsWith(`${item.href}/`) && !(item.href === "/import" && pathname.startsWith("/import/history")))
                const Icon = item.icon
                const count = item.countKey === "callsDue" ? callsDue : undefined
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
                      {count !== undefined && count > 0 && (
                        <Badge
                          shape="count"
                          variant="solid"
                          tone="primary"
                          className={cn(active && "bg-card text-primary-fg")}
                          aria-label={`${count} calls due now`}
                        >
                          {count > 99 ? "99+" : count}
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
  const user = useUser()
  return (
    <div className="relative h-36 shrink-0 overflow-hidden bg-brand-pattern">
      {user.coverUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- Storage URL, already resized to 1600px
        <img src={user.coverUrl} alt="" className="absolute inset-0 size-full object-cover" />
      )}
      <div className="absolute top-5 left-4">
        <InitialsAvatar name={user.name} src={user.avatarUrl} size="lg" className="ring-2 ring-pattern-foreground/80" />
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger className="absolute inset-x-0 bottom-0 flex h-11 items-center gap-2 bg-overlay px-4 text-left text-pattern-foreground outline-none focus-visible:ring-2 focus-visible:ring-pattern-foreground/60 focus-visible:ring-inset">
          <span className="min-w-0 flex-1">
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
