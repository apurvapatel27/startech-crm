"use client"

import * as React from "react"

import { THEME_EVENT, THEME_STORAGE_KEY } from "./constants"

export type Theme = "light" | "dark" | "system"

type ThemeContextValue = {
  theme: Theme
  resolvedTheme: "light" | "dark"
  setTheme: (theme: Theme) => void
}

const ThemeContext = React.createContext<ThemeContextValue | null>(null)

const subscribe = (onChange: () => void) => {
  const media = window.matchMedia("(prefers-color-scheme: dark)")
  media.addEventListener("change", onChange)
  window.addEventListener("storage", onChange)
  window.addEventListener(THEME_EVENT, onChange)
  return () => {
    media.removeEventListener("change", onChange)
    window.removeEventListener("storage", onChange)
    window.removeEventListener(THEME_EVENT, onChange)
  }
}

const getStoredTheme = (): Theme => {
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
  return stored === "light" || stored === "dark" ? stored : "system"
}
const getSystemDark = () => window.matchMedia("(prefers-color-scheme: dark)").matches

// The inline script in <head> (theme-script.tsx) applies the class before first paint.
// This provider reads the same sources through useSyncExternalStore, so server and
// first client render agree ("system") and React updates right after hydration.
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = React.useSyncExternalStore(subscribe, getStoredTheme, () => "system" as Theme)
  const systemDark = React.useSyncExternalStore(subscribe, getSystemDark, () => false)
  const resolvedTheme = theme === "system" ? (systemDark ? "dark" : "light") : theme

  const setTheme = React.useCallback((next: Theme) => {
    if (next === "system") window.localStorage.removeItem(THEME_STORAGE_KEY)
    else window.localStorage.setItem(THEME_STORAGE_KEY, next)
    const dark = next === "dark" || (next === "system" && getSystemDark())
    document.documentElement.classList.toggle("dark", dark)
    window.dispatchEvent(new Event(THEME_EVENT))
  }, [])

  // Keep the class in sync when the OS preference or another tab changes the theme.
  React.useEffect(() => {
    return subscribe(() => {
      const stored = getStoredTheme()
      const dark = stored === "dark" || (stored === "system" && getSystemDark())
      document.documentElement.classList.toggle("dark", dark)
    })
  }, [])

  const value = React.useMemo(() => ({ theme, resolvedTheme, setTheme }), [theme, resolvedTheme, setTheme])

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const context = React.useContext(ThemeContext)
  if (!context) throw new Error("useTheme must be used inside <ThemeProvider>")
  return context
}
