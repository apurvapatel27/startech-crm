"use client"

import * as React from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { formatClock, formatDay, zoneLabel } from "@/lib/format"

/** "2026-10-07T19:30" in the browser's time zone, for datetime-local inputs. */
export function toLocalInput(date: Date | string | null | undefined) {
  if (!date) return ""
  const d = new Date(date)
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** ISO timestamp from a datetime-local value (browser time zone), or null. */
export const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : null)

/** A Date at hh:mm in the lead's time zone, `days` days from today there. */
function atLeadTime(timeZone: string, days: number, hour: number, minute = 0) {
  const now = new Date()
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now)
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value)
  // Offset between the lead's wall clock and UTC right now.
  const wallAsUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"))
  const offset = wallAsUtc - Math.floor(now.getTime() / 60_000) * 60_000
  return new Date(Date.UTC(get("year"), get("month") - 1, get("day") + days, hour, minute) - offset)
}

type FollowUpPickerProps = {
  id: string
  value: string
  onChange: (value: string) => void
  /** Lead's time zone: quick picks use it and the hint shows the lead's local time. */
  timeZone?: string | null
  required?: boolean
}

export function FollowUpPicker({ id, value, onChange, timeZone, required }: FollowUpPickerProps) {
  const tz = timeZone ?? "America/New_York"
  // Fixed when the picker opens, so quick picks don't shift while it's on screen.
  const [openedAt] = React.useState(() => Date.now())
  const picks = [
    { label: "In 1 hour", at: () => new Date(openedAt + 3600_000) },
    { label: "Tonight 7 pm", at: () => atLeadTime(tz, 0, 19) },
    { label: "Tomorrow 10 am", at: () => atLeadTime(tz, 1, 10) },
    { label: "Tomorrow 6 pm", at: () => atLeadTime(tz, 1, 18) },
    { label: "In 3 days", at: () => atLeadTime(tz, 3, 11) },
  ].filter((p) => p.at().getTime() > openedAt)
  const chosen = value ? new Date(value) : null

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1.5">
        {picks.map((p) => (
          <Button key={p.label} type="button" size="xs" variant="soft" tone="neutral" onClick={() => onChange(toLocalInput(p.at()))}>
            {p.label}
          </Button>
        ))}
      </div>
      <Input
        id={id}
        type="datetime-local"
        value={value}
        min={toLocalInput(new Date(openedAt))}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        aria-describedby={`${id}-message`}
      />
      {chosen && !Number.isNaN(chosen.getTime()) && (
        <p id={`${id}-message`} className="text-xs text-muted-foreground">
          {formatDay(chosen, new Date(), tz)}, {formatClock(chosen, tz)} {zoneLabel(tz)} for the lead. Quick picks use the lead&apos;s time.
        </p>
      )}
    </div>
  )
}
