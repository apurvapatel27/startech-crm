"use client"

import * as React from "react"

export type PhoneStatus = "off" | "loading" | "ready" | "connected" | "in_call" | "no_response" | "failed" | "signed_out"

export type ZoomPhone = {
  call: (leadId: string) => Promise<void>
  status: PhoneStatus
  busy: boolean
}

export const ZoomPhoneContext = React.createContext<ZoomPhone | null>(null)

/** The docked phone, or null for roles that don't make calls. */
export const useZoomPhone = () => React.useContext(ZoomPhoneContext)

/** Tells open lead views that calls changed (the drawer loads its data in the browser). */
export const announceCallsChanged = (leadId: string) => window.dispatchEvent(new CustomEvent("crm:calls-changed", { detail: { leadId } }))
