"use client"

import { useRouter } from "next/navigation"

import { LeadPanel } from "@/components/leads/lead-panel"
import { useUser } from "@/components/shell/user-context"
import type { Caller, LeadBundle } from "@/lib/lead-detail"

export function LeadPageClient({ bundle, callers }: { bundle: LeadBundle; callers: Caller[] }) {
  const router = useRouter()
  const user = useUser()
  return (
    <LeadPanel
      bundle={bundle}
      role={user.role}
      userId={user.id}
      callers={callers}
      onChanged={() => router.refresh()}
      onDeleted={() => router.push("/leads")}
    />
  )
}
