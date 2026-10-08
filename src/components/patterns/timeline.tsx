import { tone as toneClasses, type Tone } from "@/lib/tones"
import { cn } from "@/lib/utils"

export function Timeline({ className, ...props }: React.ComponentProps<"ol">) {
  return <ol className={cn("relative flex flex-col gap-5", className)} {...props} />
}

type TimelineItemProps = {
  tone?: Tone
  icon: React.ReactNode
  title: React.ReactNode
  meta?: React.ReactNode
  /** Optional call note, shown as a chat bubble. */
  note?: React.ReactNode
  /** Actions under the entry (log an outcome, play a recording). */
  children?: React.ReactNode
  className?: string
}

// DESIGN.md §8 "Timeline": a round soft icon on a vertical rail, an event chip with a 3px
// left edge in the solid colour, and call notes as chat bubbles (20px radius, square top-left).
export function TimelineItem({ tone = "primary", icon, title, meta, note, children, className }: TimelineItemProps) {
  const t = toneClasses[tone]
  return (
    <li className={cn("relative flex gap-3", className)}>
      <span
        aria-hidden="true"
        className="absolute top-9 -bottom-5 left-4 w-px -translate-x-1/2 bg-border [li:last-child>&]:hidden"
      />
      <span className={cn("relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full [&>svg]:size-4", t.soft)}>
        {icon}
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className={cn("inline-flex items-center rounded-sm border-l-3 px-2.5 py-1 text-xs font-medium", t.soft, t.edge)}>
            {title}
          </span>
          {meta && <span className="text-xs text-muted-foreground">{meta}</span>}
        </div>
        {note && (
          <div className="mt-2 rounded-2xl rounded-tl-xs bg-muted px-4 py-3 text-sm text-foreground">{note}</div>
        )}
        {children && <div className="mt-2 flex flex-wrap gap-2">{children}</div>}
      </div>
    </li>
  )
}
