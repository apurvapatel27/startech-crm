import type { EmailOtpType } from "@supabase/supabase-js"
import { NextResponse, type NextRequest } from "next/server"

import { createClient } from "@/lib/supabase/server"

// Password reset links land here. The email template sends a token hash (not a PKCE code), so
// the link works even when it's opened on a different device from the one that asked for it.
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const tokenHash = searchParams.get("token_hash")
  const type = searchParams.get("type") as EmailOtpType | null
  const code = searchParams.get("code")
  const next = searchParams.get("next")
  const target = next?.startsWith("/") && !next.startsWith("//") ? next : "/set-password"

  const supabase = await createClient()
  const { error } = tokenHash && type
    ? await supabase.auth.verifyOtp({ type, token_hash: tokenHash })
    : code
      ? await supabase.auth.exchangeCodeForSession(code)
      : { error: new Error("missing token") }

  return NextResponse.redirect(new URL(error ? "/login?error=link" : target, request.url))
}
