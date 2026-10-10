"use client"

import * as React from "react"
import { usePathname, useRouter } from "next/navigation"
import { EllipsisVerticalIcon, MenuIcon, SearchIcon } from "lucide-react"
import { toast } from "sonner"

import { saveMySidebar, saveMyTheme } from "@/app/(app)/profile/actions"
import { LeadDrawer } from "@/components/leads/lead-drawer"
import { InitialsAvatar } from "@/components/patterns/initials-avatar"
import { THEME_STORAGE_KEY } from "@/components/theme/constants"
import { useTheme, type Theme } from "@/components/theme/theme-provider"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { ZoomPhoneProvider } from "@/components/zoom/zoom-phone"
import { allowed, ROLE_LABEL } from "@/lib/roles"
import { cn } from "@/lib/utils"
import { AccountMenuItems } from "./account-menu"
import { Logo } from "./logo"
import { SidebarContent } from "./sidebar"
import { ThemeMenuItems, ThemeToggle } from "./theme-toggle"
import { UserProvider, useUser, type ShellUser } from "./user-context"

// Icons in the top bar's text colour, with a translucent hover in the same colour.
const barButton =
  "text-topbar-foreground hover:bg-topbar-foreground/15 hover:text-topbar-foreground focus-visible:ring-topbar-foreground/60 focus-visible:ring-offset-topbar"

type AppShellProps = { user: ShellUser; callsDue?: number; children: React.ReactNode }

// The theme is saved per user, so it follows them to other browsers.
const saveTheme = (theme: Theme) =>
  void saveMyTheme(theme).then((res) => {
    if (!res.ok) toast.error("Couldn't save your theme", { description: res.error })
  })

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

export function AppShell({ user, callsDue, children }: AppShellProps) {
  const [mobileOpen, setMobileOpen] = React.useState(false)
  // Desktop rail, saved per user (DESIGN.md §2).
  const [collapsed, setCollapsed] = React.useState(user.sidebarCollapsed)
  const contentRef = React.useRef<HTMLDivElement>(null)
  const contentLeft = React.useRef<number | null>(null)
  const swipe = React.useRef<{ x: number; y: number } | null>(null)
  const [searchOpen, setSearchOpen] = React.useState(false)
  const pathname = usePathname()
  const { setTheme } = useTheme()

  // Apply the theme saved on the profile when this browser has a different one.
  React.useEffect(() => {
    if ((window.localStorage.getItem(THEME_STORAGE_KEY) ?? "system") !== user.theme) setTheme(user.theme)
  }, [user.theme, setTheme])

  // Close the drawer after navigation.
  const [lastPath, setLastPath] = React.useState(pathname)
  if (lastPath !== pathname) {
    setLastPath(pathname)
    setMobileOpen(false)
  }

  // "/" opens lead search, like most web apps.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (e.key !== "/" || e.metaKey || e.ctrlKey || target.closest("input, textarea, select, [contenteditable=true]")) return
      e.preventDefault()
      setSearchOpen(true)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  // People who make calls get the docked Zoom phone on every page.
  const hasPhone = allowed(user.role, "logCalls")
  const Phone = hasPhone ? ZoomPhoneProvider : React.Fragment

  const toggleCollapsed = () => {
    contentLeft.current = contentRef.current?.getBoundingClientRect().left ?? null
    const next = !collapsed
    setCollapsed(next)
    void saveMySidebar(next).then((res) => {
      if (!res.ok) toast.error("Couldn't save the sidebar setting", { description: res.error })
    })
  }

  // The page moves over with the sidebar edge: it jumps to its new place, then slides there
  // from the old one (FLIP), so only transform animates.
  React.useLayoutEffect(() => {
    const el = contentRef.current
    const from = contentLeft.current
    contentLeft.current = null
    if (!el || from === null || reducedMotion()) return
    const dx = from - el.getBoundingClientRect().left
    if (!dx) return
    el.style.transition = "none"
    el.style.translate = `${dx}px 0`
    void el.offsetWidth
    el.style.transition = "translate 350ms var(--ease-bounce)"
    el.style.translate = "0 0"
    const done = () => {
      el.style.transition = ""
      el.style.translate = ""
    }
    el.addEventListener("transitionend", done, { once: true })
    return () => el.removeEventListener("transitionend", done)
  }, [collapsed])

  // Phones: a swipe to the left closes the drawer.
  const onTouchStart = (e: React.TouchEvent) => (swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = swipe.current
    swipe.current = null
    if (!start) return
    const dx = e.changedTouches[0].clientX - start.x
    const dy = e.changedTouches[0].clientY - start.y
    if (dx < -60 && Math.abs(dx) > Math.abs(dy)) setMobileOpen(false)
  }

  return (
    <UserProvider user={user}>
      <Phone>
        <div className="min-h-dvh">
          <header className="fixed inset-x-0 top-0 z-40 flex h-topbar items-center border-b bg-topbar px-2 text-topbar-foreground sm:px-4 lg:px-0">
            <div className="hidden h-full w-sidebar shrink-0 items-center px-6 lg:flex">
              <Logo href="/" />
            </div>
            <div className="flex flex-1 items-center gap-1 lg:px-4">
              <Button
                variant="ghost"
                size="icon-lg"
                className={cn(barButton, "lg:hidden")}
                onClick={() => setMobileOpen(true)}
                aria-label="Open menu"
              >
                <MenuIcon className="size-5" strokeWidth={1.5} />
              </Button>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-lg"
                    className={cn(barButton, "hidden lg:inline-flex")}
                    onClick={toggleCollapsed}
                    aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                    aria-expanded={!collapsed}
                    aria-controls="app-sidebar"
                    data-testid="sidebar-toggle"
                  >
                    <MenuIcon className="size-5" strokeWidth={1.5} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{collapsed ? "Expand sidebar" : "Collapse sidebar"}</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-lg"
                    className={cn(barButton, "hidden sm:inline-flex")}
                    aria-label="Search leads"
                    onClick={() => setSearchOpen(true)}
                  >
                    <SearchIcon className="size-5" strokeWidth={1.5} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  Search leads <kbd className="ml-1 rounded-sm bg-topbar-foreground/15 px-1">/</kbd>
                </TooltipContent>
              </Tooltip>

              <div className="flex flex-1 justify-center lg:hidden">
                <Logo href="/" className="text-base" />
              </div>
              <div className="hidden flex-1 lg:block" />

              {/* sm and up: icons in the bar */}
              <div className="hidden items-center gap-2 sm:flex">
                <ThemeToggle size="icon-lg" className={barButton} onThemeChange={saveTheme} />
                <ProfileMenu />
              </div>
              {/* Phones: everything in one overflow menu (DESIGN.md §15) */}
              <MobileOverflow onSearch={() => setSearchOpen(true)} />
            </div>
          </header>

          {/* Collapsing slides the aside behind its own clip (globals.css .side-shell); it reaches
              32px past the screen edge so the bounce never shows a gap. overflow: clip, not hidden,
              so focusing a clipped link can't scroll the rail sideways. */}
          <aside
            id="app-sidebar"
            data-collapsed={collapsed}
            className="side-shell fixed top-topbar bottom-0 -left-8 z-30 hidden w-[calc(var(--spacing-sidebar)+--spacing(8))] overflow-clip bg-sidebar pl-8 shadow-sidebar lg:block"
          >
            <div className="side-track h-full">
              <SidebarContent callsDue={callsDue} collapsed={collapsed} />
            </div>
          </aside>

          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetContent side="left" showCloseButton={false} className="lg:hidden" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
              <SheetTitle className="sr-only">Menu</SheetTitle>
              <SheetDescription className="sr-only">Main navigation</SheetDescription>
              <div className="flex h-topbar shrink-0 items-center px-6 text-primary-fg">
                <Logo href="/" />
              </div>
              <div className="min-h-0 flex-1">
                <SidebarContent callsDue={callsDue} onNavigate={() => setMobileOpen(false)} stagger />
              </div>
            </SheetContent>
          </Sheet>

          <main className={cn("pt-topbar", collapsed ? "lg:pl-rail" : "lg:pl-sidebar")}>
            {/* Room at the bottom so the docked phone never covers the last row. */}
            <div ref={contentRef} className={cn("mx-auto w-full max-w-content px-4 py-5 sm:px-6 sm:py-6", hasPhone && "pb-20 sm:pb-20")}>
              {children}
            </div>
          </main>

          <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
          <React.Suspense>
            <LeadDrawer />
          </React.Suspense>
        </div>
      </Phone>
    </UserProvider>
  )
}

