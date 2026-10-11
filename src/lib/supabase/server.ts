import "server-only"

import { createServerClient } from "@supabase/ssr"
import { createClient as createPlainClient } from "@supabase/supabase-js"
import { cookies } from "next/headers"

import type { Database } from "@/lib/database.types"
import { env, secretKey } from "./env"
import { authCookieOptions, isRemembered } from "./remember"

/**
 * Supabase client acting as the signed-in user (RLS applies). For Server Components, Server Functions and Route Handlers.
 * `remember` overrides the device's "Remember me" choice, for the sign-in that sets it.
 */
export async function createClient({ remember }: { remember?: boolean } = {}) {
  const cookieStore = await cookies()
  const keep = remember ?? isRemembered(cookieStore)
  return createServerClient<Database>(env.url, env.publishableKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, authCookieOptions(options, keep))
        } catch {
          // Server Components cannot set cookies; the proxy refreshes the session instead.
        }
      },
    },
  })
}

/**
 * Signed-out client that keeps no session, for sending password-reset emails. It uses the
 * implicit flow: the email link then carries the session itself (in the URL fragment), so it
 * works in any browser or device. The default PKCE flow needs a cookie from the browser that
 * asked, and the free plan doesn't allow changing the email template to work around that.
 */
export function createRecoveryClient() {
  return createPlainClient<Database>(env.url, env.publishableKey, {
    auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}

/**
 * Supabase client with the secret key: bypasses RLS. Only for Admin actions that need the
 * Auth admin API (creating users, resetting passwords, deactivating). Callers must check the
 * signed-in user's role first.
 */
export function createAdminClient() {
  return createPlainClient<Database>(env.url, secretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
