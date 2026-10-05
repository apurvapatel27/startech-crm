import { createCn } from "cn/config"

// Teach the class merger about the custom tokens in globals.css so that,
// e.g., `shadow-card` and `shadow-popover` override each other correctly.
export const cn = createCn({
  extend: {
    classGroups: {
      "font-size": [{ text: ["2xs"] }],
      shadow: [{ shadow: ["card", "popover", "dialog", "sidebar"] }],
      rounded: [{ rounded: ["pill"] }],
    },
  },
})
