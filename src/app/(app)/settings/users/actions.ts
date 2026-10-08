"use server"

import { refresh } from "next/cache"
import { z } from "zod"

import { must, run, type Result } from "@/lib/action-result"
import { ActionError, requireAction } from "@/lib/session"
import { createAdminClient, createClient } from "@/lib/supabase/server"

// User admin, Admin only. Accounts are created with the secret key (there is no public
// sign-up); profile changes go through the Admin's own session so RLS and the
// profiles_audit trigger record who did what.

const role = z.enum(["admin", "sales_manager", "career_advisor", "lead_gen"])
const password = z
  .string()
  .min(10, "Use at least 10 characters.")
  .max(72, "Use at most 72 characters.")
  .regex(/[A-Za-z]/, "Include at least one letter.")
  .regex(/[0-9]/, "Include at least one number.")
const uuid = z.string().uuid()

const email = z.string().trim().toLowerCase().email("Enter a valid email.")

const createInput = z.object({
  full_name: z.string().trim().min(1, "Enter their name.").max(120),
  email,
  role,
  password,
})

/** Bans never expire on their own; 'none' lifts the ban. */
const BAN_FOREVER = "876000h"

export async function createUser(input: z.input<typeof createInput>): Promise<Result<{ id: string }>> {
  return run(async () => {
    const v = createInput.parse(input)
    const session = await requireAction("users")
    const admin = createAdminClient()
    const { data, error } = await admin.auth.admin.createUser({
      email: v.email,
      password: v.password,
      email_confirm: true,
      user_metadata: { full_name: v.full_name },
      // handle_new_user copies these into the profile.
      app_metadata: { role: v.role, must_change_password: true },
    })
    if (error || !data.user) {
      if (error && /already|registered|exists/i.test(error.message)) throw new ActionError("Someone already has an account with this email.")
      if (error && /password/i.test(error.message)) throw new ActionError(error.message)
      console.error(error)
      throw new ActionError("Couldn't create the account. Try again.")
    }
    // The profile trigger ran without a signed-in user; record which Admin created the account.
    await admin
      .from("audit_log")
      .update({ user_id: session.userId })
      .eq("action", "user.create")
      .eq("entity_id", data.user.id)
      .is("user_id", null)
    refresh()
    return { id: data.user.id }
  })
}

const updateInput = z.object({ id: uuid, full_name: z.string().trim().min(1, "Enter their name.").max(120), role, email })

export async function updateUser(input: z.input<typeof updateInput>): Promise<Result<null>> {
  return run(async () => {
    const v = updateInput.parse(input)
    const session = await requireAction("users")
    const supabase = await createClient()
    if (v.id === session.userId && v.role !== "admin") throw new ActionError("You can't remove your own Admin role. Ask another Admin.")
    const { data: before } = await supabase.from("profiles").select("email").eq("id", v.id).single()
    if (!before) throw new ActionError("That user no longer exists.")

    // Sign-in email lives in Supabase Auth: change it there first (confirmed, no email round
    // trip), then mirror it on the profile. Undo the Auth change if the profile update fails.
    const admin = createAdminClient()
    const emailChanged = v.email !== before.email
    if (emailChanged) {
      // Auth answers a taken email with a bare 500, so check first.
      const { data: taken } = await admin.from("profiles").select("id").eq("email", v.email).is("deleted_at", null).neq("id", v.id).limit(1)
      if (taken?.length) throw new ActionError("Someone already has an account with this email.")
      const { error } = await admin.auth.admin.updateUserById(v.id, { email: v.email, email_confirm: true })
      if (error) {
        if (/already|registered|exists/i.test(error.message)) throw new ActionError("Someone already has an account with this email.")
        throw new ActionError("Couldn't change the email. Try again.")
      }
    }
    const res = await supabase.from("profiles").update({ full_name: v.full_name, role: v.role, email: v.email }).eq("id", v.id).select("id").single()
    if (res.error && emailChanged) await admin.auth.admin.updateUserById(v.id, { email: before.email, email_confirm: true })
    must(res)
    refresh()
    return null
  })
}

