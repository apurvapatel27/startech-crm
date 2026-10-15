"use client"

import * as React from "react"
import { Loader2Icon, PhoneIcon, PhoneOffIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { dialCheck, type DialLead } from "@/lib/dialing"
import { formatPhone } from "@/lib/phone"
import type { Tone } from "@/lib/tones"
import { cn } from "@/lib/utils"
import { useZoomPhone } from "./context"

type CallButtonProps = {
  lead: DialLead & { id: string; full_name: string }
  /** "icon" for list rows, "full" for the lead drawer. */
  size?: "icon" | "full"
  tone?: Tone
  className?: string
}

// Dials the lead through Zoom Phone. Hidden for roles that don't make calls; greyed out with the
// reason for leads without a number, Do Not Call leads and outside 8 am to 9 pm their time (the
// server checks again). Clicking a greyed-out button shows the reason, also on touch screens.
export function CallButton({ lead, size = "icon", tone = "primary", className }: CallButtonProps) {
  const phone = useZoomPhone()
  const [tip, setTip] = React.useState(false)
  if (!phone) return null
  const check = dialCheck(lead, new Date())
  const blocked = !check.ok || phone.busy
  const label = size === "full" ? (lead.phone_e164 ? `Call ${formatPhone(lead.phone_e164)}` : "Call") : undefined
  const icon = phone.busy ? <Loader2Icon className="animate-spin" /> : check.ok ? <PhoneIcon /> : <PhoneOffIcon />
  const reason = !check.ok
    ? check.reason
    : phone.busy
      ? "Starting the call…"
      : phone.status === "signed_out"
        ? "Sign in to Zoom to call"
        : "Call with Zoom Phone"

  return (
    <Tooltip open={tip} onOpenChange={setTip}>
      <TooltipTrigger asChild>
        <Button
          variant="soft"
          tone={check.ok ? tone : "neutral"}
          size={size === "icon" ? "icon" : "default"}
          className={cn(!check.ok && "opacity-60", className)}
          aria-label={size === "icon" ? `Call ${lead.full_name}` : undefined}
          aria-disabled={blocked || undefined}
          data-testid="call-button"
          data-blocked={check.ok ? undefined : check.code}
          onClick={() => (blocked ? setTip(true) : void phone.call(lead.id))}
        >
          {icon}
          {label}
        </Button>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">{reason}</TooltipContent>
    </Tooltip>
  )
}
