"use client"

import * as React from "react"
import { KeyRoundIcon, Loader2Icon, MoreHorizontalIcon, PencilIcon, PowerIcon, RefreshCwIcon, Trash2Icon, UserPlusIcon } from "lucide-react"
import { toast } from "sonner"

import { CopyButton } from "@/components/patterns/copy-button"
import { Field } from "@/components/patterns/field"
import { InitialsAvatar } from "@/components/patterns/initials-avatar"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { AppRole } from "@/lib/database.types"
import { formatDay } from "@/lib/format"
import { profileImageUrl } from "@/lib/profile-images"
import { ROLE_DESCRIPTION, ROLE_LABEL, ROLES } from "@/lib/roles"
import { createUser, deleteUser, leadsOwnedBy, resetUserPassword, setUserActive, updateUser } from "./actions"

export type UserItem = {
  id: string
  full_name: string
  email: string
  role: AppRole
  active: boolean
  must_change_password: boolean
  created_at: string
  last_sign_in_at: string | null
  avatar_path: string | null
}

const ROLE_TONE = { admin: "primary", sales_manager: "secondary", career_advisor: "info", lead_gen: "warning" } as const

/** 14 characters with letters and digits, no look-alikes (0/O, 1/l/I). */
function tempPassword() {
  const letters = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ"
  const digits = "23456789"
  const all = letters + digits
  const bytes = crypto.getRandomValues(new Uint32Array(14))
  const chars = Array.from(bytes, (b) => all[b % all.length]!)
  chars[0] = letters[bytes[0]! % letters.length]!
  chars[13] = digits[bytes[13]! % digits.length]!
  return chars.join("")
}

type Dialogs =
  | { kind: "add" }
  | { kind: "edit"; user: UserItem }
  | { kind: "reset"; user: UserItem }
  | { kind: "active"; user: UserItem }
  | { kind: "delete"; user: UserItem }
  | null