const activeInput = z.object({ id: uuid, active: z.boolean(), releaseLeads: z.boolean().default(false) })

/**
 * Deactivating blocks sign-in at once: the profile is marked inactive (RLS then denies every
 * query and the proxy signs them out) and the auth user is banned so the session can't refresh.
 * Their leads and call history stay. Optionally their open leads go back to Unassigned.
 */
export async function setUserActive(input: z.input<typeof activeInput>): Promise<Result<{ released: number }>> {
  return run(async () => {
    const v = activeInput.parse(input)
    const session = await requireAction("users")
    if (v.id === session.userId) throw new ActionError("You can't deactivate your own account.")
    const supabase = await createClient()
    const admin = createAdminClient()

    let released = 0
    if (!v.active && v.releaseLeads) {
      const { data: open } = await supabase
        .from("leads")
        .select("id")
        .eq("owner_id", v.id)
        .not("stage", "in", "(enrolled,lost,invalid)")
        .limit(5000)
      const ids = (open ?? []).map((l) => l.id)
      if (ids.length) released = must(await supabase.rpc("assign_leads", { p_lead_ids: ids, p_owner_id: null }))
    }

    must(await supabase.from("profiles").update({ active: v.active }).eq("id", v.id).select("id").single())
    const { error } = await admin.auth.admin.updateUserById(v.id, { ban_duration: v.active ? "none" : BAN_FOREVER })
    if (error) {
      console.error(error)
      throw new ActionError(v.active ? "Marked active, but sign-in is still blocked. Try again." : "Marked inactive, but couldn't block sign-in. Try again.")
    }
    refresh()
    return { released }
  })
}

/** How many leads someone owns, for the delete dialog. */
export async function leadsOwnedBy(id: string): Promise<Result<number>> {
  return run(async () => {
    const v = uuid.parse(id)
    await requireAction("users")
    const supabase = await createClient()
    const { count, error } = await supabase.from("leads").select("id", { count: "exact", head: true }).eq("owner_id", v)
    if (error) throw new ActionError("Couldn't count their leads. Try again.")
    return count ?? 0
  })
}

const deleteInput = z.object({ id: uuid, newOwnerId: uuid.nullable() })

/**
 * Deletes an account. remove_user (one transaction) hands all their leads to the chosen
 * person or the Unassigned pool, marks the profile removed and logs it; then the auth
 * account is deleted. Calls and audit entries keep their name, shown with "(removed)".
 * Not yourself, and never the last Admin.
 */
export async function deleteUser(input: z.input<typeof deleteInput>): Promise<Result<{ moved: number }>> {
  return run(async () => {
    const v = deleteInput.parse(input)
    const session = await requireAction("users")
    if (v.id === session.userId) throw new ActionError("You can't delete your own account.")
    const supabase = await createClient()
    const moved = must(await supabase.rpc("remove_user", { p_user_id: v.id, p_new_owner_id: v.newOwnerId }))
    const { error } = await createAdminClient().auth.admin.deleteUser(v.id)
    // Already gone counts as done; anything else can be retried (remove_user is a no-op the second time).
    if (error && error.status !== 404) {
      console.error(error)
      throw new ActionError("Their leads moved and they can't sign in, but the account wasn't fully deleted. Try again.")
    }
    refresh()
    return { moved }
  })
}

const resetInput = z.object({ id: uuid, password })

/** Sets a new temporary password; they must choose their own at next sign-in. */
export async function resetUserPassword(input: z.input<typeof resetInput>): Promise<Result<null>> {
  return run(async () => {
    const v = resetInput.parse(input)
    const session = await requireAction("users")
    const admin = createAdminClient()
    const { error } = await admin.auth.admin.updateUserById(v.id, { password: v.password })
    if (error) {
      console.error(error)
      throw new ActionError(/password/i.test(error.message) ? error.message : "Couldn't reset the password. Try again.")
    }
    const supabase = await createClient()
    must(await supabase.from("profiles").update({ must_change_password: true }).eq("id", v.id).select("id").single())
    await admin.from("audit_log").insert({ user_id: session.userId, action: "user.password_reset", entity: "user", entity_id: v.id })
    refresh()
    return null
  })
}
