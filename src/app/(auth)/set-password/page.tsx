import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { getSession } from "@/lib/session"
import { SetPasswordForm } from "./set-password-form"

export const metadata: Metadata = { title: "Set your password" }

export default async function SetPasswordPage() {
  const session = await getSession()
  if (!session) redirect("/login")
  const first = session.profile.must_change_password

  return (
    <>
      <h1 className="font-heading text-2xl font-bold text-foreground">{first ? "Set your password" : "Change your password"}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {first
          ? `Hi ${session.profile.full_name.split(" ")[0]}, replace your temporary password before you start.`
          : "Choose a new password for your account."}
      </p>
      <SetPasswordForm email={session.email} />
    </>
  )
}
