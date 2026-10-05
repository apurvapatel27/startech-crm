import Link from "next/link"

import { cn } from "@/lib/utils"

// StarTech star: an outlined five-point star with a coral "S" through it, redrawn as SVG from the
// startechcareer.com logo. The outline uses currentColor (navy on light surfaces, white on the
// navy top bar); the S is always brand coral.
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={cn("size-9 shrink-0", className)}>
      <g fill="none" strokeWidth="5.2" strokeMiterlimit="4">
        <path d="M25.13 25.5 32 4.5l6.87 21M20.22 40.5 14.5 58 32 45.5 49.5 58 46.9 50" stroke="currentColor" />
        <path d="M36.6 22.9H63l-6.6 5.2H38.4Z" fill="currentColor" stroke="none" />
        <path d="M1 22.9h35.6l1.8 5.2H22.5L19.4 37Z" fill="var(--color-brand)" stroke="none" />
        <path
          d="M23 25.6c-3.4 0-4.4 2.2-4.4 5.4 0 3.4 2 5.5 5.6 5.5H39c2.4 0 3.9 1.4 4.6 3.6L49.5 58"
          stroke="var(--color-brand)"
        />
      </g>
    </svg>
  )
}

// Wordmark follows the official logo: "STAR" in coral, "TECH" in the surface colour,
// with a small letter-spaced "CAREER" line underneath.
export function Logo({ className, href = "/calls" }: { className?: string; href?: string }) {
  return (
    <Link
      href={href}
      aria-label="StarTech Career"
      className={cn(
        "inline-flex items-center gap-2 rounded-md leading-none whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-current/50",
        className,
      )}
    >
      <LogoMark />
      <span className="flex flex-col items-end">
        <span className="text-xl font-bold tracking-tight">
          <span className="text-brand">STAR</span>TECH
        </span>
        <span className="mt-0.5 text-[9px] font-semibold tracking-[0.3em] text-brand">CAREER</span>
      </span>
    </Link>
  )
}
