import { ExternalLinkIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

// LinkedIn's own blue. #0a66c2 on white is 5.7:1; the lighter #70b5f9 is LinkedIn's dark-mode blue.
const BRAND = "text-[#0a66c2] dark:text-[#70b5f9]"

/** The LinkedIn "in" mark. Lucide has no brand icons. */
export function LinkedInIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={cn("size-4 shrink-0", className)}>
      <path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.36V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13ZM7.12 20.45H3.56V9h3.56v11.45ZM22.23 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0h.01Z" />
    </svg>
  )
}

/** Small icon link for tables and rows. Greyed out, with "No profile", when there is no URL. */
export function LinkedInLink({ url, name, className }: { url: string | null | undefined; name: string; className?: string }) {
  if (!url) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            role="img"
            tabIndex={0}
            aria-label={`No LinkedIn profile for ${name}`}
            data-testid="linkedin-none"
            className={cn("inline-flex size-8 items-center justify-center rounded-md text-muted-foreground/50 outline-none focus-visible:ring-2 focus-visible:ring-ring/40", className)}
          >
            <LinkedInIcon />
          </span>
        </TooltipTrigger>
        <TooltipContent>No profile</TooltipContent>
      </Tooltip>
    )
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open ${name}'s LinkedIn profile`}
          data-testid="linkedin-link"
          className={cn(
            "inline-flex size-8 items-center justify-center rounded-md outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/40",
            BRAND,
            className,
          )}
        >
          <LinkedInIcon />
        </a>
      </TooltipTrigger>
      <TooltipContent>Open LinkedIn profile</TooltipContent>
    </Tooltip>
  )
}

/** The big "View LinkedIn" button for the lead drawer and call cards. Disabled when there is no URL. */
export function ViewLinkedInButton({
  url,
  size = "default",
  className,
}: {
  url: string | null | undefined
  size?: "default" | "sm"
  className?: string
}) {
  const label = url ? "View LinkedIn" : "No LinkedIn"
  if (!url) {
    return (
      <Button size={size} variant="soft" tone="neutral" disabled className={className} data-testid="view-linkedin-none" aria-label={label}>
        <LinkedInIcon /> {label}
      </Button>
    )
  }
  return (
    <Button
      asChild
      size={size}
      className={cn("bg-[#0a66c2] text-white hover:bg-[#004182] focus-visible:ring-[#0a66c2]/40 dark:bg-[#0a66c2] dark:hover:bg-[#004182]", className)}
    >
      <a href={url} target="_blank" rel="noopener noreferrer" data-testid="view-linkedin" aria-label={label}>
        <LinkedInIcon /> {label}
        <ExternalLinkIcon className="opacity-80" />
      </a>
    </Button>
  )
}
