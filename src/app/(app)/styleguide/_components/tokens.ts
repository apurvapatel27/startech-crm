import { readFileSync } from "node:fs"
import path from "node:path"

// Reads the colour tokens straight from globals.css so the styleguide always shows
// the real values (and their contrast ratios) instead of a copy that can drift.

export type TokenMap = Record<string, string>

function block(css: string, selector: string): TokenMap {
  const start = css.indexOf(`${selector} {`)
  if (start < 0) return {}
  const body = css.slice(start, css.indexOf("\n}", start))
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map((m) => [m[1]!, m[2]!.toLowerCase()]))
}

export function readTokens(): { light: TokenMap; dark: TokenMap } {
  const css = readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8")
  const light = block(css, ":root, .light")
  return { light, dark: { ...light, ...block(css, ".dark") } }
}

const channel = (c: number) => {
  const s = c / 255
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}
const luminance = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
}

export function contrast(a?: string, b?: string) {
  if (!a || !b) return null
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number]
  return Math.round(((x + 0.05) / (y + 0.05)) * 10) / 10
}
