"use client"

import { useActionState } from "react"
import { LoaderCircleIcon } from "lucide-react"

import { Field } from "@/components/patterns/field"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { setPassword, signOut } from "../actions"

export function SetPasswordForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState(setPassword, undefined)

  return (
    <>
      <form action={action} className="mt-8 flex flex-col gap-5" noValidate>
        {state?.error && (
          <Alert tone="destructive" aria-live="polite">
            <AlertDescription>{state.error}</AlertDescription>
          </Alert>
        )}
        {/* Lets password managers save the new password against the right account. */}
        <input type="email" name="username" value={email} autoComplete="username" readOnly hidden />
        <Field label="New password" htmlFor="password" hint="At least 10 characters, with a letter and a number.">
          <Input id="password" name="password" type="password" autoComplete="new-password" required autoFocus minLength={10} />
        </Field>
        <Field label="Confirm new password" htmlFor="confirm">
          <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={10} />
        </Field>
        <Button type="submit" size="lg" disabled={pending} className="w-full">
          {pending && <LoaderCircleIcon className="animate-spin" />}
          {pending ? "Saving…" : "Save password"}
        </Button>
      </form>
      <form action={signOut} className="mt-4 text-center">
        <Button type="submit" variant="link" className="text-muted-foreground">
          Sign out
        </Button>
      </form>
    </>
  )
}
