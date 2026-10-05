import { tone as toneClasses, type Tone } from "@/lib/tones"
import { cn } from "@/lib/utils"

type EmptyStateProps = {
  icon: React.ReactNode
  title: string
  description?: React.ReactNode
  action?: React.ReactNode
  tone?: Tone
  className?: string
}

// DESIGN.md §11: 56px soft-tint circle, 24px icon, 16/500 title, 14px muted line (max 360px), optional button.
export function EmptyState({ icon, title, description, action, tone = "primary", className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center px-4 py-12 text-center", className)}>
      <span className={cn("flex size-14 items-center justify-center rounded-full [&>svg]:size-6", toneClasses[tone].soft)}>
        {icon}
      </span>
      <h3 className="mt-4 text-base font-medium text-foreground">{title}</h3>
      {description && <p className="mt-1 max-w-90 text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
