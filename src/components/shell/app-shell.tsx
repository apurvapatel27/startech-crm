"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { BellIcon, EllipsisVerticalIcon, LogOutIcon, MenuIcon, MoonIcon, SearchIcon, SunIcon, UserRoundIcon } from "lucide-react"

import { InitialsAvatar } from "@/components/patterns/initials-avatar"
import { useTheme } from "@/components/theme/theme-provider"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { currentUser, ROLE_LABEL } from "@/lib/sample-data"
import { cn } from "@/lib/utils"
import { Logo } from "./logo"
import { SidebarContent } from "./sidebar"
import { ThemeToggle } from "./theme-toggle"

// White icons on the blue bar, with a translucent white hover.
const barButton =
  "text-topbar-foreground hover:bg-topbar-foreground/15 hover:text-topbar-foreground focus-visible:ring-topbar-foreground/60 focus-visible:ring-offset-topbar"

export function AppShell({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = React.useState(false)
  const [collapsed, setCollapsed] = React.useState(false)
  const pathname = usePathname()

  // Close the drawer after navigation.
  const [lastPath, setLastPath] = React.useState(pathname)
  if (lastPath !== pathname) {
    setLastPath(pathname)
    setMobileOpen(false)
  }

  const toggleMenu = () => {
    if (window.matchMedia("(min-width: 1200px)").matches) setCollapsed((c) => !c)
    else setMobileOpen(true)
  }

  return (
    <div className="min-h-dvh">
      <header className="fixed inset-x-0 top-0 z-40 flex h-topbar items-center bg-topbar px-2 text-topbar-foreground sm:px-4 lg:px-0">
        <div className="hidden h-full w-sidebar shrink-0 items-center px-6 lg:flex">
          <Logo />
        </div>
        <div className="flex flex-1 items-center gap-1 lg:px-4">
          <Button variant="ghost" size="icon-lg" className={barButton} onClick={toggleMenu} aria-label="Open menu">
            <MenuIcon className="size-5" strokeWidth={1.5} />
          </Button>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon-lg" className={cn(barButton, "hidden sm:inline-flex")} aria-label="Search leads">
                <SearchIcon className="size-5" strokeWidth={1.5} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Search leads</TooltipContent>
          </Tooltip>

          <div className="flex flex-1 justify-center lg:hidden">
            <Logo className="text-base" />
          </div>
          <div className="hidden flex-1 lg:block" />

          {/* sm and up: icons in the bar */}
          <div className="hidden items-center gap-1 sm:flex">
            <ThemeToggle size="icon-lg" className={barButton} />
            <NotificationsButton />
            <ProfileMenu />
          </div>
          {/* Phones: everything in one overflow menu (DESIGN.md §15) */}
          <MobileOverflow />
        </div>
      </header>

      <aside
        className={cn(
          "fixed top-topbar bottom-0 left-0 z-30 hidden w-sidebar bg-sidebar shadow-sidebar",
          !collapsed && "lg:block",
        )}
      >
        <SidebarContent />
      </aside>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" showCloseButton={false} className="lg:hidden">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <SheetDescription className="sr-only">Main navigation</SheetDescription>
          <div className="flex h-topbar shrink-0 items-center px-6 text-primary-fg">
            <Logo />
          </div>
          <div className="min-h-0 flex-1">
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>

      <main className={cn("pt-topbar", !collapsed && "lg:pl-sidebar")}>
        <div className="mx-auto w-full max-w-content px-4 py-5 sm:px-6 sm:py-6">{children}</div>
      </main>
    </div>
  )
}

function NotificationsButton() {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-lg" className={cn(barButton, "relative")} aria-label="Notifications, 3 new">
          <BellIcon className="size-5" strokeWidth={1.5} />
          <span className="absolute top-2 right-2.5 flex size-2">
            <span className="absolute inline-flex size-full animate-heartbit rounded-full bg-warning" />
            <span className="relative inline-flex size-2 rounded-full bg-warning" />
          </span>
        </Button>
      </TooltipTrigger>
      <TooltipContent>3 new follow-ups</TooltipContent>
    </Tooltip>
  )
}

function ProfileMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-lg" className={cn(barButton, "p-0")} aria-label="Account">
          <InitialsAvatar name={currentUser.name} size="sm" className="ring-2 ring-topbar-foreground/70" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="flex items-center gap-3 py-2">
          <InitialsAvatar name={currentUser.name} />
          <span>
            <span className="block text-sm text-foreground">{currentUser.name}</span>
            <span className="block font-normal">{ROLE_LABEL[currentUser.role]}</span>
          </span>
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
  )
}

function MobileOverflow() {
  const { setTheme } = useTheme()
  const toggleTheme = () => setTheme(document.documentElement.classList.contains("dark") ? "light" : "dark")

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-lg" className={cn(barButton, "sm:hidden")} aria-label="More">
          <EllipsisVerticalIcon className="size-5" strokeWidth={1.5} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuItem>
          <SearchIcon /> Search leads
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={toggleTheme}>
          <MoonIcon className="dark:hidden" />
          <SunIcon className="hidden dark:block" />
          <span className="dark:hidden">Dark mode</span>
          <span className="hidden dark:inline">Light mode</span>
        </DropdownMenuItem>
        <DropdownMenuItem>
          <BellIcon /> Notifications
          <span className="ml-auto size-2 rounded-full bg-warning" />
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem>
          <UserRoundIcon /> My profile
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive">
          <LogOutIcon /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
