import { createCn } from "cn/config"

// Teach the class merger about the custom tokens in globals.css so that,
// e.g., `shadow-card` and `shadow-popover` override each other correctly.
export const cn = createCn({
  extend: {
    classGroups: {
      "font-size": [{ text: ["2xs", "page-title", "card-title", "display"] }],
      shadow: [{ shadow: ["card", "popover", "dialog", "sidebar", "glow-primary", "glow-nav"] }],
      rounded: [{ rounded: ["pill"] }],
    },
  },
})

/** The docked Zoom phone, and toasts (its Copy number), stay usable while a dialog or drawer is open. */
export const insideZoomPhone = (e: Event) => e.target instanceof Element && !!e.target.closest("[data-zoom-phone], [data-sonner-toaster]")
