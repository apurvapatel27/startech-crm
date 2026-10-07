import "server-only"

import { createServerClient } from "@supabase/ssr"
import { createClient as createPlainClient } from "@supabase/supabase-js"
import { cookies } from "next/headers"

import type { Database } from "@/lib/database.types"
import { env, secretKey } from "./env"

/** Supabase client acting as the signed-in user (RLS applies). For Server Components, Server Functions and Route Handlers. */
export async function createClient() {
  const cookieStore = await cookies()
  return createServerClient<Database>(env.url, env.publishableKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options)
        } catch {
          // Server Components cannot set cookies; the proxy refreshes the session instead.
        }
      },
    },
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
