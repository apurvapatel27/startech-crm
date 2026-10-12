import "server-only"

import type { PostgrestError } from "@supabase/supabase-js"
import { z } from "zod"

import { ActionError } from "@/lib/session"

/** What every Server Function returns, so the browser can show a toast instead of a crash. */
export type Result<T = null> = { ok: true; data: T } | { ok: false; error: string; field?: string }

/** Runs a Server Function body and turns known failures into a readable message. */
export async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() }
  } catch (e) {
    if (e instanceof ActionError) return e.field ? { ok: false, error: e.message, field: e.field } : { ok: false, error: e.message }
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Check the form and try again." }
    // Next uses thrown errors for redirect() and notFound(); let them through.
    if (e && typeof e === "object" && "digest" in e) throw e
    console.error(e)
    return { ok: false, error: "Something went wrong. Try again, and tell an Admin if it keeps happening." }
  }
}

/** Unwraps a Supabase response, throwing a readable ActionError on failure. */
export function must<T>(res: { data: T | null; error: PostgrestError | null }): T {
  if (res.error) throw new ActionError(dbMessage(res.error))
  return res.data as T
}

export function dbMessage(error: PostgrestError) {
  switch (error.code) {
    case "42501":
      // Our own functions raise readable messages with this code; RLS denials don't.
      return /row-level security|permission denied/i.test(error.message) ? "Your role can't do that." : error.message
    case "23505":
      return /email/.test(error.message)
        ? "Another lead already has this email."
        : /phone/.test(error.message)
          ? "Another lead already has this phone number."
          : /linkedin/.test(error.message)
            ? "Another lead already has this LinkedIn profile."
            : /vendors_name/.test(error.message)
              ? "A vendor with this name already exists."
              : "That already exists."
    case "23514":
      return /phone_e164/.test(error.message)
        ? "Enter a valid phone number."
        : /contact_required/.test(error.message)
          ? "A lead needs a phone number or an email."
          : "Some values aren't allowed."
    case "P0001":
    case "P0002":
    case "22023":
      return error.message
    case "PGRST116":
      return "Not found, or you don't have access."
    default:
      console.error(error)
      return "The database couldn't save that. Try again."
  }
}