export function UsersTable({ users, me, now }: { users: UserItem[]; me: string; now: number }) {
  const [dialog, setDialog] = React.useState<Dialogs>(null)
  const today = new Date(now)
  const close = () => setDialog(null)
  const activeCount = users.filter((u) => u.active).length

  const status = (u: UserItem) =>
    !u.active ? (
      <Badge tone="neutral">Deactivated</Badge>
    ) : u.must_change_password ? (
      <Badge tone="warning">Hasn&apos;t set password</Badge>
    ) : (
      <Badge tone="success">Active</Badge>
    )

  const menu = (u: UserItem) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" tone="neutral" size="icon-sm" aria-label={`Actions for ${u.full_name}`}>
          <MoreHorizontalIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => setDialog({ kind: "edit", user: u })}>
          <PencilIcon />
          Edit details
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setDialog({ kind: "reset", user: u })} disabled={!u.active}>
          <KeyRoundIcon />
          Reset password
        </DropdownMenuItem>
        {u.id !== me && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant={u.active ? "destructive" : "default"} onSelect={() => setDialog({ kind: "active", user: u })}>
              <PowerIcon />
              {u.active ? "Deactivate" : "Reactivate"}
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={() => setDialog({ kind: "delete", user: u })}>
              <Trash2Icon />
              Delete
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )

  return (
    <>
      <Card>
        <CardHeader divided className="flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Users</CardTitle>
            <CardDescription className="mt-1">
              {activeCount} active of {users.length}. There&apos;s no public sign-up: add your team here.
            </CardDescription>
          </div>
          <Button onClick={() => setDialog({ kind: "add" })} data-testid="add-user">
            <UserPlusIcon />
            Add user
          </Button>
        </CardHeader>
        <CardContent className="px-0">
          <div className="hidden md:block">
            <Table data-testid="users-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Last sign-in</TableHead>
                  <TableHead>Added</TableHead>
                  <TableHead className="w-12">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((u) => (
                  <TableRow key={u.id} data-user={u.email} className={u.active ? "" : "opacity-70"}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <InitialsAvatar name={u.full_name} src={profileImageUrl(u.avatar_path)} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">
                            {u.full_name}
                            {u.id === me && <span className="font-normal text-muted-foreground"> (you)</span>}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge tone={ROLE_TONE[u.role]}>{ROLE_LABEL[u.role]}</Badge>
                    </TableCell>
                    <TableCell>{status(u)}</TableCell>
                    <TableCell className="text-muted-foreground">{u.last_sign_in_at ? formatDay(u.last_sign_in_at, today) : "Never"}</TableCell>
                    <TableCell className="text-muted-foreground">{formatDay(u.created_at, today)}</TableCell>
                    <TableCell>{menu(u)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <ul className="flex flex-col divide-y md:hidden">
            {users.map((u) => (
              <li key={u.id} className={`flex items-start gap-3 px-4 py-3 ${u.active ? "" : "opacity-70"}`}>
                <InitialsAvatar name={u.full_name} src={profileImageUrl(u.avatar_path)} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-foreground">
                    {u.full_name}
                    {u.id === me && <span className="font-normal text-muted-foreground"> (you)</span>}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge tone={ROLE_TONE[u.role]}>{ROLE_LABEL[u.role]}</Badge>
                    {status(u)}
                  </div>
                </div>
                {menu(u)}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {dialog?.kind === "add" && <AddUserDialog onClose={close} />}
      {dialog?.kind === "edit" && <EditUserDialog user={dialog.user} isMe={dialog.user.id === me} onClose={close} />}
      {dialog?.kind === "reset" && <ResetPasswordDialog user={dialog.user} onClose={close} />}
      {dialog?.kind === "active" && <ActiveDialog user={dialog.user} onClose={close} />}
      {dialog?.kind === "delete" && (
        <DeleteDialog
          user={dialog.user}
          takers={users.filter((u) => u.active && u.role !== "lead_gen" && u.id !== dialog.user.id)}
          onClose={close}
        />
      )}
    </>
  )
}

function RoleSelect({ id, value, onChange, disabled }: { id: string; value: AppRole; onChange: (r: AppRole) => void; disabled?: boolean }) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as AppRole)} disabled={disabled}>
      <SelectTrigger id={id} className="w-full" aria-describedby={`${id}-message`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ROLES.map((r) => (
          <SelectItem key={r} value={r}>
            {ROLE_LABEL[r]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function PasswordField({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label="Temporary password" htmlFor={id} hint="Share it privately. They choose their own password when they first sign in.">
      <div className="flex gap-2">
        <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" spellCheck={false} className="font-mono" aria-describedby={`${id}-message`} />
        <Button type="button" variant="outline" size="icon" aria-label="Generate a new password" onClick={() => onChange(tempPassword())}>
          <RefreshCwIcon />
        </Button>
        <CopyButton value={value} label="password" />
      </div>
    </Field>
  )
}

function AddUserDialog({ onClose }: { onClose: () => void }) {
  const [pending, start] = React.useTransition()
  const [form, setForm] = React.useState({ full_name: "", email: "", role: "career_advisor" as AppRole, password: tempPassword() })
  const [done, setDone] = React.useState<{ email: string; password: string } | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    start(async () => {
      const res = await createUser(form)
      if (!res.ok) return setError(res.error)
      setDone({ email: form.email.trim().toLowerCase(), password: form.password })
      toast.success(`Added ${form.full_name}`)
    })
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="sm:max-w-120">
        {done ? (
          <>
            <DialogHeader>
              <DialogTitle>Account ready</DialogTitle>
              <DialogDescription>Send these sign-in details privately. They&apos;ll pick their own password when they first sign in.</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-3 rounded-lg bg-muted/60 p-4 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Sign-in page</span>
                <span className="truncate font-medium">{typeof window !== "undefined" ? `${window.location.origin}/login` : "/login"}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Email</span>
                <span className="flex items-center gap-1 truncate font-medium">
                  {done.email}
                  <CopyButton value={done.email} label="email" />
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Temporary password</span>
                <span className="flex items-center gap-1 font-mono font-medium" data-testid="temp-password">
                  {done.password}
                  <CopyButton value={done.password} label="password" />
                </span>
              </div>
            </div>
            <DialogFooter>
              <Button onClick={onClose}>Done</Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-5">
            <DialogHeader>
              <DialogTitle>Add a user</DialogTitle>
              <DialogDescription>They can sign in straight away with the temporary password.</DialogDescription>
            </DialogHeader>
            {error && (
              <Alert tone="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <Field label="Full name" htmlFor="new-name">
              <Input id="new-name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} required maxLength={120} autoFocus />
            </Field>
            <Field label="Work email" htmlFor="new-email">
              <Input id="new-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required autoComplete="off" />
            </Field>
            <Field label="Role" htmlFor="new-role" hint={ROLE_DESCRIPTION[form.role]}>
              <RoleSelect id="new-role" value={form.role} onChange={(role) => setForm({ ...form, role })} />
            </Field>
            <PasswordField id="new-password" value={form.password} onChange={(password) => setForm({ ...form, password })} />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="ghost" tone="neutral" disabled={pending}>
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" disabled={pending || !form.full_name.trim() || !form.email.trim()}>
                {pending && <Loader2Icon className="animate-spin" />}
                Add user
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

function EditUserDialog({ user, isMe, onClose }: { user: UserItem; isMe: boolean; onClose: () => void }) {
  const [pending, start] = React.useTransition()
  const [name, setName] = React.useState(user.full_name)
  const [role, setRole] = React.useState<AppRole>(user.role)
  const [email, setEmail] = React.useState(user.email)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    start(async () => {
      const res = await updateUser({ id: user.id, full_name: name, role, email })
      if (!res.ok) return void toast.error("Couldn't save", { description: res.error })
      toast.success(`Saved ${name}`)
      onClose()
    })
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="sm:max-w-110">
        <form onSubmit={submit} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Edit {user.full_name}</DialogTitle>
            <DialogDescription>{user.email}</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-5">
            <Field label="Full name" htmlFor="edit-name">
              <Input id="edit-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />
            </Field>
            <Field
              label="Email"
              htmlFor="edit-email"
              hint={email.trim().toLowerCase() !== user.email ? "They'll sign in with the new email from now on. Their password stays the same." : "Their sign-in email."}
            >
              <Input id="edit-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="off" />
            </Field>
            <Field label="Role" htmlFor="edit-role" hint={isMe ? "You can't change your own role." : `${ROLE_DESCRIPTION[role]} Takes effect on their next page load.`}>
              <RoleSelect id="edit-role" value={role} onChange={setRole} disabled={isMe} />
            </Field>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost" tone="neutral" disabled={pending}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={pending || !name.trim() || !email.trim()}>
              {pending && <Loader2Icon className="animate-spin" />}
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ResetPasswordDialog({ user, onClose }: { user: UserItem; onClose: () => void }) {
  const [pending, start] = React.useTransition()
  const [password, setPassword] = React.useState(tempPassword)
  const [done, setDone] = React.useState(false)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    start(async () => {
      const res = await resetUserPassword({ id: user.id, password })
      if (!res.ok) return void toast.error("Couldn't reset the password", { description: res.error })
      setDone(true)
    })
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="sm:max-w-110">
        <form onSubmit={submit} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>{done ? "Password reset" : `Reset ${user.full_name}'s password`}</DialogTitle>
            <DialogDescription>
              {done
                ? "Send them the new temporary password privately. Their old password no longer works."
                : "Use this when someone is locked out. They'll choose a new password when they sign in."}
            </DialogDescription>
          </DialogHeader>
          {done ? (
            <div className="flex items-center justify-between gap-3 rounded-lg bg-muted/60 p-4 text-sm">
              <span className="text-muted-foreground">{user.email}</span>
              <span className="flex items-center gap-1 font-mono font-medium">
                {password}
                <CopyButton value={password} label="password" />
              </span>
            </div>
          ) : (
            <PasswordField id="reset-password" value={password} onChange={setPassword} />
          )}
          <DialogFooter>
            {done ? (
              <Button type="button" onClick={onClose}>
                Done
              </Button>
            ) : (
              <>
                <DialogClose asChild>
                  <Button type="button" variant="ghost" tone="neutral" disabled={pending}>
                    Cancel
                  </Button>
                </DialogClose>
                <Button type="submit" disabled={pending}>
                  {pending && <Loader2Icon className="animate-spin" />}
                  Reset password
                </Button>
              </>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ActiveDialog({ user, onClose }: { user: UserItem; onClose: () => void }) {
  const [pending, start] = React.useTransition()
  const [release, setRelease] = React.useState(true)
  const deactivating = user.active
  const sells = user.role !== "lead_gen"

  const confirm = () =>
    start(async () => {
      const res = await setUserActive({ id: user.id, active: !deactivating, releaseLeads: deactivating && sells && release })
      if (!res.ok) return void toast.error(deactivating ? "Couldn't deactivate" : "Couldn't reactivate", { description: res.error })
      toast.success(deactivating ? `${user.full_name} can no longer sign in` : `${user.full_name} can sign in again`, {
        description: res.data.released ? `${res.data.released} open leads moved to Unassigned.` : undefined,
      })
      onClose()
    })

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="sm:max-w-110">
        <DialogHeader>
          <DialogTitle>
            {deactivating ? "Deactivate" : "Reactivate"} {user.full_name}?
          </DialogTitle>
          <DialogDescription>
            {deactivating
              ? "They're signed out and can't sign in again. Their leads, calls and history stay in the CRM."
              : "They can sign in again with their current password."}
          </DialogDescription>
        </DialogHeader>
        {deactivating && sells && (
          <DialogBody className="flex items-start gap-3">
            <Checkbox id="release" checked={release} onCheckedChange={(v) => setRelease(v === true)} className="mt-0.5" />
            <Label htmlFor="release" className="flex-col items-start gap-0.5 font-normal">
              <span className="font-medium">Move their open leads to Unassigned</span>
              <span className="text-xs text-muted-foreground">So a Sales manager can hand them to someone else. Enrolled and closed leads stay with them.</span>
            </Label>
          </DialogBody>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost" tone="neutral" disabled={pending}>
              Cancel
            </Button>
          </DialogClose>
          <Button tone={deactivating ? "destructive" : "primary"} disabled={pending} onClick={confirm} data-testid="confirm-active">
            {pending && <Loader2Icon className="animate-spin" />}
            {deactivating ? "Deactivate" : "Reactivate"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const UNASSIGNED = "unassigned"

/** Delete an account: shows how many leads they own and makes the Admin pick who gets them. */
function DeleteDialog({ user, takers, onClose }: { user: UserItem; takers: UserItem[]; onClose: () => void }) {
  const [pending, start] = React.useTransition()
  const [owned, setOwned] = React.useState<number | null>(null)
  const [countError, setCountError] = React.useState<string | null>(null)
  const [taker, setTaker] = React.useState<string>("")

  React.useEffect(() => {
    let live = true
    leadsOwnedBy(user.id).then((res) => {
      if (!live) return
      if (res.ok) setOwned(res.data)
      else setCountError(res.error)
    })
    return () => {
      live = false
    }
  }, [user.id])

  const needsTaker = owned !== null && owned > 0
  const ready = owned !== null && (!needsTaker || taker !== "")
  const leads = (n: number) => `${n} ${n === 1 ? "lead" : "leads"}`

  const confirm = () =>
    start(async () => {
      const newOwnerId = !needsTaker || taker === UNASSIGNED ? null : taker
      const res = await deleteUser({ id: user.id, newOwnerId })
      if (!res.ok) return void toast.error("Couldn't delete the account", { description: res.error })
      const to = newOwnerId ? takers.find((t) => t.id === newOwnerId)?.full_name : "Unassigned"
      toast.success(`Deleted ${user.full_name}`, { description: res.data.moved ? `${leads(res.data.moved)} moved to ${to}.` : undefined })
      onClose()
    })

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="sm:max-w-120" data-testid="delete-user-dialog">
        <DialogHeader>
          <DialogTitle>Delete {user.full_name}?</DialogTitle>
          <DialogDescription>
            {`Their account is removed and they can't sign in. Calls they logged and the audit log keep their name, shown as “${user.full_name} (removed)”. This can't be undone.`}
          </DialogDescription>
        </DialogHeader>

        <DialogBody>
        {countError ? (
          <Alert tone="destructive">
            <AlertDescription>{countError}</AlertDescription>
          </Alert>
        ) : owned === null ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2Icon className="size-4 animate-spin" /> Counting their leads…
          </p>
        ) : needsTaker ? (
          <Field
            label={
              <span>
                They own <span data-testid="owned-count">{leads(owned)}</span>. Who gets them?
              </span>
            }
            htmlFor="delete-taker"
            hint="Every lead they own moves, open or closed, with its history."
          >
            <Select value={taker} onValueChange={setTaker}>
              <SelectTrigger id="delete-taker" className="w-full" aria-label="Who gets their leads">
                <SelectValue placeholder="Choose a person or the Unassigned pool" />
              </SelectTrigger>
              <SelectContent>
                {takers.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.full_name} <span className="text-muted-foreground">· {ROLE_LABEL[t.role]}</span>
                  </SelectItem>
                ))}
                <SelectItem value={UNASSIGNED}>Unassigned pool</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        ) : (
          <p className="text-sm text-muted-foreground" data-testid="owned-count">
            They don&apos;t own any leads.
          </p>
        )}
        </DialogBody>

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost" tone="neutral" disabled={pending}>
              Cancel
            </Button>
          </DialogClose>
          <Button tone="destructive" disabled={pending || !ready} onClick={confirm} data-testid="confirm-delete">
            {pending && <Loader2Icon className="animate-spin" />}
            {needsTaker ? "Move leads and delete" : "Delete account"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
