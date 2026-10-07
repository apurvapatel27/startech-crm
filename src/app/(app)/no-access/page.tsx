import type { Metadata } from "next"
import Link from "next/link"
import { ShieldXIcon } from "lucide-react"

import { EmptyState } from "@/components/patterns/empty-state"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { homeFor, ROLE_LABEL } from "@/lib/roles"
import { getSession } from "@/lib/session"

export const metadata: Metadata = { title: "No access" }

// The proxy shows this page (HTTP 403) when a role opens a page it can't use.
export default async function NoAccessPage() {
  const session = await getSession()
  const role = session?.profile.role

  return (
    <Card className="mt-6">
      <EmptyState
        tone="destructive"
        icon={<ShieldXIcon />}
        title="No access"
        description={
          role
            ? `Your role (${ROLE_LABEL[role]}) can't open this page. If you need it for your work, ask your Admin to change your role.`
            : "You can't open this page."
        }
        action={
          <Button asChild>
            <Link href={role ? homeFor(role) : "/login"}>Go to my start page</Link>
          </Button>
        }
      />
    </Card>
  )
}