// Name and role are always visible in the top bar (user requirement); the menu holds the account actions.
function ProfileMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className={cn(barButton, "h-11 gap-2.5 rounded-pill px-1.5 md:pr-4")} aria-label="Account">
          <ProfileChip />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <AccountMenuItems />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function ProfileChip() {
  const user = useUser()
  return (
    <>
      <InitialsAvatar name={user.name} src={user.avatarUrl} size="sm" className="ring-2 ring-topbar-foreground/70" />
      <span className="hidden max-w-44 text-left leading-tight md:block" data-testid="topbar-user">
        <span className="block truncate text-sm font-medium">{user.name}</span>
        <span className="block truncate text-2xs font-normal text-topbar-foreground/80">{ROLE_LABEL[user.role]}</span>
      </span>
    </>
  )
}

function MobileOverflow({ onSearch }: { onSearch: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-lg" className={cn(barButton, "sm:hidden")} aria-label="More">
          <EllipsisVerticalIcon className="size-5" strokeWidth={1.5} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <AccountMenuItems />
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onSearch}>
          <SearchIcon /> Search leads
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <ThemeMenuItems onThemeChange={saveTheme} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function SearchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter()
  const [q, setQ] = React.useState("")

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const query = q.trim()
    onOpenChange(false)
    setQ("")
    router.push(query ? `/leads?q=${encodeURIComponent(query)}` : "/leads")
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Search leads</DialogTitle>
          <DialogDescription>Name, phone number, email or university.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="px-5 pb-5 sm:px-6 sm:pb-6">
          <InputGroup>
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              autoFocus
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="e.g. Ananya, 617 555 0101, ananya@…"
              aria-label="Search leads"
            />
          </InputGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}
