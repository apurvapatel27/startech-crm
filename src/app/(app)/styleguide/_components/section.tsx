import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"

export function Section({
  id,
  title,
  description,
  children,
  className,
}: {
  id: string
  title: string
  description?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <section id={id} className="scroll-mt-24">
      <Card className={className}>
        <CardHeader divided>
          <div>
            <CardTitle>{title}</CardTitle>
            {description && <CardDescription className="mt-1">{description}</CardDescription>}
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-8">{children}</CardContent>
      </Card>
    </section>
  )
}

/** A labelled group inside a section. */
export function Group({
  label,
  children,
  className,
  note,
}: {
  label: string
  children: React.ReactNode
  className?: string
  note?: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{label}</h3>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </div>
      {/* Grids stretch their items to equal height; wrapping rows centre them. */}
      <div className={cn("flex flex-wrap items-center gap-3", className?.includes("grid") && "items-stretch", className)}>
        {children}
      </div>
    </div>
  )
}

/** Caption under a demo item ("Hover", "Disabled"). */
export function Demo({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-start gap-2", className)}>
      {children}
      <span className="text-2xs text-muted-foreground">{label}</span>
    </div>
  )
}

/** Renders children twice, forced light and forced dark, side by side. */
export function ThemePair({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {(["light", "dark"] as const).map((mode) => (
        <div key={mode} className={cn(mode, "rounded-lg border bg-background p-4 text-foreground sm:p-5", className)}>
          <p className="mb-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {mode === "light" ? "Light" : "Dark"}
          </p>
          {children}
        </div>
      ))}
    </div>
  )
}
