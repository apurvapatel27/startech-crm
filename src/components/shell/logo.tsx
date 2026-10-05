import Link from "next/link"

import { cn } from "@/lib/utils"

// StarTech Career mark: a four-point star inside a rounded square. Drawn for this project;
// it inherits currentColor so it works on the blue top bar and on white surfaces.
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8 shrink-0", className)}>
      <rect x="1.5" y="1.5" width="29" height="29" rx="9" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <path
        d="M16 6.5c.9 4.6 3.9 7.6 8.5 8.5v2c-4.6.9-7.6 3.9-8.5 8.5h-2c-.9-4.6-3.9-7.6-8.5-8.5v-2c4.6-.9 7.6-3.9 8.5-8.5h2Z"
        transform="translate(1 0)"
        fill="currentColor"
      />
    </svg>
  )
}

export function Logo({ className, href = "/calls" }: { className?: string; href?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-2.5 rounded-md text-lg leading-none whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-current/50",
        className,
      )}
    >
      <LogoMark />
      <span>
        <span className="font-medium">StarTech</span> <span className="font-bold">Career</span>
      </span>
    </Link>
  )
}
