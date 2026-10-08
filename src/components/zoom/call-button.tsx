"use client"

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
// reason for Do Not Call leads and outside 8 am to 9 pm their time (the server checks again).
export function CallButton({ lead, size = "icon", tone = "primary", className }: CallButtonProps) {
  const phone = useZoomPhone()
  if (!phone || !lead.phone_e164) return null
  const check = dialCheck(lead, new Date())
  const label = size === "full" ? `Call ${formatPhone(lead.phone_e164)}` : undefined
  const icon = phone.busy ? <Loader2Icon className="animate-spin" /> : check.ok ? <PhoneIcon /> : <PhoneOffIcon />

  const button = (
    <Button
      variant="soft"
      tone={check.ok ? tone : "neutral"}
      size={size === "icon" ? "icon" : "default"}
      className={cn(!check.ok && "opacity-60", className)}
      aria-label={size === "icon" ? `Call ${lead.full_name}` : undefined}
      aria-disabled={!check.ok || phone.busy || undefined}
      data-testid="call-button"
      data-blocked={check.ok ? undefined : check.code}
      onClick={() => check.ok && !phone.busy && void phone.call(lead.id)}
    >
      {icon}
      {label}
    </Button>
  )

  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent className="max-w-64">{check.ok ? `Call with Zoom Phone` : check.reason}</TooltipContent>
    </Tooltip>
  )
}
