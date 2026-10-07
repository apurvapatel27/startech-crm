import { NextResponse, type NextRequest } from "next/server"

import { createClient } from "@/lib/supabase/server"

// The proxy sends deactivated users here: their session is ended and they see why on /login.
export async function GET(request: NextRequest) {
  const supabase = await createClient()
  await supabase.auth.signOut({ scope: "local" })
  const reason = request.nextUrl.searchParams.get("reason") === "deactivated" ? "?error=deactivated" : "?signed_out=1"
  return NextResponse.redirect(new URL(`/login${reason}`, request.url))
}
