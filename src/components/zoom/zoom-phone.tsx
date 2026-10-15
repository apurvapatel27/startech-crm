"use client"

import * as React from "react"
import { ChevronDownIcon, InfoIcon, Loader2Icon, PhoneIcon, XIcon } from "lucide-react"
import { toast } from "sonner"

import { LogCallDialog } from "@/components/leads/log-call-dialog"
import { Button } from "@/components/ui/button"
import { prepareZoomCall, recordZoomCall, saveZoomRecording, type DialTarget } from "@/app/(app)/leads/zoom-actions"
import { formatDuration } from "@/lib/format"
import { cn } from "@/lib/utils"
import { lastDigits as digits, parseZoomDuration, ZOOM_EMBED_URL, ZOOM_ORIGIN } from "@/lib/zoom/embed"
import { announceCallsChanged, ZoomPhoneContext, type PhoneStatus, type ZoomPhone } from "./context"

// Zoom Phone Smart Embed, docked bottom-right on every page for people who make calls.
// Zoom's docs: the Zoom desktop app must be installed, signed in and running; the embed is a
// remote control for it. The CRM asks the server before each dial (DNC and the lead's 8 am to
// 9 pm), sends zp-make-call with the E.164 number, saves the call when Zoom says it ended and
// opens the outcome picker. Recording links are saved when Zoom sends them.
// Zoom sends no event for signing in or out, and a signed-out embed drops zp-make-call without
// a word. So the first call event Zoom sends marks this browser as signed in; until then, a call
// Zoom never answers means "sign in to Zoom" rather than "Zoom isn't running".

const STARTED_KEY = "crm.zoomPhone.started"
const BANNER_KEY = "crm.zoomPhone.bannerDismissed"
const SIGNED_IN_KEY = "crm.zoomPhone.signedIn"
/** How long to wait for Zoom to report the call before saying it didn't respond. */
const NO_RESPONSE_MS = 20_000
const CALLER_ID = process.env.NEXT_PUBLIC_ZOOM_CALLER_ID || undefined

const STATUS: Record<PhoneStatus, { label: string; dot: string }> = {
  off: { label: "Phone off", dot: "bg-stone-line" },
  loading: { label: "Starting Zoom…", dot: "bg-warning animate-pulse" },
  ready: { label: "Zoom phone loaded", dot: "bg-info" },
  connected: { label: "Zoom connected", dot: "bg-success" },
  in_call: { label: "On a call", dot: "bg-success animate-pulse" },
  no_response: { label: "Zoom isn't responding", dot: "bg-destructive" },
  signed_out: { label: "Not signed in to Zoom", dot: "bg-warning" },
}

type Active = {
  target: DialTarget
  requestedAt: number
  startedAt: string
  callId?: string
  connectedAt?: number
  done?: boolean
}
type Pending = {
  lead: DialTarget["lead"]
  callId: string
  durationSec: number | null
}
type ZoomEvent = { id?: string; type?: string; data?: Record<string, unknown> }

const str = (v: unknown) => (typeof v === "string" && v ? v : undefined)

const readFlag = (key: string) => {
  try {
    return window.localStorage.getItem(key) === "1"
  } catch {
    return false
  }
}
const setFlag = (key: string) => {
  try {
    window.localStorage.setItem(key, "1")
  } catch {}
}
const noSubscribe = () => () => {}

