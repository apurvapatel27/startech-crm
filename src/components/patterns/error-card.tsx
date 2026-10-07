"use client"

import { useRouter } from "next/navigation"
import { TriangleAlertIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { EmptyState } from "./empty-state"

/** Error state for a screen whose data didn't load. */
export function ErrorCard({ what, onRetry }: { what: string; onRetry?: () => void }) {
  const router = useRouter()
  return (
    <Card>
      <EmptyState
        tone="destructive"
        icon={<TriangleAlertIcon />}
        title={`Couldn't load ${what}`}
        description="Check your connection and try again. If it keeps happening, tell your Admin."
        action={
          <Button variant="soft" onClick={onRetry ?? (() => router.refresh())}>
            Try again
          </Button>
        }
      />
    </Card>
  )
}
