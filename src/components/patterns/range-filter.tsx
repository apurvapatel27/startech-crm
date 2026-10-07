"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useTransition } from "react"

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

export const RANGES = [7, 14, 30, 90] as const

/** Date-range picker that writes ?days= and reloads the page data. */
export function RangeFilter({ value }: { value: number }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [pending, startTransition] = useTransition()

  const change = (v: string) => {
    const params = new URLSearchParams(searchParams.toString())
    if (v === "30") params.delete("days")
    else params.set("days", v)
    startTransition(() => router.push(`${pathname}${params.size ? `?${params}` : ""}`, { scroll: false }))
  }

  return (
    <Select value={String(value)} onValueChange={change}>
      <SelectTrigger size="sm" className="w-40" aria-label="Date range" aria-busy={pending || undefined}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {RANGES.map((d) => (
          <SelectItem key={d} value={String(d)}>
            Last {d} days
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
