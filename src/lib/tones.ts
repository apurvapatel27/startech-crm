// Colour tones shared by buttons, badges, icon buttons, alerts and stage chips.
// Class names are written out in full so Tailwind can find them.

export const TONES = [
  "primary",
  "secondary",
  "success",
  "warning",
  "destructive",
  "info",
  "teal",
  "indigo",
  "orange",
  "neutral",
] as const

export type Tone = (typeof TONES)[number]

type ToneClasses = {
  /** Solid fill with contrast-safe text. */
  solid: string
  /** Tinted background with readable text (DESIGN.md §7, ≥4.5:1). */
  soft: string
  /** Transparent with a 50% border. */
  outline: string
  /** Text only, tint on hover. */
  ghost: string
  /** Readable coloured text on cards. */
  text: string
  /** Small marker dot / bar / icon colour. */
  dot: string
  /** 3px left border for timeline events. */
  edge: string
}

export const tone: Record<Tone, ToneClasses> = {
  primary: {
    solid: "bg-primary text-primary-foreground",
    soft: "bg-primary-soft text-primary-fg",
    outline: "border-primary/50 text-primary-fg hover:bg-primary-soft",
    ghost: "text-primary-fg hover:bg-primary-soft",
    text: "text-primary-fg",
    dot: "bg-brand",
    edge: "border-l-brand",
  },
  secondary: {
    solid: "bg-secondary text-secondary-foreground",
    soft: "bg-secondary-soft text-secondary-fg",
    outline: "border-secondary/50 text-secondary-fg hover:bg-secondary-soft",
    ghost: "text-secondary-fg hover:bg-secondary-soft",
    text: "text-secondary-fg",
    dot: "bg-secondary",
    edge: "border-l-secondary",
  },
  success: {
    solid: "bg-success text-success-foreground",
    soft: "bg-success-soft text-success-fg",
    outline: "border-success/50 text-success-fg hover:bg-success-soft",
    ghost: "text-success-fg hover:bg-success-soft",
    text: "text-success-fg",
    dot: "bg-success",
    edge: "border-l-success",
  },
  warning: {
    solid: "bg-warning text-warning-foreground",
    soft: "bg-warning-soft text-warning-fg",
    outline: "border-warning/60 text-warning-fg hover:bg-warning-soft",
    ghost: "text-warning-fg hover:bg-warning-soft",
    text: "text-warning-fg",
    dot: "bg-warning",
    edge: "border-l-warning",
  },
  destructive: {
    solid: "bg-destructive text-destructive-foreground",
    soft: "bg-destructive-soft text-destructive-fg",
    outline: "border-destructive/50 text-destructive-fg hover:bg-destructive-soft",
    ghost: "text-destructive-fg hover:bg-destructive-soft",
    text: "text-destructive-fg",
    dot: "bg-destructive",
    edge: "border-l-destructive",
  },
  info: {
    solid: "bg-info text-info-foreground",
    soft: "bg-info-soft text-info-fg",
    outline: "border-info/50 text-info-fg hover:bg-info-soft",
    ghost: "text-info-fg hover:bg-info-soft",
    text: "text-info-fg",
    dot: "bg-info",
    edge: "border-l-info",
  },
  teal: {
    solid: "bg-teal text-teal-foreground",
    soft: "bg-teal-soft text-teal-fg",
    outline: "border-teal/50 text-teal-fg hover:bg-teal-soft",
    ghost: "text-teal-fg hover:bg-teal-soft",
    text: "text-teal-fg",
    dot: "bg-teal",
    edge: "border-l-teal",
  },
  indigo: {
    solid: "bg-indigo text-indigo-foreground",
    soft: "bg-indigo-soft text-indigo-fg",
    outline: "border-indigo/50 text-indigo-fg hover:bg-indigo-soft",
    ghost: "text-indigo-fg hover:bg-indigo-soft",
    text: "text-indigo-fg",
    dot: "bg-indigo",
    edge: "border-l-indigo",
  },
  orange: {
    solid: "bg-orange text-orange-foreground",
    soft: "bg-orange-soft text-orange-fg",
    outline: "border-orange/50 text-orange-fg hover:bg-orange-soft",
    ghost: "text-orange-fg hover:bg-orange-soft",
    text: "text-orange-fg",
    dot: "bg-orange",
    edge: "border-l-orange",
  },
  neutral: {
    solid: "bg-muted text-foreground",
    soft: "bg-muted text-foreground",
    outline: "border-input text-foreground hover:bg-accent",
    ghost: "text-muted-foreground hover:bg-accent hover:text-foreground",
    text: "text-muted-foreground",
    dot: "bg-muted-foreground",
    edge: "border-l-muted-foreground",
  },
}
