import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

type FieldProps = {
  label: React.ReactNode
  htmlFor?: string
  hint?: React.ReactNode
  error?: React.ReactNode
  success?: React.ReactNode
  optional?: boolean
  children: React.ReactNode
  className?: string
}

// Label (14/600) above the control, 6px gap; helper text 12px below in muted, red or green.
export function Field({ label, htmlFor, hint, error, success, optional, children, className }: FieldProps) {
  const message = error ?? success ?? hint
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={htmlFor}>
        {label}
        {optional && <span className="font-normal text-muted-foreground">(optional)</span>}
      </Label>
      {children}
      {message && (
        <p
          id={htmlFor ? `${htmlFor}-message` : undefined}
          className={cn("text-xs", error ? "text-destructive-fg" : success ? "text-success-fg" : "text-muted-foreground")}
        >
          {message}
        </p>
      )}
    </div>
  )
}
