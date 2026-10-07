"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useTransition } from "react"

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { Caller } from "@/lib/lead-detail"
import { ROLE_LABEL } from "@/lib/roles"

type OwnerFilterProps = {
  callers: Caller[]
  value: string | null
  allLabel: string
  /** Search param to write (default "owner"). */
  param?: string
  /** Adds an "Unassigned" option (value "none"). */
  withUnassigned?: boolean
}

/** Advisor picker that writes ?owner= and reloads the page data. */
export function OwnerFilter({ callers, value, allLabel, param = "owner", withUnassigned }: OwnerFilterProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [pending, startTransition] = useTransition()

  const change = (v: string) => {
    const params = new URLSearchParams(searchParams.toString())
    if (v === "all") params.delete(param)
    else params.set(param, v)
    params.delete("page")
    startTransition(() => router.push(`${pathname}${params.size ? `?${params}` : ""}`, { scroll: false }))
  }

  return (
    <Select value={value ?? "all"} onValueChange={change}>
      <SelectTrigger size="sm" className="w-56" aria-label="Advisor" aria-busy={pending || undefined}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{allLabel}</SelectItem>
        {withUnassigned && <SelectItem value="none">Unassigned</SelectItem>}
        {callers.map((c) => (
          <SelectItem key={c.id} value={c.id}>
            {c.full_name} <span className="text-muted-foreground">· {ROLE_LABEL[c.role]}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
