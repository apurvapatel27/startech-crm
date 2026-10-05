# StarTech Career CRM: Design System

Design direction: the MaterialPro React admin template (Campaign dashboard and related app pages)
for **layout and components**, themed with the **StarTech brand from startechcareer.com**
(colours, fonts, logo, button shape). No MaterialPro logo, name, copy, avatars or illustrations are
reused. Where this document gives MaterialPro measurements for colour, type or radius, §0 wins.

All values below were measured from the live reference with Playwright (computed styles), not
estimated from screenshots, unless marked *(est.)*.

Reference captures in [/reference](reference/):

| File | Used for |
|---|---|
| `campaign-desktop.png`, `campaign-mobile.png` | Main reference: dashboard layout, KPI row, lists, charts |
| `campaign-desktop-dark.png`, `campaign-mobile-dark.png` | Dark mode |
| `page-apps_kanban*.png` | Pipeline board |
| `page-apps_contacts*.png` | Lead detail (label/value layout, list + detail) |
| `page-react-tables_row-selection*.png`, `page-tables_enhanced.png`, `page-apps_tickets.png` | All leads table |
| `page-forms_form-wizard.png`, `page-forms_form-layouts.png` | Import wizard, form fields |
| `page-pages_account-settings.png` | Settings (icon tabs + form cards) |
| `page-auth_auth1_login.png`, `page-auth_auth2_login.png` | Login |
| `page-forms_form-elements_button.png`, `page-ui-components_*.png`, `dialog-open.png` | Buttons, tabs, chips, alerts, dialog |

---

## 0. Brand theme (startechcareer.com)

Measured from the live site with Playwright (computed styles). Captures and the official logo are in
[/reference/startech](reference/startech/).

| Role | Value | Where on the site | In the CRM |
|---|---|---|---|
| Coral | `#F9744B` | CTA buttons, active nav underline, highlights, icon tiles | `--brand` / `--primary`: buttons, active sidebar pill, focus borders, progress, "New" stage, chart series 1 |
| Deep teal | `#124D54` | headings, chips, "Have Chat" button | `--secondary`: secondary buttons, "Proposal sent" stage |
| Navy | `#102937` | logo, dark buttons, footer | `--navy` / `--topbar`: top bar, sidebar banner, text on coral |
| Text | `#1A1A1A` / `#666666` | body / secondary | `--foreground` / `--muted-foreground` |
| Canvas | white with a faint grid, `#F8FAFC` tints | page background | `--background #F4F6F7` (cards need a canvas to sit on) |
| Chart palette | coral, `#2A9D8F`, `#264653`, `#E9C46A` | site chart variables | chart series 1–4, then violet and green |

Decisions (approved):
- **Top bar: navy** `#102937` with white icons, keeping MaterialPro's strong coloured bar.
- **Coral buttons use navy text** (5.5:1). White on coral is only 2.75:1, so the site's white CTA text
  is not copied. Coral text on white uses the deeper `--primary-fg #B4421C` (5.6:1).
- **Fonts:** Roboto for all UI text; the site's serif stack (`ui-serif, Georgia, Cambria…`, 700) for
  page titles and card titles only.
- **Shape:** buttons, cards, inputs and dialogs use a 12px radius as on the site; nav items, badges and
  chips stay pills; icon buttons, FABs and avatars stay round.
- **Shadows:** Tailwind-style, as on the site: hairline navy-tinted ring plus a soft drop.
- **Logo:** the official star (navy outline, coral "S") redrawn as SVG so the outline can turn white on
  the navy bar; wordmark "STARTECH" (STAR coral) with a letter-spaced "CAREER" line.
- **Dark mode:** shades of the brand navy (canvas `#08141B`, cards `#0E212B`); coral stays coral.

---

## 1. Personality in one paragraph

Bright, friendly, airy. A **solid navy top bar**, a **white sidebar with pill-shaped nav items** (the
active one coral), and a **light grey canvas** with white cards that have hairline borders, soft
shadows and 12px corners. Colour is mostly used as **soft tints** with darker same-hue text. Coral
is the action colour; deep teal and navy are the supporting brand colours. Type is **Roboto**, with
**bold serif page and card titles** borrowed from startechcareer.com.

