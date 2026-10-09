import type { Metadata, Viewport } from "next"
import { DM_Sans, Geist_Mono, Outfit, Roboto_Mono } from "next/font/google"

import "./globals.css"
import { ThemeProvider } from "@/components/theme/theme-provider"
import { ThemeScript } from "@/components/theme/theme-script"
import { TooltipProvider } from "@/components/ui/tooltip"
import { Toaster } from "@/components/ui/sonner"

// Each theme brings its own fonts (DESIGN.md §6): Outfit and Geist Mono for light (Claude Amber),
// DM Sans and Roboto Mono for dark (OSV). Mono is rare, so it isn't preloaded.
const outfit = Outfit({ variable: "--font-outfit", subsets: ["latin"], display: "swap" })
const dmSans = DM_Sans({ variable: "--font-dm-sans", subsets: ["latin"], display: "swap" })
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], display: "swap", preload: false })
const robotoMono = Roboto_Mono({ variable: "--font-roboto-mono", subsets: ["latin"], display: "swap", preload: false })

export const metadata: Metadata = {
  title: {
    default: "StarTech Career CRM",
    template: "%s · StarTech Career CRM",
  },
  description: "Lead, call and enrollment tracking for StarTech Career.",
}

// Matches the top bar in each theme.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f4ee" },
    { media: "(prefers-color-scheme: dark)", color: "#101013" },
  ],
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${outfit.variable} ${dmSans.variable} ${geistMono.variable} ${robotoMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <ThemeScript />
      </head>
      <body className="min-h-dvh">
        <ThemeProvider>
          <TooltipProvider delayDuration={300}>
            {children}
            <Toaster />
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
