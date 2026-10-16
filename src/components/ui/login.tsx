"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import { zodResolver } from "@hookform/resolvers/zod"
import { motion, useReducedMotion, type Variants } from "framer-motion"
import { EyeIcon, EyeOffIcon, LoaderCircleIcon, TriangleAlertIcon } from "lucide-react"
import { useForm } from "react-hook-form"
import { z } from "zod"

import { Field } from "@/components/patterns/field"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { useHydrated } from "@/lib/use-hydrated"

// Split-screen sign-in, adapted from the 21st.dev AuthFormSplitScreen (reference/login-split-screen.md)
// to our components, tokens and Flip7 motion (DESIGN.md "Login"). The form sits on the left; the
// brand image fills the right half from md up and becomes a short banner above the form on phones.

const formSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
})
type FormValues = z.infer<typeof formSchema>

export type AuthNotice = { tone: "destructive" | "success" | "info"; text: string }

type AuthFormSplitScreenProps = {
  logo: React.ReactNode
  title: string
  description: string
  imageSrc: string
  imageAlt: string
  /** md and up: replaces the image in the right half (the login page's 3D logo). The phone banner keeps the image. */
  panel?: React.ReactNode
  forgotPasswordHref: string
  /** Under the form, e.g. who to ask for an account. */
  footer: React.ReactNode
  /** Top right of the form side, e.g. the theme toggle. */
  actions?: React.ReactNode
  /** Fields above the email, e.g. the role picker. Their inputs are sent with the form. */
  children?: React.ReactNode
  /** A message from the page (signed out, expired link), shown until there's a form error. */
  notice?: AuthNotice
  defaultEmail?: string
  rememberMe: boolean
  onRememberMeChange: (remember: boolean) => void
  /**
   * Gets the form's data: email, password, remember ("on" or empty) and any inputs in `children`.
   * Return an error to show it in the banner; navigate away on success.
   */
  onSubmit: (data: FormData) => Promise<{ error?: string } | void>
}

// Flip7 bounce, 8px rise, 350ms per item, 50ms apart. Reduced motion: everything appears at once.
const BOUNCE = [0.34, 1.56, 0.64, 1] as const

