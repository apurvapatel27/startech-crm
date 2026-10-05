import { Avatar, AvatarBadge, AvatarFallback } from "@/components/ui/avatar"
import { initials } from "@/lib/format"
import { tone, type Tone } from "@/lib/tones"
import { cn } from "@/lib/utils"

const AVATAR_TONES: Tone[] = ["primary", "secondary", "success", "warning", "info", "teal", "indigo", "orange", "destructive"]

/** Stable tone for a name, so a person keeps the same colour everywhere. */
export function toneForName(name: string): Tone {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0
  return AVATAR_TONES[hash % AVATAR_TONES.length]!
}

type InitialsAvatarProps = {
  name: string
  size?: "sm" | "default" | "lg" | "xl"
  online?: boolean
  className?: string
}

export function InitialsAvatar({ name, size = "default", online, className }: InitialsAvatarProps) {
  return (
    <Avatar size={size} className={className}>
      <AvatarFallback className={tone[toneForName(name)].soft}>{initials(name)}</AvatarFallback>
      {online && <AvatarBadge />}
    </Avatar>
  )
}

export function AvatarStack({ names, max = 4, className }: { names: string[]; max?: number; className?: string }) {
  const shown = names.slice(0, max)
  const extra = names.length - shown.length
  return (
    <div className={cn("flex -space-x-2", className)}>
      {shown.map((n) => (
        <InitialsAvatar key={n} name={n} size="sm" className="ring-2 ring-card" />
      ))}
      {extra > 0 && (
        <span className="z-10 flex size-8 items-center justify-center rounded-full bg-muted text-xs text-muted-foreground ring-2 ring-card">
          +{extra}
        </span>
      )}
    </div>
  )
}