---

## 2. Layout

```
┌──────────────────────────────────────────────────────────────────────────┐
│ TOP BAR 64px, solid navy, full width                                     │
│ [logo 256px] [≡] [search] ...                 [theme] [bell•] [avatar]   │
├────────────┬─────────────────────────────────────────────────────────────┤
│ SIDEBAR    │  PAGE HEADER: Title 18/500       mini-stat ▂▅▇  mini-stat   │
│ 256px      │  Breadcrumb  Home > Page                                     │
│ white      │ ┌─────────────────────────────────────────────────────────┐ │
│ profile    │ │ CARD (white, r10, 30px padding)                          │ │
│ banner     │ └─────────────────────────────────────────────────────────┘ │
│ SECTION    │ ┌──────────────────────────────┐ ┌────────────────────────┐ │
│ ◯ Item     │ │ 8/12 col card                │ │ 4/12 col card          │ │
│ ⬭ Active   │ └──────────────────────────────┘ └────────────────────────┘ │
└────────────┴─────────────────────────────────────────────────────────────┘
```

| Element | Value |
|---|---|
| Top bar | 64px tall, `bg: navy (#102937)`, no shadow, white 20px icons, full width above the sidebar |
| Logo zone | 256px wide, left of the top bar, star mark (white outline, coral S) + STARTECH wordmark on navy |
| Sidebar | 256px fixed, white surface, shadow `1px 0 20px rgba(0,0,0,.08)`; nav list is 224px wide with 16px side margins |
| Sidebar profile banner | 256 × ~143px image banner with 50px avatar, name in white on a dark translucent strip, dropdown caret. **We replace the mountain illustration** with a navy → teal gradient, a soft coral glow and the site's faint grid. |
| Content container | Boxed: `max-width: 1200px`, `padding: 0 24px`, centred in the space right of the sidebar |
| Page header | Title 18/500 + breadcrumb 14px (muted parent, `›` chevron, current page in body text). Right side: two **mini-stats** (12px muted label, 18px coloured value, small bar sparkline). Height ~70px; 24px gap below |
| Grid | 12 columns, **24px gutter** (MUI `spacing=3`). Typical splits: 12, 8+4, 6+6, 3+3+3+3 |
| Vertical rhythm | 24px between cards |
| Footer | None |

Breakpoints (MUI defaults, mirrored in Tailwind):

