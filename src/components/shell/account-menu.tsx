"use client"

import Link from "next/link"
import { useTransition } from "react"
import { CircleUserRoundIcon, KeyRoundIcon, LogOutIcon } from "lucide-react"

import { InitialsAvatar } from "@/components/patterns/initials-avatar"
import { DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { signOut } from "@/app/(auth)/actions"
import { ROLE_LABEL } from "@/lib/roles"
import { useUser } from "./user-context"

/** Name, role, My profile, Change password and Sign out: shared by the top bar, sidebar banner and phone menu. */
export function AccountMenuItems({ header = true }: { header?: boolean }) {
  const user = useUser()
  const [pending, startTransition] = useTransition()

  return (
    <>
      {header && (
        <>
          <DropdownMenuLabel className="flex items-center gap-3 py-2">
            <InitialsAvatar name={user.name} src={user.avatarUrl} />
            <span className="min-w-0">
              <span className="block truncate text-sm text-foreground">{user.name}</span>
              <span className="block truncate font-normal">{ROLE_LABEL[user.role]}</span>
              <span className="block truncate text-2xs font-normal">{user.email}</span>
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
        </>
      )}
      <DropdownMenuItem asChild>
        <Link href="/profile">
          <CircleUserRoundIcon /> My profile
        </Link>
      </DropdownMenuItem>
      <DropdownMenuItem asChild>
        <Link href="/set-password">
          <KeyRoundIcon /> Change password
        </Link>
      </DropdownMenuItem>
      <DropdownMenuItem
        variant="destructive"
        disabled={pending}
        onSelect={(e) => {
          e.preventDefault()
          startTransition(() => signOut())
        }}
      >
        <LogOutIcon /> {pending ? "Signing out…" : "Sign out"}
      </DropdownMenuItem>
    </>
  )
}
