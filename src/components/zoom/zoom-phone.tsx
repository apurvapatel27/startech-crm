"use client"

import * as React from "react"
import { ChevronDownIcon, CopyIcon, InfoIcon, Loader2Icon, PhoneIcon, XIcon } from "lucide-react"
import { toast } from "sonner"

import { LogCallDialog } from "@/components/leads/log-call-dialog"
import { useUser } from "@/components/shell/user-context"
import { Button } from "@/components/ui/button"
import { prepareZoomCall, recordZoomCall, saveZoomRecording, type DialTarget } from "@/app/(app)/leads/zoom-actions"
import { formatDuration } from "@/lib/format"
import { formatPhone } from "@/lib/phone"
import { cn } from "@/lib/utils"
import {
  DEVICE_OR_CALLER_ID,
  isZoomReady,
  lastDigits as digits,
  parseZoomDuration,
  redactZoomEvent,
  zoomErrorReason,
  ZOOM_EMBED_URL,
  ZOOM_ORIGIN,
} from "@/lib/zoom/embed"
import { announceCallsChanged, ZoomPhoneContext, type PhoneStatus, type ZoomPhone } from "./context"

// Zoom Phone Smart Embed, docked bottom-right on every page for people who make calls.
// Zoom's docs: the Zoom desktop app must be installed, signed in and running; the embed is a
// remote control for it. The CRM asks the server before each dial (DNC and the lead's 8 am to
// 9 pm), sends zp-make-call with the E.164 number, saves the call when Zoom says it ended and
// opens the outcome picker. Recording links are saved when Zoom sends them.
// Start-up: wait for Zoom's zp-ready, send zp-init-config, then wait 1.5 s before the first
// zp-make-call; a Call click before that waits its turn. The caller ID is the user's own (set on
// My profile); without one, Zoom uses the user's default number. A shared company caller ID made
// Zoom refuse calls ("No available device") from users who can't use that number.
// Zoom sends no event for signing in or out, and a signed-out embed drops zp-make-call without
// a word. So the first call event Zoom sends marks this browser as signed in; until then, a call
// Zoom never answers means "sign in to Zoom" rather than "Zoom isn't running".

const STARTED_KEY = "crm.zoomPhone.started"
const BANNER_KEY = "crm.zoomPhone.bannerDismissed"
const SIGNED_IN_KEY = "crm.zoomPhone.signedIn"
/** How long to wait for Zoom to report the call before saying it didn't respond. */
const NO_RESPONSE_MS = 20_000
/** How long to wait for Zoom's zp-ready. */
const READY_TIMEOUT_MS = 20_000
/** Zoom's advice: give the embed a moment after zp-init-config before dialing. */
const ARM_DELAY_MS = 1500

/** What the CRM says when Zoom refuses a call or never starts it. */
const COULDNT_PLACE = {
  title: "Zoom couldn't place this call.",
  detail: "Open the Zoom desktop app signed in as you, and check your caller ID in the phone panel.",
}