export function ZoomPhoneProvider({ children }: { children: React.ReactNode }) {
  const frame = React.useRef<HTMLIFrameElement>(null)
  // Smart Embed doesn't run in mobile browsers, so phones and tablets dial with the device.
  const touch = React.useSyncExternalStore(
    noSubscribe,
    () => window.matchMedia("(pointer: coarse) and (hover: none)").matches,
    () => false,
  )
  // Someone who used the phone before gets it started on every page load.
  const usedBefore = React.useSyncExternalStore(
    noSubscribe,
    () => readFlag(STARTED_KEY),
    () => false,
  )
  const [startedNow, setStartedNow] = React.useState(false)
  /** Bumped to reload the embed, e.g. after signing in to Zoom in another tab. */
  const [frameKey, setFrameKey] = React.useState(0)
  const mounted = !touch && (usedBefore || startedNow)
  const [open, setOpen] = React.useState(false)
  const [phase, setStatus] = React.useState<PhoneStatus>("off")
  const status: PhoneStatus = mounted && phase === "off" ? "loading" : phase
  const [banner, setBanner] = React.useState(false)
  const [pending, setPending] = React.useState<Pending | null>(null)
  const [busy, setBusy] = React.useState(false)
  const active = React.useRef<Active | null>(null)
  const ready = React.useRef(false)
  const armed = React.useRef(false)
  const waiters = React.useRef<(() => void)[]>([])
  const seen = React.useRef(new Set<string>())
  const verified = React.useRef(false)
  /** Zoom call ID → lead, for recordings that arrive after the call ended. */
  const leadOf = React.useRef(new Map<string, string>())
  const noResponse = React.useRef<number | undefined>(undefined)

  const start = () => {
    setFlag(STARTED_KEY)
    if (!readFlag(BANNER_KEY)) setBanner(true)
    setStartedNow(true)
  }

  const signIn = () => {
    start()
    setOpen(true)
    if (!mounted) return
    ready.current = false
    armed.current = false
    setStatus("signed_out")
    setFrameKey((k) => k + 1)
  }

  const post = (message: unknown) => frame.current?.contentWindow?.postMessage(message, ZOOM_ORIGIN)

  const markReady = React.useCallback(() => {
    if (ready.current) return
    ready.current = true
    post({
      type: "zp-init-config",
      data: {
        enableSavingLog: false,
        enableAutoLog: false,
        disableInactiveTabCallEvent: true,
      },
    })
    // Zoom's advice: give the embed a moment after zp-init-config before dialing.
    window.setTimeout(() => {
      armed.current = true
      setStatus((s) => (s === "off" ? (verified.current ? "connected" : "ready") : s))
      waiters.current.splice(0).forEach((resolve) => resolve())
    }, 1000)
  }, [])

  const whenReady = () =>
    new Promise<boolean>((resolve) => {
      if (armed.current) return resolve(true)
      const timer = window.setTimeout(() => resolve(false), 20_000)
      waiters.current.push(() => {
        window.clearTimeout(timer)
        resolve(true)
      })
    })

  const finish = React.useCallback(async (call: Active, zoomCallId: string | undefined, durationSec: number | null) => {
    if (call.done) return
    call.done = true
    window.clearTimeout(noResponse.current)
    active.current = null
    setBusy(false)
    setStatus("connected")
    if (zoomCallId) leadOf.current.set(zoomCallId, call.target.lead.id)
    const res = await recordZoomCall({
      leadId: call.target.lead.id,
      zoomCallId: zoomCallId ?? `crm-${crypto.randomUUID()}`,
      startedAt: call.startedAt,
      durationSec,
      direction: "outbound",
    })
    announceCallsChanged(call.target.lead.id)
    if (!res.ok) return void toast.error(`Couldn't save the call with ${call.target.lead.full_name}`, { description: res.error })
    if (res.data.needsOutcome) {
      setOpen(false)
      setPending({
        lead: call.target.lead,
        callId: res.data.callId,
        durationSec,
      })
    }
  }, [])

  React.useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== ZOOM_ORIGIN || (frame.current && e.source !== frame.current.contentWindow)) return
      const msg = (e.data ?? {}) as ZoomEvent
      if (msg.type === "onZoomPhoneIframeApiReady") return markReady()
      if (typeof msg.type !== "string" || !msg.type.startsWith("zp-")) return
      if (msg.id) {
        if (seen.current.has(msg.id)) return
        seen.current.add(msg.id)
      }
      markReady()
      const data = msg.data ?? {}
      const callId = str(data.callId)
      const call = active.current
      const callee = (data.callee ?? {}) as Record<string, unknown>
      const sameCall =
        !!call && ((callId && call.callId === callId) || digits(callee.phoneNumber ?? callee.number) === digits(call.target.number))

      const signedIn = () => {
        verified.current = true
        setFlag(SIGNED_IN_KEY)
        setStatus((s) => (s === "signed_out" || s === "no_response" ? "connected" : s))
      }

      switch (msg.type) {
        case "zp-call-ringing-event":
        case "zp-call-connected-event":
          signedIn()
          if (call && sameCall && data.direction !== "inbound") {
            window.clearTimeout(noResponse.current)
            call.callId ??= callId
            if (msg.type === "zp-call-connected-event") call.connectedAt ??= Date.now()
            setStatus("in_call")
          }
          break
        case "zp-call-ended-event":
          if (call && sameCall)
            void finish(call, callId ?? call.callId, call.connectedAt ? Math.round((Date.now() - call.connectedAt) / 1000) : 0)
          break
        case "zp-call-log-completed-event":
          // With Zoom's auto dialer this can be the only event for a call.
          signedIn()
          if (call && sameCall) void finish(call, callId ?? call.callId, parseZoomDuration(data.duration))
          break
        case "zp-call-recording-completed-event": {
          const url = str(data.recordingUrl)
          if (!callId || !url) break
          void saveZoomRecording({ zoomCallId: callId, url }).then(async (res) => {
            // The ended event may still be saving the call; try once more.
            if (res.ok && !res.data) {
              await new Promise((r) => window.setTimeout(r, 4000))
              res = await saveZoomRecording({ zoomCallId: callId, url })
            }
            const leadId = leadOf.current.get(callId)
            if (res.ok && res.data && leadId) announceCallsChanged(leadId)
          })
          break
        }
      }
    }
    window.addEventListener("message", onMessage)
    return () => window.removeEventListener("message", onMessage)
  }, [finish, markReady])

  const call = async (leadId: string) => {
    if (active.current) return void toast.info("Finish the current call first.")
    setBusy(true)
    const res = await prepareZoomCall({ leadId })
    if (!res.ok) {
      setBusy(false)
      return void toast.error("Can't call this lead", {
        description: res.error,
      })
    }
    if (touch) {
      setBusy(false)
      window.location.href = `tel:${res.data.number}`
      return
    }
    start()
    setOpen(true)
    if (!(await whenReady())) {
      setBusy(false)
      setStatus("no_response")
      return void toast.error("Zoom Phone didn't load", {
        description: "Check your connection, then open the phone and sign in to Zoom.",
      })
    }
    const target = res.data
    const now = Date.now()
    active.current = {
      target,
      requestedAt: now,
      startedAt: new Date(now).toISOString(),
    }
    post({
      type: "zp-make-call",
      data: {
        number: target.number,
        autoDial: true,
        ...(CALLER_ID ? { callerId: CALLER_ID } : {}),
      },
    })
    window.clearTimeout(noResponse.current)
    noResponse.current = window.setTimeout(() => {
      if (active.current?.target !== target || active.current.callId) return
      active.current = null
      setBusy(false)
      if (!readFlag(SIGNED_IN_KEY)) {
        // Never signed in on this browser: Zoom's sign-in is most likely what's showing.
        setStatus("signed_out")
        setOpen(true)
        return void toast.error("Sign in to Zoom to call", {
          description: "Sign in with your Zoom Phone account in the phone panel, then press Call again.",
          duration: 10_000,
        })
      }
      setStatus("no_response")
      toast.error("Zoom didn't start the call", {
        description: "Make sure the Zoom app is open and signed in, then try again.",
        duration: 10_000,
      })
    }, NO_RESPONSE_MS)
  }

  const value: ZoomPhone = { call, status, busy }

  return (
    <ZoomPhoneContext.Provider value={value}>
      {children}
      <div
        hidden={touch}
        data-zoom-phone
        data-testid="zoom-phone"
        data-status={status}
        className="pointer-events-auto fixed right-2 bottom-2 z-60 flex max-w-[calc(100vw-1rem)] flex-col items-end gap-2 sm:right-4 sm:bottom-4"
      >
        {banner && (
          <div
            role="status"
            className="flex w-80 max-w-full items-start gap-3 rounded-lg border bg-popover p-3 text-sm text-popover-foreground shadow-popover"
            data-testid="zoom-banner"
          >
            <InfoIcon className="mt-0.5 size-4 shrink-0 text-info-fg" />
            <p className="flex-1">Keep Zoom running in the background to make calls.</p>
            <Button
              variant="ghost"
              tone="neutral"
              size="icon-sm"
              aria-label="Dismiss"
              onClick={() => {
                setFlag(BANNER_KEY)
                setBanner(false)
              }}
            >
              <XIcon />
            </Button>
          </div>
        )}
        <section
          aria-label="Zoom Phone"
          aria-hidden={!open}
          inert={!open}
          className={cn(
            "flex w-[360px] max-w-full flex-col overflow-hidden rounded-lg border bg-popover shadow-dialog",
            !open && "pointer-events-none invisible absolute right-0 bottom-0 opacity-0",
          )}
        >
          <header className="flex items-center gap-2 border-b px-3 py-2">
            <StatusDot status={status} />
            <span className="flex-1 truncate text-sm font-medium text-foreground">{STATUS[status].label}</span>
            <Button variant="ghost" tone="neutral" size="icon-sm" aria-label="Minimize phone" onClick={() => setOpen(false)}>
              <ChevronDownIcon />
            </Button>
          </header>
          {status === "signed_out" && (
            <div role="alert" className="flex items-start gap-3 border-b bg-warning-soft px-3 py-2.5 text-sm" data-testid="zoom-sign-in">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-foreground">Sign in to Zoom to call</p>
                <p className="text-xs text-muted-foreground">Sign in with your Zoom Phone account below, then press Call again.</p>
              </div>
              <Button size="sm" onClick={signIn}>
                Sign in to Zoom
              </Button>
            </div>
          )}
          {mounted ? (
            <iframe
              key={frameKey}
              ref={frame}
              src={ZOOM_EMBED_URL}
              id="zoom-embeddable-phone-iframe"
              title="Zoom Phone"
              allow={`clipboard-read; clipboard-write ${ZOOM_ORIGIN}`}
              className="h-[min(580px,calc(100dvh-8rem))] w-full bg-card"
              onLoad={() => window.setTimeout(markReady, 1500)}
            />
          ) : (
            <div className="flex flex-col items-start gap-3 p-4 text-sm">
              <p className="text-foreground">Calls go through your Zoom Phone line. Start the phone and sign in to Zoom once.</p>
              <p className="text-muted-foreground">Keep the Zoom app open and signed in while you call.</p>
              <Button onClick={start}>
                <PhoneIcon /> Start Zoom Phone
              </Button>
            </div>
          )}
        </section>
        {!open && (
          <Button
            variant="soft"
            tone="neutral"
            className="rounded-pill bg-popover shadow-popover"
            onClick={() => setOpen(true)}
            data-testid="zoom-phone-toggle"
          >
            {busy ? <Loader2Icon className="animate-spin" /> : <StatusDot status={status} />}
            <span>{status === "signed_out" ? "Sign in to Zoom" : "Phone"}</span>
            <span className="sr-only">: {STATUS[status].label}</span>
          </Button>
        )}
      </div>
      <LogCallDialog
        lead={pending?.lead ?? null}
        callId={pending?.callId}
        callSummary={pending ? `${pending.durationSec ? formatDuration(pending.durationSec) : "The"} call is saved from Zoom.` : undefined}
        onOpenChange={(o) => !o && setPending(null)}
        onDone={() => pending && announceCallsChanged(pending.lead.id)}
      />
    </ZoomPhoneContext.Provider>
  )
}

function StatusDot({ status }: { status: PhoneStatus }) {
  return (
    <span aria-hidden className={cn("inline-block size-2.5 shrink-0 rounded-full", STATUS[status].dot)} data-testid="zoom-status-dot" />
  )
}
