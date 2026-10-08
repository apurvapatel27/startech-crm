"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { ExternalLinkIcon, SearchXIcon, TriangleAlertIcon } from "lucide-react"

import { EmptyState } from "@/components/patterns/empty-state"
import { useUser } from "@/components/shell/user-context"
import { Button } from "@/components/ui/button"
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { allowed } from "@/lib/roles"
import { loadCallers, loadLead, type Caller, type LeadBundle } from "@/lib/lead-detail"
import { createClient } from "@/lib/supabase/client"
import { LeadPanel } from "./lead-panel"

/** Opens the lead drawer on the current page by setting ?lead=<id>. */
export function useOpenLead() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  return React.useCallback(
    (id: string | null) => {
      const params = new URLSearchParams(searchParams.toString())
      if (id) params.set("lead", id)
      else params.delete("lead")
      const qs = params.toString()
      router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    },
    [router, pathname, searchParams],
  )
}

type State = { status: "loading" } | { status: "missing" } | { status: "error" } | { status: "ready"; bundle: LeadBundle }

/** Loads a lead (and refreshes it after changes). RLS decides what the user may see. */
export function useLeadBundle(id: string | null) {
  const user = useUser()
  const [state, setState] = React.useState<State>({ status: "loading" })
  const [callers, setCallers] = React.useState<Caller[]>([])
  const [version, setVersion] = React.useState(0)
  const [lastId, setLastId] = React.useState(id)
  if (lastId !== id) {
    setLastId(id)
    setState({ status: "loading" })
  }

  React.useEffect(() => {
    if (!id) return
    let cancelled = false
    const supabase = createClient()
    loadLead(supabase, id, { withHistory: allowed(user.role, "seeCallHistory") })
      .then((bundle) => !cancelled && setState(bundle ? { status: "ready", bundle } : { status: "missing" }))
      .catch(() => !cancelled && setState({ status: "error" }))
    return () => {
      cancelled = true
    }
  }, [id, version, user.role])

  React.useEffect(() => {
    if (!id || !allowed(user.role, "assign") || callers.length) return
    loadCallers(createClient())
      .then(setCallers)
      .catch(() => {})
  }, [id, user.role, callers.length])

  // A Zoom call saved, logged or given a recording elsewhere on the page.
  React.useEffect(() => {
    if (!id) return
    const onChange = (e: Event) => (e as CustomEvent<{ leadId: string }>).detail?.leadId === id && setVersion((v) => v + 1)
    window.addEventListener("crm:calls-changed", onChange)
    return () => window.removeEventListener("crm:calls-changed", onChange)
  }, [id])

  return { state, callers, reload: () => setVersion((v) => v + 1) }
}

export function LeadDrawer() {
  const searchParams = useSearchParams()
  const id = searchParams.get("lead")
  const open = useOpenLead()
  const user = useUser()
  const { state, callers, reload } = useLeadBundle(id)

  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && open(null)}>
      <SheetContent aria-describedby={undefined} data-testid="lead-drawer">
        <SheetHeader className="flex-row items-center gap-2 pr-14">
          <SheetTitle className="flex-1 text-base">Lead</SheetTitle>
          {id && state.status === "ready" && (
            <Button asChild variant="ghost" size="sm">
              <Link href={`/leads/${id}`}>
                <ExternalLinkIcon /> Full page
              </Link>
            </Button>
          )}
          <SheetDescription className="sr-only">Lead details, call logging and history</SheetDescription>
        </SheetHeader>
        <SheetBody className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-20 sm:pb-20">
          {state.status === "loading" && <LeadSkeleton />}
          {state.status === "missing" && <LeadMissing />}
          {state.status === "error" && <LeadError onRetry={reload} />}
          {state.status === "ready" && (
            <LeadPanel
              bundle={state.bundle}
              role={user.role}
              userId={user.id}
              callers={callers}
              onChanged={reload}
              onDeleted={() => open(null)}
            />
          )}
        </SheetBody>
      </SheetContent>
    </Sheet>
  )
}

export function LeadSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-label="Loading lead" role="status">
      <div className="flex items-center gap-3">
        <Skeleton className="size-12 rounded-full" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-4 w-32" />
        </div>
      </div>
      <Skeleton className="h-10 w-full" />
      <div className="grid grid-cols-2 gap-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-5 w-32" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function LeadMissing() {
  return (
    <EmptyState
      tone="neutral"
      icon={<SearchXIcon />}
      title="Lead not found"
      description="It may have been deleted, or it isn't one of the leads you can see."
    />
  )
}

function LeadError({ onRetry }: { onRetry: () => void }) {
  return (
    <EmptyState
      tone="destructive"
      icon={<TriangleAlertIcon />}
      title="Couldn't load this lead"
      description="Check your connection and try again."
      action={
        <Button variant="soft" onClick={onRetry}>
          Try again
        </Button>
      }
    />
  )
}
