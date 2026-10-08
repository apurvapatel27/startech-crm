import { Avatar, AvatarBadge, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { initials } from "@/lib/format"
import { profileImageUrl } from "@/lib/profile-images"
import { tone, type Tone } from "@/lib/tones"
import { cn } from "@/lib/utils"

const AVATAR_TONES: Tone[] = ["primary", "secondary", "success", "warning", "info", "teal", "indigo", "sky", "destructive"]

/** Stable tone for a name, so a person keeps the same colour everywhere. */
export function toneForName(name: string): Tone {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0
  return AVATAR_TONES[hash % AVATAR_TONES.length]!
}

type InitialsAvatarProps = {
  name: string
  /** Profile photo URL. Initials show while it loads, when it fails, or when there is none. */
  src?: string | null
  size?: "xs" | "sm" | "default" | "lg" | "xl"
  online?: boolean
  className?: string
}

export function InitialsAvatar({ name, src, size = "default", online, className }: InitialsAvatarProps) {
  return (
    <Avatar size={size} className={className}>
      {src && <AvatarImage src={src} alt="" />}
      <AvatarFallback className={tone[toneForName(name)].soft}>{initials(name)}</AvatarFallback>
      {online && <AvatarBadge />}
    </Avatar>
  )
}

/** A user's photo (or initials) followed by their name, for owner and history lines. */
export function Person({
  name,
  avatarPath,
  size = "xs",
  className,
}: {
  name: string
  /** profiles.avatar_path */
  avatarPath?: string | null
  size?: "xs" | "sm"
  className?: string
}) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5 align-middle", className)}>
      <InitialsAvatar name={name} src={profileImageUrl(avatarPath)} size={size} />
      <span className="truncate">{name}</span>
    </span>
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
