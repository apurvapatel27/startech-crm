"use client"

import Link from "next/link"
import * as React from "react"
import { createBrowserClient } from "@supabase/ssr"
import { LinkIcon, LoaderCircleIcon } from "lucide-react"

import { EmptyState } from "@/components/patterns/empty-state"
import { Button } from "@/components/ui/button"
import type { Database } from "@/lib/database.types"

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!

const EXPIRED = "That link has expired or was already used. Reset links work once, for an hour."

// Password-reset emails land here. Supabase puts the session in the URL fragment (the reset is
// sent with the implicit flow, see createRecoveryClient), so this works in any browser or
// device, not only the one that asked. We save the session as cookies and continue to
// /set-password, where the server takes over.
export default function ResetPasswordPage() {
  const [failed, setFailed] = React.useState<string | null>(null)

  React.useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1))
    const query = new URLSearchParams(window.location.search)
    // Take the tokens out of the address bar and history straight away.
    window.history.replaceState(null, "", window.location.pathname)

    async function finish() {
      const accessToken = hash.get("access_token")
      const refreshToken = hash.get("refresh_token")
      const code = query.get("code")
      if (accessToken && refreshToken) {
        const supabase = createBrowserClient<Database>(url, key, { isSingleton: false, auth: { detectSessionInUrl: false } })
        const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken })
        if (!error) return window.location.replace("/set-password")
        return setFailed(EXPIRED)
      }
      // Links from before this page existed carry a PKCE code; the server route handles those.
      if (code) return window.location.replace(`/auth/confirm?code=${encodeURIComponent(code)}&next=/set-password`)
      setFailed(hash.get("error") || query.get("error") ? EXPIRED : "Open this page from the link in your reset email.")
    }
    void finish()
  }, [])

  if (!failed) {
    return (
      <div className="flex flex-col items-center gap-3 text-center" role="status" data-testid="reset-opening">
        <LoaderCircleIcon className="size-6 animate-spin text-primary-fg" />
        <p className="text-sm text-muted-foreground">Opening your reset link…</p>
      </div>
    )
  }

  return (
    <EmptyState
      tone="destructive"
      icon={<LinkIcon />}
      title="This link doesn't work"
      description={failed}
      action={
        <div className="flex flex-col items-center gap-3" data-testid="reset-failed">
          <Button asChild>
            <Link href="/forgot-password">Send a new link</Link>
          </Button>
          <Link href="/login" className="text-sm text-primary-fg hover:underline">
            Back to sign in
          </Link>
        </div>
      }
    />
  )
}
