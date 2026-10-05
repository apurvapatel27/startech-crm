"use client"

import { MoonIcon, SunIcon } from "lucide-react"

import { useTheme } from "@/components/theme/theme-provider"
import { Button, type ButtonProps } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

// Icons switch with the `dark:` variant instead of React state, so the first paint
// is right before hydration and there is no mismatch.
export function ThemeToggle({ className, ...props }: ButtonProps) {
  const { setTheme } = useTheme()

  const toggle = () => {
    const dark = document.documentElement.classList.contains("dark")
    setTheme(dark ? "light" : "dark")
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" onClick={toggle} className={className} {...props}>
          <MoonIcon className="size-5 dark:hidden" strokeWidth={1.5} />
          <SunIcon className="hidden size-5 dark:block" strokeWidth={1.5} />
          <span className="sr-only">Toggle dark mode</span>
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        <span className="dark:hidden">Dark mode</span>
        <span className="hidden dark:inline">Light mode</span>
      </TooltipContent>
    </Tooltip>
  )
}
