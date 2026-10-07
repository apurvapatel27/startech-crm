"use client"

import Link from "next/link"
import { useActionState, useState } from "react"
import { EyeIcon, EyeOffIcon, LoaderCircleIcon } from "lucide-react"

import { Field } from "@/components/patterns/field"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { signIn } from "../actions"

type Props = {
  next?: string
  notice?: { tone: "destructive" | "success" | "info"; text: string }
}

export function LoginForm({ next, notice }: Props) {
  const [state, action, pending] = useActionState(signIn, undefined)
  const [show, setShow] = useState(false)
  const message = state?.error ? { tone: "destructive" as const, text: state.error } : notice

  return (
    <form action={action} className="mt-8 flex flex-col gap-5" noValidate>
      {message && (
        <Alert tone={message.tone} aria-live="polite">
          <AlertDescription>{message.text}</AlertDescription>
        </Alert>
      )}
      {next && <input type="hidden" name="next" value={next} />}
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
