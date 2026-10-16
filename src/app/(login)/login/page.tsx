import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { getSession } from "@/lib/session"
import { homeFor } from "@/lib/roles"
import { LoginHeroScript } from "@/components/login/login-hero-script"
import { LoginForm } from "./login-form"

export const metadata: Metadata = { title: "Sign in" }

const NOTICES: Record<string, { tone: "destructive" | "success" | "info"; text: string }> = {
  deactivated: { tone: "destructive", text: "Your account is deactivated. Ask your Admin if you need access again." },
  link: { tone: "destructive", text: "That link has expired or was already used. Request a new one." },
  signed_out: { tone: "success", text: "You're signed out." },
}

// DESIGN.md §16 "Login": the split-screen sign-in with the 3D StarTech logo. Its own route group, so
// it doesn't get the (auth) layout that the password pages share.
export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams
  const session = await getSession()
  if (session?.profile.active) redirect(session.profile.must_change_password ? "/set-password" : homeFor(session.profile.role))

  const key = typeof params.error === "string" ? params.error : params.signed_out ? "signed_out" : null
  const next = typeof params.next === "string" ? params.next : undefined

  return (
    <>
      <LoginHeroScript />
      <LoginForm next={next} notice={key ? NOTICES[key] : undefined} />
    </>
  )
}
