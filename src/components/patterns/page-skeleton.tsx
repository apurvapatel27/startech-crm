import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"

/** Loading state for a screen: title, optional KPI strip, and placeholder rows or columns. */
export function PageSkeleton({
  title,
  kpis,
  rows = 8,
  board,
}: {
  title: string
  kpis?: boolean
  rows?: number
  board?: boolean
}) {
  return (
    <div role="status" aria-label={`Loading ${title}`}>
      <div className="mb-6">
        <h1 className="font-heading text-xl font-bold text-foreground">{title}</h1>
        <Skeleton className="mt-2 h-4 w-40" />
      </div>
      {kpis && (
        <Card className="mb-6 grid grid-cols-2 gap-px overflow-hidden bg-border p-0 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex flex-col items-center gap-3 bg-card px-3 py-6">
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-10 w-24" />
              <Skeleton className="h-6 w-12" />
            </div>
          ))}
        </Card>
      )}
      {board ? (
        <div className="flex gap-4 overflow-hidden">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex w-72 shrink-0 flex-col gap-3 rounded-lg bg-muted/60 p-4">
              <Skeleton className="h-5 w-32" />
              {Array.from({ length: 3 }, (_, j) => (
                <Skeleton key={j} className="h-28 w-full rounded-lg" />
              ))}
            </div>
          ))}
        </div>
      ) : (
        <Card>
          <CardContent className="flex flex-col gap-4">
            {Array.from({ length: rows }, (_, i) => (
              <div key={i} className="flex items-center gap-3">
                <Skeleton className="size-10 rounded-full" />
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
                <Skeleton className="hidden h-8 w-24 sm:block" />
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
