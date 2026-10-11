"use server"

import { cookies, headers } from "next/headers"
import { redirect } from "next/navigation"
import { z } from "zod"

import { homeFor, isRole, LOGIN_ROLE_LABEL } from "@/lib/roles"
import { FORGET, REMEMBER_COOKIE } from "@/lib/supabase/remember"
import { createAdminClient, createClient, createRecoveryClient } from "@/lib/supabase/server"

export type FormState = { error?: string; done?: boolean; email?: string; role?: string } | undefined

const email = z.string().trim().toLowerCase().email("Enter a valid email address.")

/** Only same-site paths, so ?next= can't send someone to another website. */
const safeNext = (next: unknown) =>
  typeof next === "string" && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : null

export async function signIn(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = z
    .object({ email, password: z.string().min(1, "Enter your password.") })
    .safeParse({ email: form.get("email"), password: form.get("password") })
  if (!parsed.success) return { error: parsed.error.issues[0]!.message, email: String(form.get("email") ?? "") }
  const picked = form.get("role")
  if (!isRole(picked)) return { error: "Choose your role first.", email: parsed.data.email }

  const remember = form.get("remember") === "on"
  const supabase = await createClient({ remember })
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data)
  if (error || !data.user) {
    const banned = error?.code === "user_banned" || /banned/i.test(error?.message ?? "")
    return {
      error: banned
        ? "This account is deactivated. Ask your Admin if you need access again."
        : error?.status === 429
          ? "Too many attempts. Wait a minute and try again."
          : "Wrong email or password.",
      email: parsed.data.email,
    }
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, active, must_change_password")
    .eq("id", data.user.id)
    .maybeSingle()
  if (!profile || !profile.active) {
    await supabase.auth.signOut()
    return { error: "This account is deactivated. Ask your Admin if you need access again.", email: parsed.data.email }
  }
  // The picker only checks; the role always comes from the account (and RLS).
  if (profile.role !== picked) {
    await supabase.auth.signOut()
    const real = LOGIN_ROLE_LABEL[profile.role]
    const article = /^[AEIOU]/.test(real) ? "an" : "a"
    return { error: `This account is ${article} ${real} account. Choose ${real} to sign in.`, email: parsed.data.email, role: picked }
  }
  // "Remember me" off: this marker and the auth cookies are session cookies (see remember.ts).
  const cookieStore = await cookies()
  if (remember) cookieStore.delete(REMEMBER_COOKIE)
  else cookieStore.set(REMEMBER_COOKIE, FORGET, { httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production" })
  if (profile.must_change_password) redirect("/set-password")
  redirect(safeNext(form.get("next")) ?? homeFor(profile.role))
}

async function siteOrigin() {
  const h = await headers()
  const host = h.get("x-forwarded-host") ?? h.get("host")
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https")
  return process.env.NEXT_PUBLIC_SITE_URL ?? `${proto}://${host}`
}

export async function sendReset(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = email.safeParse(form.get("email"))
  if (!parsed.success) return { error: parsed.error.issues[0]!.message }
  // The link lands on /reset-password, which reads the session from the URL fragment.
  const { error } = await createRecoveryClient().auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${await siteOrigin()}/reset-password`,
  })
  if (error?.status === 429) return { error: "Too many reset emails were sent. Wait an hour, or ask your Admin to reset your password." }
  // Same answer whether or not the account exists, so the form can't be used to find accounts.
  return { done: true, email: parsed.data }
}

const newPassword = z
  .object({
    password: z
      .string()
      .min(10, "Use at least 10 characters.")
      .max(72, "Use at most 72 characters.")
      .regex(/[a-zA-Z]/, "Include at least one letter.")
      .regex(/[0-9]/, "Include at least one number."),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "The two passwords don't match.", path: ["confirm"] })

export async function setPassword(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = newPassword.safeParse({ password: form.get("password"), confirm: form.get("confirm") })
  if (!parsed.success) return { error: parsed.error.issues[0]!.message }

  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  const userId = claims?.claims?.sub
  if (!userId) redirect("/login")

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password })
  if (error) {
    if (error.code === "same_password") return { error: "Choose a password different from your temporary one." }
    if (error.code === "weak_password") return { error: "That password is too easy to guess. Try a longer one." }
    return { error: "Couldn't save your password. Sign in again and retry." }
  }

  // Profiles are Admin-only through RLS, so clear the flag with the server key, for this user only.
  const admin = createAdminClient()
  const { data: profile } = await admin
    .from("profiles")
    .update({ must_change_password: false })
    .eq("id", userId)
    .select("role, active")
    .single()
  if (!profile?.active) redirect("/auth/signout?reason=deactivated")
  redirect(homeFor(profile.role))
}

export async function signOut() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect("/login?signed_out=1")
}
