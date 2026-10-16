"use client"

import * as React from "react"

import type { Theme } from "@/components/theme/theme-provider"
import type { Role } from "@/lib/roles"

export type ShellUser = { id: string; name: string; email: string; role: Role; avatarUrl: string | null; coverUrl: string | null; theme: Theme; sidebarCollapsed: boolean; zoomCallerId: string | null }

const UserContext = React.createContext<ShellUser | null>(null)

export function UserProvider({ user, children }: { user: ShellUser; children: React.ReactNode }) {
  return <UserContext value={user}>{children}</UserContext>
}

/** The signed-in user, for client components inside the app shell. */
export function useUser() {
  const user = React.use(UserContext)
  if (!user) throw new Error("useUser must be used inside the app shell")
  return user
}
