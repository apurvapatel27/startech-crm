"use client"

import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react"

import { useTheme, type Theme } from "@/components/theme/theme-provider"
import { Button, type ButtonProps } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

const CHOICES = [
  { value: "light", label: "Light", Icon: SunIcon },
  { value: "dark", label: "Dark", Icon: MoonIcon },
  { value: "system", label: "System", Icon: MonitorIcon },
] as const satisfies { value: Theme; label: string; Icon: unknown }[]

type ThemeChoiceProps = {
  /** Called after the theme changes, e.g. to save it to the user's profile. */
  onThemeChange?: (theme: Theme) => void
}

/** Light, Dark and System as radio items, for the top-bar menu and the phone overflow menu. */
export function ThemeMenuItems({ onThemeChange }: ThemeChoiceProps) {
  const { theme, setTheme } = useTheme()
  return (
    <>
      <DropdownMenuLabel>Theme</DropdownMenuLabel>
      <DropdownMenuRadioGroup
        value={theme}
        onValueChange={(value) => {
          setTheme(value as Theme)
          onThemeChange?.(value as Theme)
        }}
      >
        {CHOICES.map(({ value, label, Icon }) => (
          <DropdownMenuRadioItem key={value} value={value} data-testid={`theme-${value}`}>
            <Icon />
            {label}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </>
  )
}

// The icon switches with the `dark:` variant instead of React state, so the first paint is
// right before hydration and there is no mismatch.
export function ThemeToggle({ onThemeChange, className, ...props }: ButtonProps & ThemeChoiceProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className={className} aria-label="Theme" data-testid="theme-toggle" {...props}>
          <SunIcon className="size-5 dark:hidden" strokeWidth={1.5} />
          <MoonIcon className="hidden size-5 dark:block" strokeWidth={1.5} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <ThemeMenuItems onThemeChange={onThemeChange} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
