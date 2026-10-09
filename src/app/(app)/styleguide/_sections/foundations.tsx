import { tone, type Tone } from "@/lib/tones"
import { cn } from "@/lib/utils"
import { Group, Section } from "../_components/section"
import { contrast, readTokens, type TokenMap } from "../_components/tokens"

const NEUTRALS = [
  { name: "background", className: "bg-background" },
  { name: "card", className: "bg-card" },
  { name: "muted", className: "bg-muted" },
  { name: "accent", className: "bg-accent" },
  { name: "border", className: "bg-border" },
  { name: "input", className: "bg-input" },
  { name: "muted-foreground", className: "bg-muted-foreground" },
  { name: "foreground", className: "bg-foreground" },
  { name: "brand", className: "bg-brand" },
  { name: "topbar", className: "bg-topbar" },
  { name: "sidebar-primary", className: "bg-sidebar-primary" },
] as const

const HUES: { tone: Exclude<Tone, "neutral">; use: string }[] = [
  { tone: "primary", use: "Theme accent: actions, New" },
  { tone: "secondary", use: "Teal: Proposal sent" },
  { tone: "success", use: "Enrolled, success" },
  { tone: "warning", use: "Call back, due soon" },
  { tone: "destructive", use: "Overdue, Payment pending" },
  { tone: "info", use: "Interested" },
  { tone: "indigo", use: "Consultation booked" },
  { tone: "teal", use: "Consultation done" },
  { tone: "sky", use: "Attempting" },
]

const QUIET = [
  { name: "slate", className: "bg-slate-soft text-slate-fg", bg: "slate-soft", fg: "slate-fg", use: "Nurture" },
  { name: "mauve", className: "bg-mauve-soft text-mauve-fg", bg: "mauve-soft", fg: "mauve-fg", use: "Not interested" },
  { name: "stone", className: "border border-dashed border-stone-line text-stone-fg", bg: "card", fg: "stone-fg", use: "Bad data" },
]

const CHARTS = ["bg-chart-1", "bg-chart-2", "bg-chart-3", "bg-chart-4", "bg-chart-5", "bg-chart-6"]

function Ratio({ value, min = 4.5 }: { value: number | null; min?: number }) {
  if (value === null) return null
  return (
    <span className={cn("text-2xs tabular", value >= min ? "opacity-80" : "font-semibold underline")}>{value}:1</span>
  )
}

