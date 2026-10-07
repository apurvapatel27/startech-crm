"use client"

import { createBrowserClient } from "@supabase/ssr"

import type { Database } from "@/lib/database.types"

// Read inline so Next can replace them at build time (process.env lookups by variable name are not inlined).
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!

let client: ReturnType<typeof createBrowserClient<Database>> | undefined

/** Supabase client in the browser, signed in as the current user (RLS applies). */
export function createClient() {
  client ??= createBrowserClient<Database>(url, key)
  return client
}
