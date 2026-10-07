import { redirect } from "next/navigation"

import { homeFor } from "@/lib/roles"
import { getSession } from "@/lib/session"

// The proxy normally redirects "/" first; this covers the same rule if it didn't run.
export default async function Home() {
  const session = await getSession()
  redirect(session ? homeFor(session.profile.role) : "/login")
}