| Name | Min width | Behaviour |
|---|---|---|
| `sm` | 600px | 2-col grids allowed |
| `md` | 900px | |
| `lg` | 1200px | **Sidebar becomes permanent** (below this it's an off-canvas drawer) |
| `xl` | 1536px | |

---

## 3. Spacing scale

8px base (MUI), with the card padding of 30px as the one irregular value.

| Token | px | Typical use |
|---|---|---|
| `1` | 4 | icon–text gap in chips |
| `2` | 8 | small gaps, nav item vertical padding |
| `3` | 12 | table cell padding, input horizontal-ish |
| `4` | 16 | list row gaps, card header vertical padding, chat bubble padding |
| `5` | 20 | |
| `6` | 24 | grid gutter, page side padding, column padding (kanban) |
| `card` | 30 | **card content padding** (desktop); 20px below `sm` *(our choice for 390px; reference keeps 30)* |
| `8` | 32 | |
| `10` | 40 | |

---

## 4. Border radius

| Token | Value | Used on |
|---|---|---|
| `radius-sm` | 5px | calendar/timeline event chips |
| `radius-badge` | 8px | status chips in tables ("Active", "Pending") |
| `radius` (base) | **12px** | buttons, cards, inputs, selects, dialogs, popovers, alerts, kanban columns & cards, tab panels (site value; reference was 10px) |
| `radius-chip` | 16px | percentage chips (e.g. "25%") |
| `radius-bubble` | 20px | chat bubbles (one corner 0: `20 0 20 20` outgoing, `0 20 20 20` incoming) |
| `radius-pill` | 9999px | **sidebar nav items**, badges, chips, segmented tabs |
| `full` | 50% | icon buttons, FABs, avatars, count badges |

---

## 5. Shadows

| Token | Value | Used on |
|---|---|---|
| `shadow-card` | `0 3px 4px 0 rgba(0,0,0,.03), 0 0 1px 0 rgba(0,0,0,.10)` | Top-level cards, kanban cards |
| `shadow-popover` | `0 0 2px 0 rgba(145,158,171,.30), 0 12px 24px -4px rgba(145,158,171,.12)` | Dropdowns, popovers, menus, toasts |
| `shadow-dialog` | `0 0 1px 0 rgba(0,0,0,.31), 0 24px 36px -8px rgba(0,0,0,.25)` | Dialogs, drawers |
| `shadow-sidebar` | `1px 0 20px 0 rgba(0,0,0,.08)` | Sidebar |
| `shadow-card` (dark) | `0 0 2px 0 rgba(145,158,171,.30), 0 12px 24px -4px rgba(145,158,171,.02)` | Cards in dark mode |

**Nested cards** (a card inside a card, e.g. the button demo blocks, settings form blocks) use
**no shadow and a 1px `border` (#EBF1F6)** instead.

---

## 6. Typography

**Font:** [Roboto](https://fonts.google.com/specimen/Roboto) (startechcareer.com's body font, served by
`next/font/google`), weights 400, 500, 600, 700. **Titles:** `ui-serif, Georgia, Cambria, "Times New Roman", serif`
at 700, the same stack as the site's headings (no web font download). Numbers use `font-variant-numeric: tabular-nums`
in tables and KPIs *(our addition)*.

| Role | Size / line-height | Weight | Colour | Where seen |
|---|---|---|---|---|
| Body | 14 / 21px | 400 | text | everywhere |
| Page title | 20px serif | 700 | text | "Campaign" |
| Card title (h5) | 18 / 26px serif | 700 | text | "Total Visits", "Browser Stats" |
| Sub-title under card title | 14px | 400 | muted | "Checkout my contacts here" |
| Section title (h6) | 16px | 500 | text | kanban column title, KPI number |
| Big number (h2) | 30 / 36px | 500 | primary / success | "$3,528" |
| Auth heading (h3) | 24 / 28px serif | 700 | text | login "Welcome…" |
| Dialog title | 20px | 500 | text | |
| List primary | 16px | 500 | text | contact name |
| List secondary | 14px | 400 | muted | "you were in video call" |
| Table name cell | 16px | 600 | text | "Sunil Joshi" |
| Table header | 16px | 500 | text | "Users", "Status" |
| Form label | 14 / 24px | **600** | text | above inputs |
| Helper text | 12px | 400 | muted | under inputs |
| Sidebar section label | 12px uppercase | 600 *(est.)* | text | "PERSONAL", "APPS" |
| Button | 14px (sm 12, lg 16) | 500 | — | **no uppercase**, normal tracking |
| Chip / tag | 11–12px | 400 | tinted | status chips, kanban tags |
| Chart axis | 11px *(est.)* | 400 | muted | |

Headings use sentence/title case. No letter-spacing changes anywhere.

---

## 7. Colour roles

### Light

| Role | Token | Hex | Notes |
|---|---|---|---|
| Background (canvas) | `--background` | `#F4F6F7` | light grey with a hint of navy |
| Surface (cards, sidebar) | `--card` | `#FFFFFF` | |
| Border / divider | `--border` | `#E6E9EB` | table rows, card dividers, nested cards |
| Input border | `--input` | `#D4D4D4` | site value |
| Text | `--foreground` | `#1A1A1A` | site body text |
| Muted text | `--muted-foreground` | `#666666` | site secondary text; 5.7:1, so it passes AA |
| Muted surface | `--muted` | `#F1F3F4` | tab panels, disabled fills |
| Hover tint | `--accent` | `#FFF3EE` | coral tint: row and nav hover |
| **Brand coral** | `--brand` / `--primary` | `#F9744B` | fill with navy text `#102937`; coral text uses `--primary-fg #B4421C` |
| Primary tint | `--primary-soft` | `#FFF1EB` | soft buttons, selected rows, bulk bar |
| **Brand teal** | `--secondary` | `#124D54` | white text; tint `#E5F0F1` |
| **Brand navy** | `--navy` / `--topbar` | `#102937` | top bar, sidebar banner |
| Success | `--success` | `#2CD07E` | dark text; tint `#EDFDF2` |
| Warning | `--warning` | `#F6C000` | dark text; tint `#FFFCF0` |
| Danger | `--destructive` | `#DF2451` | white text; tint `#FFF0F4` |
| Info | `--info` | `#725AF2` | violet; "Interested" |
| Indigo | `--indigo` | `#4369ED` | "Consultation booked" |
| Teal-green | `--teal` | `#39B69A` | "Consultation done" |
| Sky | `--sky` | `#2AA3DC` | "Attempting" (replaces the old orange, which clashed with coral) |

### Dark

The **top bar stays navy** in dark mode. Surfaces are shades of the brand navy; fills are unchanged
except teal, which lightens to `#1B6670` so it reads on navy cards.

| Role | Hex |
|---|---|
| Background | `#08141B` |
| Surface (cards, sidebar) | `#0E212B` |
| Popover | `#132A36` |
| Border / divider | `#1D3644` |
| Input border | `#2B4858` |
| Text | `#E9EEF1` |
| Muted text | `#A6B5BE` |
| Primary tint / text | `#3A261F` / `#FF9A76` |

In dark mode, kanban cards and nested cards get a 1px border instead of relying on shadow.

### Contrast tokens (approved)

Decision: every text-on-colour pair is at least **4.5:1** in both themes. `npm run check:contrast`
(`scripts/contrast.mjs`) reads `globals.css` and checks 108 pairs; the styleguide shows the live ratios.

Each hue has four tokens:

| Token | Use |
|---|---|
| `--x` | solid fill (buttons, tags, dots) |
| `--x-foreground` | text on the solid fill |
| `--x-soft` | tint (chips, soft buttons, alerts) |
| `--x-fg` | readable coloured text on the tint, the card and the canvas |

- **Tinted chips**: same tints as the reference, with darker same-hue text (e.g. warning `#886900` on `#FFFCF0`).
- **Solid fills**: teal, red, violet and indigo use white text. Coral, green, yellow and sky use dark
  text (navy on coral). This also applies to the active sidebar pill (coral with navy text).
- `--brand #F9744B` is the exact site coral, used for fills, focus borders, progress bars and chart series 1.
- Muted text `#666666` passes 4.5:1 on cards, canvas and muted surfaces.
- Exit stages use three extra quiet tokens: `slate` (Nurture), `mauve` (Not interested) and `stone`
  (Bad data, dashed outline).

---

## 8. Components

### Buttons: 12px radius, Roboto 500, no uppercase (icon buttons round)

| Variant | Style |
|---|---|
| **Primary (contained)** | `bg primary` (coral), navy text, height 36px |
| Secondary (contained) | `bg secondary` (deep teal), white text; used for "Next" in wizards |
| Destructive (contained) | `bg destructive`, white |
| Success / Warning (contained) | solid colour, white text |
| **Soft** (MUI "text" variant) | tint bg (`primary-soft`, `destructive-soft`…), coloured text, `padding 5px 15px`; **used for Cancel and dialog actions** |
| Outline | transparent, coloured text, `1px` border at 50% alpha of the colour |
| Ghost / link | coloured text, no bg |
| Disabled | `bg primary-soft`, text `rgba(0,0,0,.26)` |
| Sizes | sm: 13px, `4px 10px`, h31 · md: h37 · lg: 15px, `8px 22px`, h42 |
| Icon button | 34px circle, soft tint bg + coloured 18px icon (e.g. red video, blue phone) |
| FAB | 56px (sm 40px) circle, primary (coral), navy icon |
| Hover | contained: colour darkens ~8%; soft/outline: tint deepens. 150ms. |
| Focus | `focus-visible`: 2px ring `primary/40` with 2px offset *(our addition; the reference relies on MUI ripple)* |
| Button group | segmented outline with 1px dividers, rounded ends; selected = solid primary |

### Inputs

| Part | Style |
|---|---|
| Text input / select | height 44px, `padding 12px 14px`, radius 10px, 1px border `#DEE2E6`, transparent bg, 14px text |
| Label | **Above** the field (not floating), 14px **600**, 8px gap |
| Placeholder | muted |
| Focus | border becomes **2px primary**; no outer glow |
| Error | border destructive, helper text destructive 12px |
| Success | border success |
| Disabled | border at 50%, muted text |
| Leading/trailing icon | 18px muted icon inside the field (search, user, mail) |
| Checkbox | 18px, radius 3px, inset 1px `#DEE2E6` border; checked = primary fill + white tick |
| Radio | 18px circle, same treatment |
| Switch | MUI-style track; checked = primary *(design per DESIGN.md)* |
| Textarea | same as input, min-height 120px |
| Section alert inside forms | info tint bar (`info-soft`, info text, 10px radius, icon) as a section header ("Person Info") |

### Cards

- White surface, radius 10, `shadow-card`, **30px padding**.
- Title row: 18/500 title, optional muted 14px subtitle below, optional actions on the right
  (icon buttons, "Add List" pill button).
- Card with header bar variant (tables, settings): header `16px 30px` (or 16px for tables), then a
  1px `border` divider, then content.
- **Segmented KPI card**: one card split into 4 equal cells by 1px vertical dividers; each cell has a
  centred 18/500 label, a small bar sparkline (8 thin rounded bars in one series colour), and a
  bottom strip separated by a 1px divider with the 16/500 number.
- **Stat card**: title, big 30/500 coloured number, muted "10% increased" line, a donut/ring chart
  on the right.

### Tables (TanStack Table, styled like "Row selection table")

- Lives inside a card with a header bar: title left, icon actions right (download = CSV export).
- No vertical lines, no zebra striping. Row divider 1px `border`.
- Header row: 16px/500 text, 12px padding, bottom border.
- Body rows ~66px tall, 12px padding. Person cell = 40px avatar + name (16/600) + muted 14px sub-line.
- Checkbox column first (36px hit area).
- Status = soft chip, radius **8px**, ~12px text, tint bg + coloured text.
- Row hover: `primary-soft` at 50% *(our addition; reference has none)*. Selected row: `primary-soft`.
- Pagination: muted "Rows per page" select + range text + chevron icon buttons, right aligned.

### Badges / chips

| Kind | Style |
|---|---|
| Percentage / metric chip | radius 16, h26, `0 12px`, tint bg + coloured text |
| Status chip | radius 8, h26, tint bg + coloured text |
| Solid tag (kanban) | radius ~6, 11px white text on solid colour, `0 8px` |
| Count badge (nav) | 22px circle, secondary teal, white 10–11px |
| Notification dot | 8px destructive dot with a pulsing ring ("heartbit") |

### Tabs

- Text tabs, height 48px, `padding 12px 16px`, 14px, capitalised.
- Active: primary text + **2px primary underline indicator**; inactive: muted text.
- Variants used: plain text, **icon + label (icon left)**, which Settings uses ("Account",
  "Notifications"…).
- Tab panel content sits on a `muted` box with radius 10 in demos; in real pages the panel is just
  the card body.

### Modals (dialogs)

- White, radius 10, `shadow-dialog`, max-width 600px (sm 444px), backdrop `rgba(0,0,0,.5)`.
- Title 20/500, `padding 16px 24px`. Body `0 24px`. Actions right-aligned, **soft buttons**
  (Cancel = destructive-soft, confirm = primary-soft, or primary contained for the main action).
- Below `sm`, dialogs become full-width bottom sheets *(our choice)*.

### Drawers

- Right-side sheet, white surface, `shadow-dialog`, full height, no radius.
- Header: 18/500 title + close icon button, 1px divider. Body scrolls; footer actions sticky.
- Lead detail drawer width: **560px** desktop, **100vw** on mobile.
- The sidebar uses the same drawer on mobile (left side, 256px, with logo on a white strip at the top).

### Dropdowns / popovers

- White, radius 10, `shadow-popover`, 8px vertical padding.
- Items: 14px, `8px 16px`, optional 18px leading icon; hover `primary-soft`; selected primary text.
- Notification/profile menus: header row 18/500 + list of avatar rows (title 14/500, muted sub-line).

### Toasts *(not in the reference; designed from its Alert component)*

- Bottom-right (bottom-centre on mobile), white surface, radius 10, `shadow-popover`, 14px text.
- Left: 34px soft-tint circle with status icon (success/danger/info/warning). Optional "Undo"
  link-button in primary. Auto-dismiss 4s.
- Inline alerts follow the reference exactly: radius 10, `6px 16px`, 12/500, in three styles: **filled**
  (solid colour, white text), **outlined** (1px coloured border + coloured text), **soft** (tint bg).

### Lists

- Rows: 40–48px avatar, primary 16/500, secondary 14 muted, trailing round soft icon buttons.
  16px vertical gap, no dividers ("My Contacts").
- Ranked list with trailing metric chip ("Browser Stats"): leading 36px icon/avatar, label 14px,
  right-aligned % chip.

### Timeline *(from the calendar-event and chat patterns)*

- Event chip: tint bg, **3px left border in the solid colour**, radius 5, `8px 10px`, 13/500 coloured text.
- Chat-style bubbles (20px radius, one square corner) are used for call notes in the history.

### Kanban

- The board sits inside one card (title + "Add" pill button in the header).
- Columns: radius 10, `padding 16px 24px`, **each column tinted** (primary-soft, secondary-soft,
  warning-soft, success-soft…), title 16/500 with `+` and `⋮` icon buttons.
- Cards: white, radius 10, `shadow-card`, title 14/500, optional muted body 12px, footer row with
  calendar icon + 12px date on the left, solid tag on the right.
- Dark mode: column tints become the dark tints; cards get a 1px border.

### Stepper (wizard)

- Horizontal: 24px numbered circles (active = primary, upcoming = grey `#9AA5B1`, done = check),
  12px label, optional muted "Optional" sub-label, 1px connector line.
- Footer: Back (disabled pill) left, **Next in secondary teal** right.

---

## 9. Charts (Tremor, restyled)

- Series order (startechcareer.com chart palette): coral `#F9744B`, teal `#2A9D8F`, navy `#264653` (`#8FB3C7` in dark), gold `#E9C46A`, then violet `#725AF2` and green `#2CD07E`.
- Bars are **thin (~10–12px) with rounded tops**; stacked bars stack coral → teal → navy.
- Grid lines dashed, `border` colour; axis labels 11px muted; no axis lines.
- Legend: top-right, 8px dot + label coloured in the series colour.
- Donuts: thick ring (~25% of radius), rounded ends, light track.
- Sparklines: 8–10 thin rounded bars, single colour.

---

## 10. Icons

- Reference: **Solar "Linear"** set (rounded, 1.5px stroke, slightly playful).
- We use **lucide-react** (per PLAN.md) at `strokeWidth={1.5}` to match the weight.
- Sizes: 20px sidebar and top bar, 18px in buttons and icon buttons, 16px inline/meta.
- Colour inherits text: nav icons in text colour, white on the navy top bar.

---

## 11. Empty states *(not in the reference; designed to match)*

Centred inside the card, 48px vertical padding: 56px soft-tint circle with a 24px lucide icon
→ 16/500 title → 14px muted line (max 360px) → optional primary pill button.
Example: "No calls due right now. You're all caught up. Next follow-up at 7:30 pm."

---

## 12. Hover, focus and selected states

| Element | Hover | Selected / active | Focus-visible |
|---|---|---|---|
| Sidebar item | coral tint bg, coral text | **solid coral pill, navy text** | 2px ring |
| Button | darken / deepen tint | — | 2px `primary/40` ring, 2px offset |
| Table row | `primary-soft` 50% | `primary-soft` | row outline |
| List row (contacts) | `primary-soft` 50% | `primary-soft` bg | ring |
| Input | border darkens slightly | — | coral border + 1px coral ring |
| Tab | text → foreground | primary + underline | ring |
| Card (clickable) | none (cards don't lift) | — | ring |
| Kanban card drag | — | `shadow-popover`, 2° tilt, 95% opacity | — |

---

## 13. Motion

- Standard easing `cubic-bezier(0.4, 0, 0.2, 1)`.
- Colour/background transitions 150ms; shadow 300ms.
- Drawers/sheets: slide 225ms in, 195ms out. Dialogs: fade + scale 0.96→1, 200ms.
- Dropdowns: fade + 4px slide, 150ms.
- Notification dot pulse: 1.5s infinite.
- The reference uses the MUI click ripple; we don't reproduce it (fast colour change instead).
- `prefers-reduced-motion` turns off all non-essential motion.

---

## 14. Dark mode

- Toggled from a sun/moon icon in the top bar (the reference has it there and in a settings
  drawer). Stored in `localStorage` (`startech-theme`), defaults to the system setting. A small
  provider (`useSyncExternalStore`) plus an inline head script sets the `.dark` class on `<html>`
  before first paint. next-themes was dropped because it triggers React 19 script warnings.
- A `.light` or `.dark` wrapper re-themes a subtree (used by the styleguide's side-by-side palettes).
- Top bar stays navy. Surfaces go to `#0E212B` on a `#08141B` canvas. Tints switch to the dark
  tints. Shadows almost disappear; hairline borders take over.
- Charts keep the same series colours, except navy, which lightens to `#8FB3C7`.

---

## 15. Mobile (390px)

From `campaign-mobile.png`:
- The top bar stays 64px navy: hamburger left, **logo centred**, `⋯` overflow right (theme toggle,
  notifications and profile move into it).
- The sidebar becomes an off-canvas left drawer with the logo on a white strip; a dark backdrop sits behind it.
- The page header stacks: title/breadcrumb, then the mini-stats below on one row.
- Every grid column becomes full width; the 4-up KPI card stacks into 4 rows (on our screens we use **2 × 2**
  to save height, *our choice*).
- Content padding is 16px; card padding drops to 20px *(our choice)*.
- Tables collapse into **card rows** (avatar, name, stage chip, next action) below `md`; the
  kanban board scrolls horizontally with snap per column; dialogs become bottom sheets.
- Touch targets ≥ 40px.

---

## 16. Reference pattern → CRM screen map

| CRM screen | Reference pattern(s) used |
|---|---|
| **1. Login (Google)** | `auth1/login` split layout: 600px white form column (logo top-left, 24/700 heading, muted subtitle, Google outline-pill button) + tinted right panel. Instead of the reference illustration, the right panel shows a CSS/SVG composition of our own UI (mini KPI and queue cards). Google is the only sign-in method; no username/password fields. |
| **2. Today's calls** | Campaign dashboard: page header with mini-stats ("Calls today", "Enrolled this month"); **segmented KPI card** (Calls due now, Calls logged today, Warm leads = Call back + Interested + Consultation booked, Enrolled this month; 2 × 2 on phones); **ranked call queue** from the "My Contacts" list (avatar, name, university/visa line, priority chip from "Browser Stats", round soft call/WhatsApp-style icon buttons) with **quick outcome soft buttons** per row; right column of stat cards ("Follow-ups due", "Contact rate" with donut). |
| **3. Lead detail drawer** | Contacts app detail pane in a right drawer: header (name, stage chip, star/edit icon buttons), **label/value 2-column grid** (muted 13px label over 15/600 value) with copy icon buttons; icon tabs (Details · Log call · History); log-a-call panel = outcome chips + textarea + follow-up date + primary Save; history = timeline of event chips + note bubbles. |
| **4. Pipeline** | Kanban: tinted columns New → Enrolled, then a separate "Exits" group (Nurture = slate, Not interested = mauve, Bad data = dashed stone outline; see §18). Card = name, university, target role, footer with next follow-up date and vendor tag. Horizontal scroll. |
| **5. All leads** | Row-selection table: card header with search input, filter selects (stage, owner, vendor, market, visa), saved-view tabs, download icon (CSV export, Admin only); selecting rows reveals a **bulk-action bar** (Assign to…, Change stage) in `primary-soft`. |
| **6. Import** | Form wizard: Upload → Map columns → Review duplicates → Done. Upload = dashed-border drop zone (radius 10). Mapping = table of file column → CRM field selects with auto-mapped chips. Duplicate summary = segmented KPI card (Rows, New, Duplicates by phone/email/LinkedIn) + soft alerts. |
| **7. Reports** | Campaign charts: "Total Revenue" thin stacked bars → **calls per caller per day**; "Browser Stats" ranked list with % chips → **vendor ROI** (contact rate, enrollments, cost per enrollment); funnel = horizontal bars by stage; stat cards with big numbers and donuts. |
| **8. Settings** | Account settings: icon tabs (Users & roles · Vendors), nested bordered cards, users table with role selects and status chips, vendors table with cost per lead, add/edit in a dialog, Save (primary) + Cancel (destructive-soft). |

---

## 17. Brand substitutions

| Reference | Ours |
|---|---|
| MaterialPro logo + wordmark | Official StarTech star (redrawn as SVG from startechcareer.com) + "STARTECH" wordmark (STAR coral) with a small "CAREER" line |
| Mountain illustration in the sidebar banner | navy → teal gradient with a coral glow and a faint grid |
| 3D cartoon avatars | initials avatars on tinted circles (colour derived from name) |
| Login illustration | composition of our own UI cards |
| Demo copy | real CRM labels and sample data (Indian and US names, +1 phone numbers, US/Canada universities) |

---

## 18. CRM decisions (approved after this document)

### Stages

Stored in the database as keys, shown in the UI as labels (`src/lib/stages.ts`). Keys for the
original stages match `startech-leads-migration.csv`.

| Order | Key | Label | Chip |
|---|---|---|---|
| 1 | `new` | New | primary (coral) |
| 2 | `attempting` | Attempting | sky |
| 3 | `callback` | Call back | warning |
| 4 | `interested` | Interested | info (violet) |
| 5 | `consultation_booked` | Consultation booked | indigo |
| 6 | `consultation_done` | Consultation done | teal-green |
| 7 | `proposal_sent` | Proposal sent | secondary (brand teal) |
| 8 | `payment_pending` | Payment pending | destructive |
| 9 | `enrolled` | Enrolled | success |
| Exit | `nurture` | Nurture | slate (quiet) |
| Exit | `lost` | Not interested | mauve (quiet) |
| Exit | `invalid` | Bad data | dashed stone outline (quiet) |

Each active stage has its own hue; exits are desaturated so active leads stand out in tables and on the
board. With the brand re-theme, Attempting moved from teal to sky and Proposal sent from orange to brand
teal, because orange was too close to coral.

### Today's calls KPI row

Calls due now · Calls logged today · Warm leads (Call back + Interested + Consultation booked) ·
Enrolled this month. Four across from 1200px, 2 × 2 below.

### Additions approved

Row hover, focus rings, toasts, empty states, bottom-sheet dialogs on phones, 2 × 2 KPI row on phones.

### Implementation notes

- Tokens live in `src/app/globals.css` (Tailwind v4 `@theme inline`); colour-tone class maps in
  `src/lib/tones.ts`. Pages use tokens only, no arbitrary colours or sizes.
- Charts are Tremor's copy-paste components (Apache 2.0) in `src/components/charts/tremor`, restyled with the
  tokens. The `@tremor/react` package requires React 18, and this app runs React 19.
- `/styleguide` shows every component and state.
