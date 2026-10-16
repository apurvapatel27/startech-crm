"use client"

import { useState, useSyncExternalStore } from "react"
import { HeadsetIcon, SheetIcon, ShieldCheckIcon, UsersRoundIcon } from "lucide-react"

import { signIn } from "@/app/(auth)/actions"
import { LoginHero } from "@/components/login/login-hero"
import { Logo } from "@/components/shell/logo"
import { ThemeToggle } from "@/components/shell/theme-toggle"
import { AuthFormSplitScreen, type AuthNotice } from "@/components/ui/login"
import { isRole, LOGIN_ROLE_HINT, LOGIN_ROLE_LABEL, ROLES, type Role } from "@/lib/roles"
import { cn } from "@/lib/utils"

const ROLE_ICON: Record<Role, React.ReactNode> = {
  admin: <ShieldCheckIcon />,
  sales_manager: <UsersRoundIcon />,
  career_advisor: <HeadsetIcon />,
  lead_gen: <SheetIcon />,
}

// The last role and "Remember me" choice on this device. Read through useSyncExternalStore so the
// server render (nothing stored) and the first client render agree.
const ROLE_KEY = "crm.login.role"
const REMEMBER_KEY = "crm.login.remember"
const subscribe = (onChange: () => void) => {
  window.addEventListener("storage", onChange)
  return () => window.removeEventListener("storage", onChange)
}
const readStoredRole = () => {
  const v = window.localStorage.getItem(ROLE_KEY)
  return isRole(v) ? v : null
}
const readStoredRemember = () => window.localStorage.getItem(REMEMBER_KEY) === "1"

type Props = {
  next?: string
  notice?: AuthNotice
}

export function LoginForm({ next, notice }: Props) {
  const storedRole = useSyncExternalStore(subscribe, readStoredRole, () => null)
  const [picked, setPicked] = useState<Role | null>(null)
  const role = picked ?? storedRole
  const pick = (r: Role) => {
    setPicked(r)
    window.localStorage.setItem(ROLE_KEY, r)
  }

  const storedRemember = useSyncExternalStore(subscribe, readStoredRemember, () => false)
  const [rememberPicked, setRememberPicked] = useState<boolean | null>(null)
  const remember = rememberPicked ?? storedRemember

  return (
    <AuthFormSplitScreen
      logo={<Logo href="/" />}
      actions={<ThemeToggle />}
      title="Welcome back"
      description="Sign in to StarTech CRM"
      imageSrc="/images/startech-login.png"
      imageAlt="StarTech Career LLC"
      panel={<LoginHero alt="StarTech Career LLC" />}
      forgotPasswordHref="/forgot-password"
      footer="Need an account? Ask your admin."
      notice={notice}
      rememberMe={remember}
      onRememberMeChange={(v) => {
        setRememberPicked(v)
        window.localStorage.setItem(REMEMBER_KEY, v ? "1" : "0")
      }}
      onSubmit={(data) => signIn(undefined, data)}
    >
      {next && <input type="hidden" name="next" value={next} />}
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-foreground">Sign in as</legend>
        <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Sign in as" data-testid="role-picker">
          {ROLES.map((r) => (
            <label
              key={r}
              className={cn(
                "flex cursor-pointer flex-col gap-1 rounded-xl border bg-card p-3 outline-none",
                "transition-[border-color,background-color,box-shadow,scale] duration-300 ease-bounce hover:border-primary/60 motion-safe:active:scale-95 motion-safe:active:duration-120 motion-safe:active:ease-standard",
                "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/40",
                role === r && "border-primary bg-primary-soft shadow-glow-primary",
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
                <span className={cn("text-sm font-bold", role === r ? "text-primary-fg" : "text-foreground")}>{LOGIN_ROLE_LABEL[r]}</span>
              </span>
              <span className="text-xs leading-snug text-muted-foreground">{LOGIN_ROLE_HINT[r]}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </AuthFormSplitScreen>
  )
}
