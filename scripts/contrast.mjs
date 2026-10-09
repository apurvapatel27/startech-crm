// Verifies WCAG contrast of the colour tokens in src/app/globals.css, in light and dark mode.
// Run: npm run check:contrast   (exits 1 if any pair fails)
import { readFileSync } from "node:fs";

const hex = (h) => {
  h = h.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
};
const lum = (c) => {
  const [r, g, b] = c.map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const ratio = (a, b) => {
  const [x, y] = [lum(hex(a)), lum(hex(b))].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
const block = (selector) => {
  const start = css.indexOf(`${selector} {`);
  const body = css.slice(start, css.indexOf("\n}", start));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map((m) => [m[1], m[2]]));
};
const light = block(":root, .light");
const themes = { light, dark: { ...light, ...block(".dark") } };

const AA = 4.5;
const hues = ["primary", "secondary", "success", "warning", "destructive", "info", "teal", "indigo", "sky"];
const pairs = [
  ["foreground", "background", AA],
  ["foreground", "card", AA],
  ["foreground", "popover", AA],
  ["foreground", "muted", AA],
  ["primary-fg", "accent", AA],
  ["muted-foreground", "card", AA],
  ["muted-foreground", "background", AA],
  ["muted-foreground", "muted", AA],
  ["primary-fg", "background", AA],
  ["accent-foreground", "accent", AA],
  // Top bar, sidebar (active pill and hover) and white text on the brand pattern.
  ["topbar-foreground", "topbar", AA],
  ["sidebar-foreground", "sidebar", AA],
  ["sidebar-primary-foreground", "sidebar-primary", AA],
  ["sidebar-accent-foreground", "sidebar-accent", AA],
  ["#ffffff", "pattern-from", AA],
  ["#ffffff", "pattern-to", AA],
  ...hues.flatMap((h) => [
    [`${h}-foreground`, h, AA],
    [`${h}-fg`, `${h}-soft`, AA],
    [`${h}-fg`, "card", AA],
    [`${h}-fg`, "background", AA],
  ]),
  ["slate-fg", "slate-soft", AA],
  ["slate-fg", "card", AA],
  ["mauve-fg", "mauve-soft", AA],
  ["mauve-fg", "card", AA],
  ["stone-fg", "card", AA],
  ["stone-fg", "background", AA],
];

let failed = 0;
for (const [name, t] of Object.entries(themes)) {
  for (const [fg, bg, min] of pairs) {
    const a = fg.startsWith("#") ? fg : t[fg];
    const b = bg.startsWith("#") ? bg : t[bg];
    if (!a || !b) {
      console.log(`✗ ${name}: missing token ${!a ? fg : bg}`);
      failed++;
      continue;
    }
    const r = ratio(a, b);
    if (r < min) failed++;
    if (r < min || process.argv.includes("--all")) {
      console.log(`${r < min ? "✗" : "✓"} ${name.padEnd(5)} ${fg} on ${bg}: ${r.toFixed(2)} (min ${min})`);
    }
  }
}
console.log(failed ? `\n${failed} pair(s) below target.` : `All ${pairs.length * 2} pairs pass.`);
process.exit(failed ? 1 : 0);
