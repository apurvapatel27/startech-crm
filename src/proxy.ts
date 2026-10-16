import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"

import type { Database } from "@/lib/database.types"
import { authCookieOptions, isRemembered } from "@/lib/supabase/remember"
import { areaForPath, can, homeFor, settingsHomeFor } from "@/lib/roles"

// Runs before every page and API route:
// 1. refreshes the Supabase session cookie,
// 2. sends signed-out visitors to /login,
// 3. signs out deactivated users at once,
// 4. sends users with a temporary password to /set-password,
// 5. shows "No access" (HTTP 403) when the role can't use the page.
// Pages and Server Functions check again, and RLS is the final guard in the database.

// The sheet sync endpoint (called by the database schedule) and the Zoom webhook check their
// own secret or signature instead of a session.
const PUBLIC = ["/login", "/forgot-password", "/reset-password", "/auth/", "/api/sheets/sync", "/api/zoom/webhook"]

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  let response = NextResponse.next({ request })
  const remember = isRemembered(request.cookies)

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value)
          response = NextResponse.next({ request })
          for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, authCookieOptions(options, remember))
        },
      },
    },
  )

  // Keeps refreshed session cookies on redirects and rewrites.
  const carry = (res: NextResponse) => {
    for (const cookie of response.cookies.getAll()) res.cookies.set(cookie)
    res.headers.set("Cache-Control", "private, no-store")
    return res
  }
  const redirectTo = (path: string) => carry(NextResponse.redirect(new URL(path, request.url)))
  const isApi = pathname.startsWith("/api/")

  // Verifies the JWT (and refreshes it when it has expired). Do not run code between
  // creating the client and this call.
  const { data } = await supabase.auth.getClaims()
  const userId = data?.claims?.sub

  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(p))) return response

  if (!userId) {
    if (isApi) return carry(NextResponse.json({ error: "Sign in first." }, { status: 401 }))
    const next = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`
    return redirectTo(`/login${next}`)
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, active, must_change_password")
    .eq("id", userId)
    .maybeSingle()

  if (!profile || !profile.active) {
    if (isApi) return carry(NextResponse.json({ error: "Your account is deactivated." }, { status: 403 }))
    return redirectTo("/auth/signout?reason=deactivated")
  }

  if (profile.must_change_password && pathname !== "/set-password") {
    if (isApi) return carry(NextResponse.json({ error: "Set a new password first." }, { status: 403 }))
    return redirectTo("/set-password")
  }

  if (pathname === "/") return redirectTo(homeFor(profile.role))
  if (pathname === "/settings") {
    const home = settingsHomeFor(profile.role)
    if (home) return redirectTo(home)
  }

  const area = pathname === "/settings" ? "users" : areaForPath(pathname)
  if (area && !can(profile.role, area)) {
    if (isApi) return carry(NextResponse.json({ error: "Your role can't use this." }, { status: 403 }))
    return carry(NextResponse.rewrite(new URL("/no-access", request.url), { status: 403 }))
  }

  response.headers.set("Cache-Control", "private, no-store")
  return response
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|webm|mp4|ico|txt|xml|woff2?)$).*)"],
}
