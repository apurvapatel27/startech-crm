import { Logo } from "@/components/shell/logo"
import { ThemeToggle } from "@/components/shell/theme-toggle"
import { STAGE_META, type StageKey } from "@/lib/stages"
import { cn } from "@/lib/utils"

// DESIGN.md §16 "Login": the reference auth1 split layout. A 600px form column with the logo
// top-left, and a brand panel on the right with a composition of our own UI (no real data).
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh bg-card">
      <div className="flex w-full flex-col px-6 py-6 sm:px-10 lg:w-150 lg:shrink-0">
        <div className="flex items-center justify-between text-foreground">
          <Logo href="/" />
          <ThemeToggle />
        </div>
        <main className="mx-auto flex w-full max-w-90 flex-1 flex-col justify-center py-10">{children}</main>
        <p className="text-center text-xs text-muted-foreground">StarTech Career · Accounts are created by your Admin.</p>
      </div>
      <BrandPanel />
    </div>
  )
}

const PANEL_STAGES: StageKey[] = ["callback", "interested", "new", "consultation_booked"]

function BrandPanel() {
  return (
    <div aria-hidden="true" className="relative hidden flex-1 items-center justify-center overflow-hidden bg-brand-pattern lg:flex">
      <div className="relative w-105">
        <div className="rounded-xl bg-card p-5 shadow-popover dark:border">
          <div className="mb-4 flex items-center justify-between">
            <span className="h-3 w-28 rounded-full bg-foreground/80" />
            <span className="h-6 w-16 rounded-md bg-primary-soft" />
          </div>
          <ul className="flex flex-col gap-3">
            {PANEL_STAGES.map((stage, i) => (
              <li key={stage} className="flex items-center gap-3">
                <span className={cn("size-9 rounded-full", ["bg-teal-soft", "bg-primary-soft", "bg-sky-soft", "bg-indigo-soft"][i])} />
                <span className="flex flex-1 flex-col gap-1.5">
                  <span className="h-2.5 rounded-full bg-foreground/70" style={{ width: `${70 - i * 8}%` }} />
                  <span className="h-2 w-1/2 rounded-full bg-muted-foreground/30" />
                </span>
                <span className={cn("rounded-sm px-2 py-0.5 text-2xs", STAGE_META[stage].chip)}>{STAGE_META[stage].label}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="absolute -top-10 -right-12 w-44 rounded-xl bg-card p-4 shadow-popover dark:border">
          <span className="block h-2 w-20 rounded-full bg-muted-foreground/40" />
          <span className="mt-3 flex items-end gap-1">
            {[40, 65, 50, 80, 60, 95, 70].map((h, i) => (
              <span key={i} className="w-2.5 rounded-full bg-brand" style={{ height: `${h * 0.45}px` }} />
            ))}
          </span>
        </div>
        <div className="absolute -bottom-12 -left-10 flex w-48 items-center gap-3 rounded-xl bg-card p-4 shadow-popover dark:border">
          <span className="relative size-12 rounded-full border-[6px] border-teal-soft">
            <span className="absolute -inset-1.5 rounded-full border-[6px] border-teal border-r-transparent border-b-transparent" />
          </span>
          <span className="flex flex-1 flex-col gap-1.5">
            <span className="h-2 w-16 rounded-full bg-muted-foreground/40" />
            <span className="h-3 w-10 rounded-full bg-teal" />
          </span>
        </div>
      </div>
      <p className="absolute bottom-10 max-w-90 text-center text-sm text-pattern-foreground/85">
        Every lead, call and follow-up in one place, for the whole StarTech team.
      </p>
    </div>
  )
}