export function AuthFormSplitScreen({
  logo,
  title,
  description,
  imageSrc,
  imageAlt,
  panel,
  forgotPasswordHref,
  footer,
  actions,
  children,
  notice,
  defaultEmail,
  rememberMe,
  onRememberMeChange,
  onSubmit,
}: AuthFormSplitScreenProps) {
  const [pending, startTransition] = React.useTransition()
  const [error, setError] = React.useState<string | null>(null)
  const [showPassword, setShowPassword] = React.useState(false)
  const [capsLock, setCapsLock] = React.useState(false)
  const hydrated = useHydrated()
  const reduce = useReducedMotion()

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { email: defaultEmail ?? "", password: "" },
  })
  const { errors } = form.formState

  const submit = form.handleSubmit((values, event) => {
    if (pending) return
    const data = new FormData(event?.target as HTMLFormElement)
    data.set("email", values.email)
    data.set("password", values.password)
    data.set("remember", rememberMe ? "on" : "")
    setError(null)
    startTransition(async () => {
      try {
        const result = await onSubmit(data)
        if (result?.error) setError(result.error)
      } catch {
        setError("Couldn't reach the server. Check your connection and try again.")
      }
    })
  })

  const container: Variants = { hidden: {}, visible: { transition: { staggerChildren: reduce ? 0 : 0.05 } } }
  const item: Variants = {
    hidden: { opacity: 0, y: reduce ? 0 : 8 },
    visible: { opacity: 1, y: 0, transition: reduce ? { duration: 0 } : { duration: 0.35, ease: BOUNCE } },
  }
  const banner = error ? { tone: "destructive" as const, text: error } : notice
  const capsCheck = (e: React.KeyboardEvent<HTMLInputElement>) => setCapsLock(e.getModifierState("CapsLock"))
  const password = form.register("password")

  return (
    <div className="relative flex min-h-dvh w-full flex-col bg-card md:flex-row">
      {/* Phones: a short banner cropped to the logo, which sits right of the skyline. */}
      <div className="relative h-[clamp(140px,28vw,220px)] w-full shrink-0 overflow-hidden md:hidden">
        <Image src={imageSrc} alt={imageAlt} fill sizes="100vw" fetchPriority="high" className="object-cover object-[right_46%]" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 hidden h-10 bg-linear-to-t from-black/10 to-transparent dark:block" />
      </div>

      <div className="flex w-full flex-1 flex-col px-6 py-6 sm:px-10 md:w-1/2">
        <div className="flex items-center justify-between text-foreground">
          {/* The phone banner already shows the logo. */}
          <div className="hidden md:block">{logo}</div>
          <div className="ml-auto">{actions}</div>
        </div>

        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-8 md:py-10">
          <motion.div variants={container} initial="hidden" animate="visible" className="flex flex-col gap-6">
            <motion.div variants={item}>
              <h1 className="font-heading text-page-title text-foreground">{title}</h1>
              <p className="mt-1 text-sm text-muted-foreground">{description}</p>
            </motion.div>

            <form
              onSubmit={submit}
              noValidate
              className="flex flex-col gap-5"
              data-testid="login-form"
              data-hydrated={hydrated}
              aria-busy={pending}
            >
              {banner && (
                <motion.div variants={item}>
                  <Alert tone={banner.tone} role={banner.tone === "destructive" ? "alert" : "status"} data-testid="login-banner">
                    <AlertDescription>{banner.text}</AlertDescription>
                  </Alert>
                </motion.div>
              )}

              {children && <motion.div variants={item}>{children}</motion.div>}

              <motion.div variants={item}>
                <Field label="Email" htmlFor="email" error={errors.email?.message}>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="username"
                    inputMode="email"
                    autoFocus
                    disabled={pending}
                    aria-invalid={!!errors.email || !!error || undefined}
                    aria-describedby={errors.email ? "email-message" : undefined}
                    {...form.register("email")}
                  />
                </Field>
              </motion.div>

              <motion.div variants={item}>
                <Field label="Password" htmlFor="password" error={errors.password?.message}>
                  <InputGroup>
                    <InputGroupInput
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      disabled={pending}
                      aria-invalid={!!errors.password || !!error || undefined}
                      aria-describedby={
                        [errors.password && "password-message", capsLock && "password-caps"].filter(Boolean).join(" ") || undefined
                      }
                      {...password}
                      onKeyDown={capsCheck}
                      onKeyUp={capsCheck}
                      onBlur={(e) => {
                        setCapsLock(false)
                        void password.onBlur(e)
                      }}
                    />
                    <InputGroupAddon align="inline-end">
                      <InputGroupButton
                        size="icon-xs"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        aria-pressed={showPassword}
                      >
                        {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                      </InputGroupButton>
                    </InputGroupAddon>
                  </InputGroup>
                </Field>
                <p id="password-caps" aria-live="polite" className="mt-1.5 flex items-center gap-1.5 text-xs text-warning-fg empty:hidden">
                  {capsLock && (
                    <>
                      <TriangleAlertIcon aria-hidden className="size-3.5" />
                      Caps Lock is on.
                    </>
                  )}
                </p>
              </motion.div>

              <motion.div variants={item} className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Checkbox id="remember" checked={rememberMe} onCheckedChange={(v) => onRememberMeChange(v === true)} disabled={pending} />
                  <Label htmlFor="remember" className="font-medium">
                    Remember me
                  </Label>
                </div>
                <Link
                  href={forgotPasswordHref}
                  className="rounded-sm text-sm font-medium text-primary-fg outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  Forgot password?
                </Link>
              </motion.div>

              <motion.div variants={item}>
                {/* Stays in colour while signing in (aria-disabled, not disabled), so the spinner reads as progress. */}
                <Button type="submit" size="lg" aria-disabled={pending || undefined} className="w-full aria-disabled:cursor-progress">
                  {pending && <LoaderCircleIcon aria-hidden className="animate-spin" />}
                  {pending ? "Signing in…" : "Sign in"}
                </Button>
              </motion.div>
            </form>

            <motion.p variants={item} className="text-center text-sm text-muted-foreground">
              {footer}
            </motion.p>
          </motion.div>
        </main>
      </div>

      {/* md and up: the panel (or the image) fills the right half and stays put while the form scrolls.
          The image is cropped toward the right, where the StarTech star and wordmark are. Covering a
          full-height panel makes the 16:9 image about 178vh wide, so `sizes` asks for that. */}
      <div className="relative hidden w-1/2 overflow-hidden md:sticky md:top-0 md:block md:h-dvh">
        {panel ?? (
          <>
            <Image src={imageSrc} alt={imageAlt} fill sizes="max(50vw, 178vh)" fetchPriority="high" className="object-cover object-[95%_50%]" />
            <div aria-hidden className="absolute inset-x-0 bottom-0 h-1/3 bg-linear-to-t from-black/10 to-transparent" />
          </>
        )}
        <div aria-hidden className="absolute inset-y-0 left-0 hidden w-24 bg-linear-to-r from-black/10 to-transparent dark:block" />
      </div>
    </div>
  )
}
