"use client"

import Link from "next/link"
import { useActionState, useState, useSyncExternalStore } from "react"
import { EyeIcon, EyeOffIcon, HeadsetIcon, LoaderCircleIcon, ShieldCheckIcon, SheetIcon, UsersRoundIcon } from "lucide-react"

import { Field } from "@/components/patterns/field"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { isRole, LOGIN_ROLE_HINT, LOGIN_ROLE_LABEL, ROLES, type Role } from "@/lib/roles"
import { useHydrated } from "@/lib/use-hydrated"
import { cn } from "@/lib/utils"
import { signIn } from "../actions"

const ROLE_ICON: Record<Role, React.ReactNode> = {
  admin: <ShieldCheckIcon />,
  sales_manager: <UsersRoundIcon />,
  career_advisor: <HeadsetIcon />,
  lead_gen: <SheetIcon />,
}

// The last role picked on this device. Read through useSyncExternalStore so the server render
// (nothing picked) and the first client render agree.
const ROLE_KEY = "crm.login.role"
const subscribe = (onChange: () => void) => {
  window.addEventListener("storage", onChange)
  return () => window.removeEventListener("storage", onChange)
}
const readStoredRole = () => {
  const v = window.localStorage.getItem(ROLE_KEY)
  return isRole(v) ? v : null
}

type Props = {
  next?: string
  notice?: { tone: "destructive" | "success" | "info"; text: string }
}

export function LoginForm({ next, notice }: Props) {
  const [state, action, pending] = useActionState(signIn, undefined)
  const [show, setShow] = useState(false)
  const stored = useSyncExternalStore(subscribe, readStoredRole, () => null)
  const [picked, setPicked] = useState<Role | null>(null)
  const role = picked ?? stored
  const hydrated = useHydrated()
  const pick = (r: Role) => {
    setPicked(r)
    window.localStorage.setItem(ROLE_KEY, r)
  }
  const message = state?.error ? { tone: "destructive" as const, text: state.error } : notice

  return (
    <form action={action} className="mt-8 flex flex-col gap-5" noValidate data-testid="login-form" data-hydrated={hydrated}>
      {message && (
        <Alert tone={message.tone} aria-live="polite">
          <AlertDescription>{message.text}</AlertDescription>
        </Alert>
      )}
      {next && <input type="hidden" name="next" value={next} />}
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold text-foreground">Sign in as</legend>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Sign in as" data-testid="role-picker">
          {ROLES.map((r) => (
            <label
              key={r}
              className={cn(
                "flex cursor-pointer flex-col gap-1 rounded-lg border bg-card p-3 transition-colors outline-none hover:border-primary/60",
                "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/40",
                role === r && "border-primary bg-primary-soft",
              )}
            >
              <input type="radio" name="role" value={r} checked={role === r} onChange={() => pick(r)} className="sr-only" />
              <span className="flex items-center gap-2">
                <span
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-full [&>svg]:size-4",
                    role === r ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                  )}
                >
                  {ROLE_ICON[r]}
                </span>
                <span className={cn("text-sm font-semibold", role === r ? "text-primary-fg" : "text-foreground")}>{LOGIN_ROLE_LABEL[r]}</span>
              </span>
              <span className="text-xs leading-snug text-muted-foreground">{LOGIN_ROLE_HINT[r]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Email" htmlFor="email">
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          inputMode="email"
          required
          autoFocus
          defaultValue={state?.email}
          aria-invalid={!!state?.error || undefined}
        />
      </Field>
      <Field label="Password" htmlFor="password">
        <InputGroup>
          <InputGroupInput
            id="password"
            name="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            required
            aria-invalid={!!state?.error || undefined}
          />
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              size="icon-xs"
              onClick={() => setShow((s) => !s)}
              aria-label={show ? "Hide password" : "Show password"}
              aria-pressed={show}
            >
              {show ? <EyeOffIcon /> : <EyeIcon />}
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      </Field>
      <div className="-mt-2 flex justify-end">
        <Link href="/forgot-password" className="text-sm text-primary-fg hover:underline">
          Forgot password?
        </Link>
      </div>
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending && <LoaderCircleIcon className="animate-spin" />}
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  )
}
