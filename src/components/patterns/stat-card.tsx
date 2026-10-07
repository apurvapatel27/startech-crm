import { ProgressCircle } from "@/components/charts/tremor/ProgressCircle"
import { Card, CardContent } from "@/components/ui/card"
import { tone as toneClasses, type Tone } from "@/lib/tones"
import { cn } from "@/lib/utils"

type StatCardProps = {
  title: string
  value: string
  caption?: React.ReactNode
  tone?: Tone
  /** 0–100; draws the ring on the right. */
  percent?: number
  icon?: React.ReactNode
  className?: string
  "data-testid"?: string
}

const RING: Partial<Record<Tone, "default" | "success" | "warning" | "error" | "neutral">> = {
  primary: "default",
  success: "success",
  warning: "warning",
  destructive: "error",
  neutral: "neutral",
}

// DESIGN.md §8 "Stat card": title, big coloured number, muted caption, ring chart on the right.
export function StatCard({ title, value, caption, tone = "primary", percent, icon, className, ...rest }: StatCardProps) {
  return (
    <Card className={className} data-testid={rest["data-testid"]}>
      <CardContent className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {icon && (
              <span className={cn("flex size-8.5 items-center justify-center rounded-full [&>svg]:size-4.5", toneClasses[tone].soft)}>
                {icon}
              </span>
            )}
            <h3 className="text-base font-medium text-foreground">{title}</h3>
          </div>
          <p className={cn("mt-3 text-3xl font-medium tabular", toneClasses[tone].text)}>{value}</p>
          {caption && <p className="mt-1 text-sm text-muted-foreground">{caption}</p>}
        </div>
        {percent !== undefined && (
          <ProgressCircle value={percent} radius={36} strokeWidth={9} variant={RING[tone] ?? "default"}>
            <span className="text-sm font-medium text-foreground tabular">{percent}%</span>
          </ProgressCircle>
        )}
      </CardContent>
    </Card>
  )
}
