# StarTech Career CRM: Design System

Design direction: the MaterialPro React admin template (Campaign dashboard and related app pages)
for **layout and components**, themed with the **StarTech brand from startechcareer.com**
(colours, fonts, logo, button shape). No MaterialPro logo, name, copy, avatars or illustrations are
reused. Where this document gives MaterialPro measurements for colour, type or radius, §0 wins.

**Visual tokens since 2026-10-09:** colours, fonts, radius, shadows and chart colours come from the
Claude Amber (light) and OSV (dark) themes; see [Themes](#themes-claude-amber-light-and-osv-dark). They
win over every older value in this document.

**Motion and type since 2026-10-10:** sidebar motion, heading weights and the button and card accents
follow the Flip7 design system, adapted to the CRM's colours; see
[Motion and type: Flip7](#motion-and-type-flip7). They win over older motion and type values below.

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

## Themes: Claude Amber (light) and OSV (dark)

Since 2026-10-09 the visual tokens come from two 21st.dev themes. Light mode uses
[Claude Amber](https://21st.dev/@serafimcloud/themes/claude-amber) and dark mode uses
[OSV](https://21st.dev/@mmwork2040/themes/osv-1791294397195). Layout, screens and components didn't change; only colours,
fonts, radius, shadows and chart colours did. Where an older section below gives other values, this section wins.

**Source.** The pages' "Copy CSS" button needs a signed-in account, so the exact CSS variables were read
with Playwright from each page's live preview element. They are saved, with screenshots, in
[/reference/themes](reference/themes/) (`claude-amber.css`, `osv.css`). The theme values are oklch; the CRM
stores the same colours as hex so `npm run check:contrast` can read them.

**What stays StarTech.**
- The logo: star mark with the coral "S" and the STARTECH / CAREER wordmark. The coral is fixed at
  `--color-logo #F9744B` in both themes.
- The StarTech deep teal `#124D54`, used as the light secondary hue.
- The serif page and card titles (until 2026-10-10; headings now use the theme sans at 800, see Flip7).
- The faint-grid brand pattern, now tinted from each theme.

| Token | Light (Claude Amber) | Dark (OSV) | Notes |
|---|---|---|---|
| Sans font | Outfit | DM Sans | `next/font/google`; switches with the theme |
| Mono font | Geist Mono | Roboto Mono | not preloaded (rarely used) |
| Title font | theme sans 800 (was `ui-serif, Georgia…` 700 until 2026-10-10) | same | see [Flip7](#motion-and-type-flip7) |
| `--radius` | 16px (1rem) | 19.2px (1.2rem) | `rounded-lg`; the rest of the scale is a multiple (§4) |
| Canvas `--background` | `#FAF9F5` | `#0C0A08` | |
| Card `--card` | `#F5F4EF` | `#1B1917` | OSV's 6% white flattened onto the canvas |
| Popover | `#FFFFFF` | `#17171B` | |
| Muted surface | `#EDE9DE` | `#262523` | OSV's 5% white, flattened onto a card |
| Hover `--accent` / text | `#E9E6DC` / `#28261B` | `#1C3334` / `#6ED6DE` | OSV's accent is a teal tint |
| Border / input | `#DAD9D4` / `#B4B2A7` | `#2E2C2B` / `#383634` | |
| Text / muted text | `#141413` / `#676661` | `#FAFAF9` / `#A49C94` | light muted tuned from `#6E6D68` (4.3:1 → 4.5:1+) |
| Ring, `--brand` | `#C96442` | `#F58C24` | focus rings, progress, active markers |
| `--primary` fill / text | `#B05730` / white | `#F58C24` / `#1A0F05` | white on `#C96442` is only 3.9:1, so light fills use the theme's deeper chart-1 amber (4.9:1) |
| Top bar | `#F5F4EE`, text `#3D3D3A` | `#101013`, text `#FAFAFA` | the theme's sidebar colour, with a bottom border |
| Sidebar / active pill | `#F5F4EE` / `#B05730` + white | `#101013` / `#E3AF35` + `#09090B` | OSV's gold sidebar-primary |
| Sidebar hover | `#E9E6DC` + `#343434` | `#1C1C21` + `#FAFAFA` | |
| Shadow | black 10%, 0 1px 3px | `hsl(30 20% 4%)` 45%, 0 20px 40px −12px | both plus a 1px border ring (§5) |
| Brand pattern | `#141413` → `#3D3929`, amber glow | `#17171B` → `#0C0A08`, orange glow | sidebar banner, login panel, profile cover |

**Hues the themes don't define.** Claude Amber's "destructive" is near-black, and neither theme has
success, warning or the stage hues. So:
- In light mode the CRM keeps its approved status fills and only re-tunes their tints and text for the
  cream surfaces.
- In dark mode the hues are new, picked to sit with OSV's orange and teal, with OSV's own red for danger.
- Every pair is at least 4.5:1; see §7.

**Charts.** Six slots with the same meaning in both themes:

| Slot | Light | Dark |
|---|---|---|
| coral | `#B05730` (theme chart 1) | `#F58C24` (theme chart 1) |
| teal | `#2A9D8F` (StarTech teal) | `#1FAAB7` (theme chart 2) |
| ink | `#3D3929` (theme text brown) | `#D6D0C8` (warm grey) |
| gold | `#A8842C` (theme chart 3 hue, deepened) | `#C8A96F` (theme chart 5) |
| violet | `#8A72EA` (theme chart 2, deepened) | `#A99AF7` |
| green | `#6D8A2E` | `#A3C45A` |

Some theme colours were left out:
- Claude Amber's chart 1 and chart 5 are almost the same colour, and its charts 3 and 4 nearly vanish on cream (1.2:1).
- OSV's chart 3 sits too close to chart 1, and its chart 4 is a dark teal that looks like chart 2.
- Every light series is at least 3:1 against cards.

**Theme toggle.** A sun/moon button in the top bar opens Light / Dark / System (on phones these sit in the
`⋯` menu). The choice is saved to `profiles.theme`, so it follows the user to other browsers. It is also
kept in `localStorage` so the first paint is right (§14).

---

## Motion and type: Flip7

Since 2026-10-10 the sidebar's motion, the text weights and the primary buttons follow
[reference/flip7-card-game-DESIGN.md](reference/flip7-card-game-DESIGN.md). Flip7 is a 375px mini-program
written in rpx, converted at 2rpx = 1px. It has no sidebar, so its button, card, elevation and animation
rules were adapted. Colours, themes, layout and screens didn't change.

**Rules**
- Bounce easing `--ease-bounce: cubic-bezier(0.34, 1.56, 0.64, 1)` on transforms only; colour and
  opacity use the standard easing.
- Every micro-interaction is 500ms or less.
- Only `transform` (`translate`, `scale`) and `opacity` animate, never width or position. The
  collapsing sidebar and the page beside it move with transforms too (see below).
- Interactive elements glow in their own colour, never plain black: `--shadow-glow-primary` (primary
  at 35%, 0 2px 10px) and `--shadow-glow-nav` (sidebar primary at 30%).
- `prefers-reduced-motion`: no bounce, lift, press or stagger; states change instantly.
- No confetti, crown or pulse effects on working screens.

**Sidebar nav items**

| State | Look and motion |
|---|---|
| Rest | pill, min height 40px, 20px icon + 14/500 label |
| Hover | lifts 2px, pill tint (`sidebar-accent`) with the nav glow, icon nudges 2px right; 300ms bounce |
| Press | shrinks to 95% in 120ms, bounces back in 300ms |
| Current page | solid `sidebar-primary` pill with the nav glow, plus a 4×24px rounded accent bar at the sidebar's left edge |
| Focus-visible | the pill shows with a 2px `ring` outline, 2px offset |

- The accent bar is **one element** per sidebar. It slides between items (350ms bounce) when the page
  changes and fades out on pages that aren't in the nav.
- The pill is drawn by two layers that fade in and out: full width when open, a 48px rail pill when
  collapsed. Their glow is part of the layer, so hover only animates opacity.
- Section labels (OVERVIEW, CALLING…): 10px, extra-bold 800, uppercase, letter-spacing 0.12em, muted,
  with a 1.5px dashed rule under each label (Flip7 "section titles").

**Collapse and open**
- Desktop (lg and up): the hamburger collapses the sidebar to a **72px icon rail**.
  - The aside slides left behind its own clip while its contents slide right by the same amount, so the
    icons stay still and only the edge moves (350ms bounce).
  - The aside reaches 32px past the screen edge so the overshoot never shows a gap. It uses
    `overflow: clip`, so focusing a clipped link can't scroll it sideways.
  - Labels fade (200ms) and slide out 8px. In the rail, each item shows its label as a tooltip on hover
    or focus, and the calls-due count sits on the icon.
  - The page jumps to its new width, then slides from its old place (FLIP), so it moves with the edge.
  - The state is saved per user in `profiles.sidebar_collapsed`, like the theme, so it follows them.
- Phones and tablets (below lg): the sidebar is a drawer from the left over the dimmed overlay.
  - Items and section labels enter one after another, 30ms apart, each fading in from 8px left
    (280ms bounce).
  - It closes on an overlay tap, a swipe left (60px or more), or picking a page.

**Text** (theme fonts unchanged: Outfit in light, DM Sans in dark)

| Role | Token | Size / line-height | Weight | Letter-spacing |
|---|---|---|---|---|
| Page title, auth heading, profile name | `text-page-title` | 24 / 32px | 800 | 0.02em |
| Card, dialog and drawer title, lead name | `text-card-title` | 18 / 26px | 800 | 0.01em |
| KPI number (stat cards, KPI strips) | `text-display` | 36 / 40px | 800 | normal |
| Body | `text-sm` | 14 / 21px | 500 | normal |
| Small | `text-xs` | 12px | 500 | normal |
| Extra small | `text-2xs` | 10 / 14px | 500 | normal |

- Headings use the theme's sans (the serif title stack is retired). Body text keeps normal
  letter-spacing for readability.
- Register custom sizes in `src/lib/utils.ts`. Otherwise `cn()` treats `text-card-title` as a colour and
  drops it next to `text-foreground`.

**Buttons and cards**
- All buttons are pills.
- Primary fills add a gloss (white 20% fading out by 40% of the height, so it stays above the text)
  and the primary glow.
- Every button shrinks to 95% while pressed and bounces back.
- Stat cards, each KPI strip cell and queue rows carry a **4px left accent bar** in their state colour:
  - the card's tone (warm = warning, overdue = destructive, done = success);
  - queue rows: red when the follow-up is overdue, amber for warm leads.

The styleguide's **Motion** section shows each nav state, a working sidebar with collapse, button press
and the timing table.

---

## 0. Brand theme (startechcareer.com)

*History: the first theme, used until 2026-10-09. The logo and the deep teal still come from here; the
other values were replaced by [Themes](#themes-claude-amber-light-and-osv-dark).*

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

Warm and calm. In light mode (Claude Amber), the **top bar and sidebar are warm off-white**, with
**pill-shaped nav items** (the active one amber) on a **cream canvas**. Cards have hairline borders,
a soft shadow and 16px corners. In dark mode (OSV), surfaces are **near-black with a warm tint**,
the action colour is orange, the active nav pill is gold, and hover is a teal tint. Colour is mostly
used as **soft tints** with darker (or, in dark mode, lighter) same-hue text. Type is **Outfit**
(light) or **DM Sans** (dark), with **extra-bold 800 titles** with slight letter-spacing (Flip7, since 2026-10-10).

---

## 2. Layout

```
┌──────────────────────────────────────────────────────────────────────────┐
│ TOP BAR 64px, theme sidebar colour, full width                           │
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
| Top bar | 64px tall, `bg-topbar` (the theme's sidebar colour) with a 1px bottom border, 20px icons in `topbar-foreground`, full width above the sidebar |
| Logo zone | 256px wide, left of the top bar, star mark (outline in the bar's text colour, coral S) + STARTECH wordmark |
| Sidebar | 256px fixed (72px icon rail when collapsed, saved per user), theme sidebar surface with a 1px edge; nav list is 232px wide with 12px side margins (see [Flip7](#motion-and-type-flip7)) |
| Sidebar profile banner | 256 × ~143px image banner with 50px avatar, name in white on a dark translucent strip, dropdown caret. **We replace the mountain illustration** with the brand pattern: the theme's darkest tones, a glow in its accent colour and the site's faint grid. |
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

The scale follows the theme's `--radius` (16px light, 19.2px dark), so both themes keep the same proportions.

| Token | Light / dark | Used on |
|---|---|---|
| `rounded-xs` | 4 / 5px (×0.25) | checkbox |
| `rounded-sm` | 7 / 8px (×0.42) | calendar/timeline event chips |
| `rounded-md` | 11 / 13px (×0.67) | status chips in tables ("Active", "Pending") |
| `rounded-lg` (base) | **16 / 19px** | buttons, cards, inputs, selects, dialogs, popovers, alerts, kanban columns & cards, tab panels |
| `rounded-xl` | 21 / 26px (×1.33) | percentage chips (e.g. "25%") |
| `rounded-2xl` | 27 / 32px (×1.67) | chat bubbles (one corner 0) |
| `radius-pill` | 9999px | **sidebar nav items**, badges, chips, segmented tabs |
| `full` | 50% | icon buttons, FABs, avatars, count badges |

---

## 5. Shadows

| Token | Value | Used on |
|---|---|---|
Built from each theme's shadow settings, plus a 1px `border` ring so surfaces stay outlined.

| Token | Light (black 10%, 0 1px 3px) | Dark (`hsl(30 20% 4%)`, 0 20px 40px −12px) | Used on |
|---|---|---|---|
| `shadow-card` | ring + `0 1px 3px` + `0 1px 2px -1px` | ring + drop at 45% | Top-level cards, kanban cards |
| `shadow-popover` | ring + `0 1px 3px` + `0 4px 6px -1px` | ring + drop + `0 4px 6px -1px` at 45% | Dropdowns, popovers, menus, toasts |
| `shadow-dialog` | ring + `0 1px 3px` + `0 8px 10px -1px` | ring + drop at 80% | Dialogs, drawers |
| `shadow-sidebar` | `1px 0 0 0 border` | `1px 0 0 0` white 8% | Sidebar |

**Nested cards** (a card inside a card, e.g. the button demo blocks, settings form blocks) use
**no shadow and a 1px `border`** instead.

---

## 6. Typography

**Font:** each theme's sans: [Outfit](https://fonts.google.com/specimen/Outfit) in light, [DM Sans](https://fonts.google.com/specimen/DM+Sans)
in dark (both served by `next/font/google`, variable weights; `--font-sans` switches with the theme). Mono: Geist Mono /
Roboto Mono. **Titles:** `ui-serif, Georgia, Cambria, "Times New Roman", serif`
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

Headings use sentence/title case. Since 2026-10-10 headings are extra-bold 800 with letter-spacing and body text is 500; see [Motion and type: Flip7](#motion-and-type-flip7), which wins over this table.

---

## 7. Colour roles

The full token values are in [Themes](#themes-claude-amber-light-and-osv-dark) and `src/app/globals.css`. The
tables below are the stage and status hues.

### Light (Claude Amber surfaces)

| Role | Token | Hex | Notes |
|---|---|---|---|
| **Theme accent** | `--brand` / `--primary` | `#C96442` / fill `#B05730` | white text on the fill; accent text `--primary-fg #A94725`; tint `#FEE5DD` |
| **StarTech teal** | `--secondary` | `#124D54` | white text; tint `#DBF0F3` |
| Success | `--success` | `#2CD07E` | dark text `#0F4A2C`; tint `#DAF3E1`, text `#00762A` |
| Warning | `--warning` | `#F6C000` | dark text `#5C4800`; tint `#F8EACA`, text `#8D5B00` |
| Danger | `--destructive` | `#DF2451` | white text; tint `#FFE2E4`, text `#CB0042` |
| Info | `--info` | `#725AF2` | violet; "Interested" |
| Indigo | `--indigo` | `#4369ED` | "Consultation booked" |
| Teal-green | `--teal` | `#39B69A` | "Consultation done" |
| Sky | `--sky` | `#2AA3DC` | "Attempting" |

### Dark (OSV surfaces)

Fills are bright and use near-black text `#0C0A08`. Tints are the hue at 16% over a card, with the hue itself as text.

| Role | Fill / text on tint | Tint |
|---|---|---|
| Theme accent (primary) | `#F58C24` | `#3E2B19` |
| Teal (secondary) | `#1FAAB7` | `#1C3031` |
| Success | `#3FBF7F` | `#213428` |
| Warning | `#F2C14E` | `#3D3420` |
| Danger | `#FF6467` (OSV's destructive) | `#3F2524` |
| Info | `#9D8CF7` | `#302B3B` |
| Indigo | `#7C9CFF` | `#2B2E3C` |
| Teal-green | `#3CC7AD` | `#20352F` |
| Sky | `#4FC0F0` | `#23343A` |

In dark mode, kanban cards and nested cards get a 1px border instead of relying on shadow.

### Contrast tokens (approved)

Decision: every text-on-colour pair is at least **4.5:1** in both themes. `npm run check:contrast`
(`scripts/contrast.mjs`) reads `globals.css` and checks 116 pairs (58 per theme); the styleguide shows the live ratios.

Each hue has four tokens:

| Token | Use |
|---|---|
| `--x` | solid fill (buttons, tags, dots) |
| `--x-foreground` | text on the solid fill |
| `--x-soft` | tint (chips, soft buttons, alerts) |
| `--x-fg` | readable coloured text on the tint, the card and the canvas |

- **Tinted chips**: same tints as the reference, with darker same-hue text (e.g. warning `#886900` on `#FFFCF0`).
- **Solid fills**: in light mode, amber, teal, red, violet and indigo use white text; green, yellow and sky use
  dark same-hue text. In dark mode every fill is bright and uses near-black text.
- Checked pairs also include the top bar, sidebar text, the active sidebar pill, sidebar hover, the accent
  hover and white text on both ends of the brand pattern.
- Muted text passes 4.5:1 on cards, canvas, popovers, muted and accent surfaces in both themes.
- Exit stages use three extra quiet tokens: `slate` (Nurture), `mauve` (Not interested) and `stone`
  (Bad data, dashed outline).

---

## 8. Components

### Buttons: pills, sans 500, no uppercase (icon buttons round)

Since 2026-10-10: pill shape for every button; primary adds gloss and a coloured glow; pressed = 95%
([Flip7](#motion-and-type-flip7)).

| Variant | Style |
|---|---|
| **Primary (contained)** | `bg primary` (theme accent), `primary-foreground` text, height 36px |
| Secondary (contained) | `bg secondary` (deep teal), white text; used for "Next" in wizards |
| Destructive (contained) | `bg destructive`, white |
| Success / Warning (contained) | solid colour, white text |
| **Soft** (MUI "text" variant) | tint bg (`primary-soft`, `destructive-soft`…), coloured text, `padding 5px 15px`; **used for Cancel and dialog actions** |
| Outline | transparent, coloured text, `1px` border at 50% alpha of the colour |
| Ghost / link | coloured text, no bg |
| Disabled | `bg primary-soft`, text `rgba(0,0,0,.26)` |
| Sizes | sm: 13px, `4px 10px`, h31 · md: h37 · lg: 15px, `8px 22px`, h42 |
| Icon button | 34px circle, soft tint bg + coloured 18px icon (e.g. red video, blue phone) |
| FAB | 56px (sm 40px) circle, primary fill and foreground |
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
- **Stat card**: title, big coloured number (36/800 since 2026-10-10), muted "10% increased" line, a
  donut/ring chart on the right.
- Stat cards and KPI strip cells have a 4px left accent bar in their tone ([Flip7](#motion-and-type-flip7)).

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

- Series order: coral, teal, ink, gold, violet, green; values per theme in [Themes](#themes-claude-amber-light-and-osv-dark).
  Keys in `chartColors.ts` use these names (`ink` was `navy`).
- Bars are **thin (~10–12px) with rounded tops**; stacked bars stack coral → teal → ink.
- Grid lines dashed, `border` colour; axis labels 11px muted; no axis lines.
- Legend: top-right, 8px dot + label coloured in the series colour.
- Donuts: thick ring (~25% of radius), rounded ends, light track.
- Sparklines: 8–10 thin rounded bars, single colour.

---

## 10. Icons

- Reference: **Solar "Linear"** set (rounded, 1.5px stroke, slightly playful).
- We use **lucide-react** (per PLAN.md) at `strokeWidth={1.5}` to match the weight.
- Sizes: 20px sidebar and top bar, 18px in buttons and icon buttons, 16px inline/meta.
- Colour inherits text: nav icons in text colour, top-bar icons in `topbar-foreground`.

---

## 11. Empty states *(not in the reference; designed to match)*

Centred inside the card, 48px vertical padding: 56px soft-tint circle with a 24px lucide icon
→ 16/500 title → 14px muted line (max 360px) → optional primary pill button.
Example: "No calls due right now. You're all caught up. Next follow-up at 7:30 pm."

---

## 12. Hover, focus and selected states

| Element | Hover | Selected / active | Focus-visible |
|---|---|---|---|
| Sidebar item | `sidebar-accent` pill with nav glow, lift 2px, icon nudge | **solid `sidebar-primary` pill** with glow + sliding accent bar | pill + 2px `ring` outline |
| Button | darken / deepen tint; pressed 95% | — | 2px `primary/40` ring, 2px offset |
| Table row | `primary-soft` 50% | `primary-soft` | row outline |
| List row (contacts) | `primary-soft` 50% | `primary-soft` bg | ring |
| Input | border darkens slightly | — | `brand` border + 1px ring |
| Tab | text → foreground | primary + underline | ring |
| Card (clickable) | none (cards don't lift) | — | ring |
| Kanban card drag | — | `shadow-popover`, 2° tilt, 95% opacity | — |

---

## 13. Motion

Sidebar, nav and button motion follow [Motion and type: Flip7](#motion-and-type-flip7) (bounce easing,
timing table in the styleguide's Motion section). Everything else:

- Standard easing `cubic-bezier(0.4, 0, 0.2, 1)`.
- Colour/background transitions 150ms; shadow 300ms.
- Drawers/sheets: slide 225ms in, 195ms out. Dialogs: fade + scale 0.96→1, 200ms.
- Dropdowns: fade + 4px slide, 150ms.
- Notification dot pulse: 1.5s infinite.
- The reference uses the MUI click ripple; we don't reproduce it (fast colour change instead).
- `prefers-reduced-motion` turns off all non-essential motion: transitions and animations become instant,
  and the lift, press and stagger don't apply at all.

---

## 14. Dark mode

- A sun/moon button in the top bar opens a **Light / Dark / System** menu (radio items; in the `⋯` menu on
  phones, and on the sign-in pages too). System follows the device and updates live.
- The choice is **saved per user** in `profiles.theme` (`light`, `dark` or `system`, default `system`)
  through the `saveMyTheme` Server Function. On load the app shell applies the saved theme if this browser has
  a different one, so it follows the user across browsers.
- It is also mirrored in `localStorage` (`startech-theme`). A small provider (`useSyncExternalStore`) plus an
  inline head script sets the `.dark` class on `<html>` before first paint. next-themes was dropped because it
  triggers React 19 script warnings.
- A `.light` or `.dark` wrapper re-themes a subtree, fonts included (used by the styleguide's side-by-side palettes).
- Dark mode is OSV: warm near-black surfaces, orange actions, a gold active nav pill, teal hover, and soft
  shadows with hairline borders.

---

## 15. Mobile (390px)

From `campaign-mobile.png`:
- The top bar stays 64px: hamburger left, **logo centred**, `⋯` overflow right (theme choice,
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
| **1. Login** | Since 2026-10-11: the 21st.dev split screen (`reference/login-split-screen.md`), built as `AuthFormSplitScreen` in `src/components/ui/login.tsx` from our own components. Form on the left half (logo and theme toggle on top; "Welcome back" / "Sign in to StarTech CRM"; error banner; 2 × 2 role cards, the selected one with the primary glow; email; password with show/hide and a Caps Lock warning; Remember me + Forgot password?; primary pill "Sign in" with a spinner while it works; "Need an account? Ask your admin."). Right half from md (since 2026-10-16): the 3D StarTech logo, `LoginHero` in `src/components/login/login-hero.tsx` with assets in `public/images/login-3d/`. An 8 s muted intro (WebM, MP4 fallback, first frame as poster) plays once per browser session (sessionStorage, decided before paint by `login-hero-script.tsx`), then crossfades over 400ms to its exact last frame (`login-hero.webp`), also after 8.5 s at the latest. The 4:3 frame covers the panel but is capped at 150% of its width, so the star, "STARTECH" and "CAREER LLC" stay whole at 900–2560px; where it doesn't reach, the panel shows the video's own grey, turning blue between 3.6 and 4.9 s in step with the video, and the frame's edges fade into it. The logo tilts up to 6° toward the cursor anywhere on the page (perspective 1200px, spring 150/20, scale 1.06), a soft-light glare follows the cursor, it floats 3.5px over 6 s while the cursor rests, and eases back when the cursor leaves the window; only transform and opacity animate. Reduced motion: the still alone. Touch screens: the intro, no tilt. If the video fails or autoplay is refused: the still. In dark mode a 10% black fade along the panel's left edge. Below md the image `public/images/startech-login.png` is a banner 140–220px tall (28vw) above the form, cropped right of the skyline to the logo. Items enter 50ms apart, rising 8px with the Flip7 bounce (350ms); reduced motion shows them at once. Remember me unticked = session cookies only (`src/lib/supabase/remember.ts`); the device keeps the last role and Remember me choice. The password pages keep the older layout below. |
| **1b. Forgot / reset / set password** | `auth1/login` split layout: 600px form column (logo top-left, page title, muted subtitle) + right panel with a CSS composition of our own UI (mini KPI and queue cards). |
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
| Mountain illustration in the sidebar banner | brand pattern: the theme's darkest tones, an accent glow and a faint grid |
| 3D cartoon avatars | initials avatars on tinted circles (colour derived from name) |
| Login illustration | StarTech skyline and logo image on the login page; composition of our own UI cards on the password pages |
| Demo copy | real CRM labels and sample data (Indian and US names, +1 phone numbers, US/Canada universities) |

---

## 18. CRM decisions (approved after this document)

### Stages

Stored in the database as keys, shown in the UI as labels (`src/lib/stages.ts`). Keys for the
original stages match `startech-leads-migration.csv`.

| Order | Key | Label | Chip |
|---|---|---|---|
| 1 | `new` | New | primary (theme accent) |
| 2 | `attempting` | Attempting | sky |
| 3 | `callback` | Call back | warning |
| 4 | `interested` | Interested | info (violet) |
| 5 | `consultation_booked` | Consultation booked | indigo |
| 6 | `consultation_done` | Consultation done | teal-green |
| 7 | `proposal_sent` | Proposal sent | secondary (teal) |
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