const STATUS: Record<PhoneStatus, { label: string; dot: string }> = {
  off: { label: "Phone off", dot: "bg-stone-line" },
  loading: { label: "Starting Zoom…", dot: "bg-warning animate-pulse" },
  ready: { label: "Zoom phone loaded", dot: "bg-info" },
  connected: { label: "Zoom connected", dot: "bg-success" },
  in_call: { label: "On a call", dot: "bg-success animate-pulse" },
  no_response: { label: "Zoom isn't responding", dot: "bg-destructive" },
  failed: { label: "Zoom couldn't place the call", dot: "bg-destructive" },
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
/** The last call Zoom didn't place, for the panel's message and Copy number. */
type Failed = { number: string; reason: string | null }

const KNOWN_EVENTS = new Set([
  "zp-call-ringing-event",
  "zp-call-connected-event",
  "zp-call-ended-event",
  "zp-call-log-completed-event",
  "zp-call-recording-completed-event",
])

const copyNumber = (number: string) =>
  navigator.clipboard.writeText(number).then(
    () => void toast.success("Number copied", { description: `${formatPhone(number)}. Paste it into Zoom's keypad to call.` }),
    () => void toast.error(`Couldn't copy. The number is ${formatPhone(number)}.`),
  )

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
  const { zoomCallerId } = useUser()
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
  const [failed, setFailed] = React.useState<Failed | null>(null)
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

  // Toasts move clear of the open panel (globals.css).
  React.useEffect(() => {
    const root = document.documentElement
    root.toggleAttribute("data-zoom-panel-open", open && !touch)
    return () => root.removeAttribute("data-zoom-panel-open")
  }, [open, touch])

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
    window.setTimeout(() => {
      armed.current = true
      setStatus((s) => (s === "off" ? (verified.current ? "connected" : "ready") : s))
      waiters.current.splice(0).forEach((resolve) => resolve())
    }, ARM_DELAY_MS)
  }, [])

  const whenReady = () =>
    new Promise<boolean>((resolve) => {
      if (armed.current) return resolve(true)
      const timer = window.setTimeout(() => resolve(false), READY_TIMEOUT_MS)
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

  /** Zoom refused the call, or never started it on a browser where it worked before. */
  const notPlaced = React.useCallback((number: string, reason: string | null) => {
    window.clearTimeout(noResponse.current)
    active.current = null
    setBusy(false)
    setStatus(reason ? "failed" : "no_response")
    setFailed({ number, reason })
    setOpen(true)
    const known = !reason || DEVICE_OR_CALLER_ID.test(reason)
    toast.error(COULDNT_PLACE.title, {
      description: known ? COULDNT_PLACE.detail : `Zoom says: ${reason}. ${COULDNT_PLACE.detail}`,
      duration: 15_000,
      action: { label: "Copy number", onClick: () => void copyNumber(number) },
    })
  }, [])

  React.useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== ZOOM_ORIGIN || (frame.current && e.source !== frame.current.contentWindow)) return
      const msg = (e.data ?? {}) as ZoomEvent
      if (isZoomReady(msg.type)) return markReady()
      if (typeof msg.type !== "string" || !msg.type.startsWith("zp-")) return
      if (msg.id) {
        if (seen.current.has(msg.id)) return
        seen.current.add(msg.id)
      }
      const data = msg.data ?? {}
      const callId = str(data.callId)
      const call = active.current

      // Zoom doesn't document its error events, so log them whole (without personal data), and
      // any event the CRM doesn't know, to see Zoom's exact reason next time.
      const reason = zoomErrorReason(msg)
      if (reason) {
        console.warn("[Zoom Phone] error event", redactZoomEvent(msg))
        // An error before Zoom names the call is about the one just requested.
        if (call && !call.callId && !call.done) return notPlaced(call.target.number, reason)
        return
      }
      if (!KNOWN_EVENTS.has(msg.type)) console.info("[Zoom Phone] event", redactZoomEvent(msg))
      const callee = (data.callee ?? {}) as Record<string, unknown>
      const sameCall =
        !!call && ((callId && call.callId === callId) || digits(callee.phoneNumber ?? callee.number) === digits(call.target.number))

      const signedIn = () => {
        verified.current = true
        setFlag(SIGNED_IN_KEY)
        setStatus((s) => (s === "signed_out" || s === "no_response" || s === "failed" ? "connected" : s))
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
  }, [finish, markReady, notPlaced])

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
    setFailed(null)
    // Clicked before Zoom is ready: this call waits until then (the button shows it's starting).
    if (!(await whenReady())) {
      setBusy(false)
      if (!readFlag(SIGNED_IN_KEY)) {
        setStatus("signed_out")
        return void toast.error("Sign in to Zoom to call", {
          description: "Sign in with your Zoom Phone account in the phone panel, then press Call again.",
          duration: 10_000,
        })
      }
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
        ...(zoomCallerId ? { callerId: zoomCallerId } : {}),
      },
    })
    window.clearTimeout(noResponse.current)
    noResponse.current = window.setTimeout(() => {
      if (active.current?.target !== target || active.current.callId) return
      if (!readFlag(SIGNED_IN_KEY)) {
        active.current = null
        setBusy(false)
        // Never signed in on this browser: Zoom's sign-in is most likely what's showing.
        setStatus("signed_out")
        setOpen(true)
        return void toast.error("Sign in to Zoom to call", {
          description: "Sign in with your Zoom Phone account in the phone panel, then press Call again.",
          duration: 10_000,
        })
      }
      // Zoom may only show its reason inside the panel, so say what usually fixes it.
      notPlaced(target.number, null)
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
          {failed && (status === "failed" || status === "no_response") && (
            <div role="alert" className="flex items-start gap-3 border-b bg-destructive-soft px-3 py-2.5 text-sm" data-testid="zoom-call-failed">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-foreground">{COULDNT_PLACE.title}</p>
                <p className="text-xs text-muted-foreground">{COULDNT_PLACE.detail}</p>
                {failed.reason && !DEVICE_OR_CALLER_ID.test(failed.reason) && (
                  <p className="mt-1 text-xs text-muted-foreground">Zoom says: {failed.reason}</p>
                )}
              </div>
              <Button size="sm" variant="soft" tone="neutral" onClick={() => void copyNumber(failed.number)}>
                <CopyIcon /> Copy number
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