function Palette({ mode, t }: { mode: "light" | "dark"; t: TokenMap }) {
  return (
    <div className={cn(mode, "flex flex-col gap-5 rounded-lg border bg-background p-4 text-foreground sm:p-5")}>
      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {mode === "light" ? "Light · Claude Amber" : "Dark · OSV"}
      </p>

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {NEUTRALS.map((n) => (
          <div key={n.name} className="flex flex-col gap-1.5">
            <span className={cn("h-10 rounded-md border", n.className)} />
            <span className="truncate text-2xs text-foreground">{n.name}</span>
            <span className="-mt-1 text-2xs text-muted-foreground tabular">{t[n.name]}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {HUES.map(({ tone: h, use }) => (
          <div key={h} className="overflow-hidden rounded-md border bg-card">
            <div className={cn("flex items-center justify-between px-3 py-2", tone[h].solid)}>
              <span className="text-sm font-medium">Aa</span>
              <Ratio value={contrast(t[h], t[`${h}-foreground`])} />
            </div>
            <div className={cn("flex items-center justify-between px-3 py-2", tone[h].soft)}>
              <span className="text-sm font-medium">Aa</span>
              <Ratio value={contrast(t[`${h}-soft`], t[`${h}-fg`])} />
            </div>
            <div className="px-3 py-2">
              <p className="text-xs font-medium text-foreground">{h}</p>
              <p className="truncate text-2xs text-muted-foreground">{use}</p>
              <p className="text-2xs text-muted-foreground tabular">
                {t[h]} · {t[`${h}-fg`]}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2">
        {QUIET.map((q) => (
          <div key={q.name} className="flex flex-col gap-1.5">
            <span className={cn("flex h-10 items-center justify-between rounded-md px-3", q.className)}>
              <span className="text-sm font-medium">Aa</span>
              <Ratio value={contrast(t[q.bg], t[q.fg])} />
            </span>
            <span className="text-2xs text-foreground">{q.name}</span>
            <span className="-mt-1 text-2xs text-muted-foreground">{q.use}</span>
          </div>
        ))}
      </div>

      <div>
        <p className="mb-2 text-2xs text-muted-foreground">Chart series 1–6 · coral, teal, ink, gold, violet, green</p>
        <div className="flex gap-1.5">
          {CHARTS.map((c, i) => (
            <span key={c} className="flex flex-1 flex-col gap-1">
              <span className={cn("h-6 rounded-sm", c)} />
              <span className="text-2xs text-muted-foreground tabular">{t[`chart-${i + 1}`]}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

const TYPE = [
  { className: "text-3xl font-medium", spec: "30 / 500", use: "Stat number" },
  { className: "font-heading text-2xl font-bold", spec: "24 / 700", use: "Login heading (serif)" },
  { className: "text-xl font-medium", spec: "20 / 500", use: "Dialog title, KPI value" },
  { className: "font-heading text-lg font-bold", spec: "18 / 700", use: "Page and card titles (serif)" },
  { className: "text-base font-medium", spec: "16 / 500", use: "List primary, column title" },
  { className: "text-sm", spec: "14 / 400", use: "Body, table cells" },
  { className: "text-sm font-medium", spec: "14 / 500", use: "Buttons" },
  { className: "text-sm font-semibold", spec: "14 / 600", use: "Form labels" },
  { className: "text-xs", spec: "12 / 400", use: "Chips, meta, captions" },
  { className: "text-2xs", spec: "11 / 400", use: "Tags, axis labels" },
]

// Light / dark sizes: the scale follows the theme's --radius (16px Claude Amber, 19.2px OSV).
const RADII = [
  { className: "rounded-xs", spec: "4 / 5px", use: "Checkbox" },
  { className: "rounded-sm", spec: "7 / 8px", use: "Tag, event chip" },
  { className: "rounded-md", spec: "11 / 13px", use: "Status chip" },
  { className: "rounded-lg", spec: "16 / 19px", use: "Card, button, input, dialog" },
  { className: "rounded-xl", spec: "21 / 26px", use: "Metric chip" },
  { className: "rounded-2xl", spec: "27 / 32px", use: "Note bubble" },
  { className: "rounded-pill", spec: "pill", use: "Nav item, badge" },
  { className: "rounded-full", spec: "50%", use: "Avatar, icon button" },
]

const SHADOWS = [
  { className: "shadow-card", name: "card" },
  { className: "shadow-popover", name: "popover" },
  { className: "shadow-dialog", name: "dialog" },
  { className: "shadow-sidebar", name: "sidebar" },
]

const SPACING = [
  { className: "w-1", px: 4 },
  { className: "w-2", px: 8 },
  { className: "w-3", px: 12 },
  { className: "w-4", px: 16 },
  { className: "w-5", px: 20 },
  { className: "w-6", px: 24, use: "Grid gutter, card gap" },
  { className: "w-7.5", px: 30, use: "Card padding" },
  { className: "w-16", px: 64, use: "Top bar height" },
]

export function FoundationsSection() {
  const tokens = readTokens()
  return (
    <Section
      id="foundations"
      title="Foundations"
      description="Colour tokens in both themes with live contrast ratios read from globals.css. Every text pair, including muted grey, is at least 4.5:1."
    >
      <Group label="Colour" className="grid w-full gap-4 lg:grid-cols-2">
        <Palette mode="light" t={tokens.light} />
        <Palette mode="dark" t={tokens.dark} />
      </Group>

      <div className="grid gap-8 lg:grid-cols-2">
        <Group label="Type scale · Outfit (light) or DM Sans (dark), serif titles" className="flex-col items-stretch gap-2">
          {TYPE.map((row) => (
            <div key={row.spec + row.use} className="flex items-baseline gap-4 border-b pb-2 last:border-0">
              <span className="w-16 shrink-0 text-2xs text-muted-foreground tabular">{row.spec}</span>
              <span className={cn("min-w-0 flex-1 truncate text-foreground", row.className)}>{row.use}</span>
            </div>
          ))}
        </Group>

        <div className="flex flex-col gap-8">
          <Group label="Radius" className="grid w-full grid-cols-4 gap-3">
            {RADII.map((r) => (
              <div key={r.className} className="flex flex-col gap-1.5">
                <span className={cn("h-12 border-2 border-brand bg-primary-soft", r.className)} />
                <span className="text-2xs text-foreground">{r.spec}</span>
                <span className="-mt-1 truncate text-2xs text-muted-foreground">{r.use}</span>
              </div>
            ))}
          </Group>

          <Group label="Elevation" className="grid w-full grid-cols-2 gap-4 sm:grid-cols-4">
            {SHADOWS.map((s) => (
              <div key={s.name} className={cn("flex h-16 items-end rounded-lg bg-card p-3 text-xs text-muted-foreground", s.className)}>
                {s.name}
              </div>
            ))}
          </Group>

          <Group label="Spacing" className="flex-col items-stretch gap-1.5">
            {SPACING.map((s) => (
              <div key={s.px} className="flex items-center gap-3">
                <span className="w-8 text-2xs text-muted-foreground tabular">{s.px}</span>
                <span className={cn("h-3 rounded-xs bg-brand", s.className)} />
                {s.use && <span className="text-2xs text-muted-foreground">{s.use}</span>}
              </div>
            ))}
          </Group>
        </div>
      </div>
    </Section>
  )
}
