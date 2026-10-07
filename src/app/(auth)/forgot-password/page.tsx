"use client"

import Link from "next/link"
import { useActionState } from "react"
import { ArrowLeftIcon, LoaderCircleIcon, MailCheckIcon } from "lucide-react"

import { EmptyState } from "@/components/patterns/empty-state"
import { Field } from "@/components/patterns/field"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { sendReset } from "../actions"

export default function ForgotPasswordPage() {
  const [state, action, pending] = useActionState(sendReset, undefined)

  if (state?.done) {
    return (
      <EmptyState
        tone="success"
        icon={<MailCheckIcon />}
        title="Check your email"
        description={
          <>
            If <strong className="font-medium text-foreground">{state.email}</strong> has an account, a reset link is on its
            way. It works once and expires in an hour. No email after a few minutes? Ask your Admin to reset your password.
          </>
        }
        action={
          <Button asChild variant="soft">
            <Link href="/login">Back to sign in</Link>
          </Button>
        }
      />
    )
  }

  return (
    <>
      <h1 className="font-heading text-2xl font-bold text-foreground">Reset your password</h1>
      <p className="mt-1 text-sm text-muted-foreground">Enter your work email and we&apos;ll send you a link to set a new password.</p>
      <form action={action} className="mt-8 flex flex-col gap-5" noValidate>
        {state?.error && (
          <Alert tone="destructive" aria-live="polite">
            <AlertDescription>{state.error}</AlertDescription>
          </Alert>
        )}
        <Field label="Email" htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="username" inputMode="email" required autoFocus />
        </Field>
        <Button type="submit" size="lg" disabled={pending} className="w-full">
          {pending && <LoaderCircleIcon className="animate-spin" />}
          {pending ? "Sending…" : "Send reset link"}
        </Button>
        <Link href="/login" className="inline-flex items-center justify-center gap-1.5 text-sm text-primary-fg hover:underline">
          <ArrowLeftIcon className="size-4" /> Back to sign in
        </Link>
      </form>
    </>
  )
}
