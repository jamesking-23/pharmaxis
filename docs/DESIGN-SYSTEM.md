# PharmAxis design system — "Emerald & Gold"

One visual language for the whole product: the public website (`apps/site`) and the authenticated web application (`apps/web`). It comes from concept 08 in the design lab (`apps/design-lab`), chosen by the owner, and is translated here for operational software. When a new screen is built, it uses these tokens and components; nothing is styled with ad-hoc colours.

Sources of truth:
- Tokens: `apps/web/src/app/globals.css` (`@theme`) — the website uses the same values in `apps/design-lab/src/concepts/c08.css`.
- Components: `apps/web/src/components/ui/*`, shell in `apps/web/src/components/shell/*`.

## 1. How the concept is translated

| Website (concept 08) | Application |
| --- | --- |
| Deep emerald everywhere | Emerald for structure only: sidebar, sign-in panel, POS header. Work happens on warm ivory with white panels, because long tables and reports stay legible on light surfaces. |
| Cormorant Garamond headlines | Page titles, dialog titles, empty-state titles and brand moments. Never in tables, figures, forms or buttons. |
| Gold rules, frames, shimmer | Gold marks selection and emphasis: active nav marker, active tab underline, KPI rule, eyebrows, the POS Pay button. No shimmer or slow line-drawing in the app. |
| Uppercase tracked buttons | Sentence-case buttons (faster to read under pressure). The tracked uppercase style is kept for eyebrows and table headers. |
| Scroll reveals, 3D tilt | Short, functional motion only (see §8). |

## 2. Colour tokens

| Role | Token | Value | Use |
| --- | --- | --- | --- |
| Action | `brand-700` | `#14533F` | Primary buttons, links, focus, selected rows |
| Action hover / pressed | `brand-800` / `brand-900` | `#0F3D30` / `#0B2E24` | |
| Action tints | `brand-50`, `brand-100`, `brand-200` | `#EEF6F1` … | Subtle buttons, selected backgrounds, badges |
| Structure | `forest-900` | `#0B2E24` | Sidebar, sign-in side panel, POS header, mobile drawer |
| Emphasis | `gold-500` | `#C9A85C` | Active markers, KPI rules, Pay button, logo on dark |
| Gold text | `gold-700` / `gold-800` | `#8A6A2C` / `#6E5422` | Eyebrows and gold badges on light backgrounds (AA contrast) |
| Text on dark | `ivory` | `#F3E7C9` | Sidebar and dark-panel text |
| Canvas | `cloud` | `#F6F3EC` | Page background |
| Raised neutral | `paper` | `#FFFDF8` | Table headers, footers of dialogs, top bar |
| Panels | white | `#FFFFFF` | Cards, tables, inputs |
| Lines | `line` / `line-strong` | `#E8E2D4` / `#D4CBB7` | Hairlines / input borders |
| Text | `ink`, `ink-2`, `muted`, `faint` | `#13231D` … `#98A39D` | Primary → disabled |
| State | `success-*`, `warning-*`, `danger-*`, `info-*` | | Status only, never decoration. Success green is deliberately distinct from brand emerald. |

Rules: gold is never used for body text on white (use `gold-700`+); state colours colour the figure or badge, not whole cards; charts use one hue (`brand-600`) with a gold cursor.

## 3. Typography

- **Manrope** (self-hosted, variable) — all working text and numbers. Base 14 px / 22 px. Figures use `tabular` wherever they line up.
- **Cormorant Garamond** 500–600 (self-hosted) — `.display`: page titles 32 px, auth titles 36 px, dialog titles 22 px, empty-state titles 20 px. Lining numerals forced so codes such as `JE-000006` stay legible.
- **JetBrains Mono** (self-hosted, variable) — SKUs, batch numbers, receipt and document numbers, permission keys. Never wraps inside tables.
- **Eyebrow** (`.eyebrow`) — 11 px, bold, 0.16em tracking, uppercase, `gold-700`. Used above page titles (breadcrumbs become the eyebrow), in menus and for the POS total label.
- **Table headers** — 11 px bold uppercase, 0.08em tracking, `muted`, on `paper`.

All fonts ship with the app, so the offline POS renders correctly without a connection.

## 4. Spacing, layout and depth

- 4 px base grid; cards pad 20 px; page content max 1440 px with 16/24/32 px side gutters (mobile/tablet/desktop).
- Radii: 4 (chips), 6 (inputs, buttons), 10 (cards), 14 (dialogs, menus, POS panels).
- Depth: `shadow-card` on panels (barely there), `shadow-pop` on menus, dialogs, toasts and hovered link cards. Borders always accompany shadows.
- Sidebar 240 px (64 px collapsed); top bar 64 px, translucent paper with blur.

## 5. Components

| Component | Behaviour and states |
| --- | --- |
| Button | primary (emerald), secondary (white, hairline), ghost, subtle (emerald tint), danger. Sizes sm 32 / md 38 / lg 44 px. Hover deepens colour, primary gains a soft shadow; pressed nudges 1 px; disabled 50%; loading shows a spinner and sets `aria-busy`. |
| Input / Select / Textarea | 38 px, hairline border; hover warms the border; focus = emerald border + 3 px emerald ring; invalid = danger border/ring with message below (`role="alert"`); disabled = canvas fill. Checkboxes/radios use emerald accent. |
| Field | Bold 12 px label, required star in danger, hint or error underneath. |
| Card | White panel, 10 px radius, hairline + card shadow. Header: bold 15 px title, muted description, actions right. |
| PageHeader | Breadcrumb/eyebrow in gold, serif title, muted description, meta chips, actions right-aligned; enters with a 240 ms fade-up. |
| StatCard | Uppercase label, 24 px bold tabular value, gold rule on the left (state colour when warning/danger/success). Linked cards lift on hover. |
| Alert tile (dashboard) | Tinted circular icon; zero values show a green "All clear". |
| DataTable | Paper header, warm row dividers, hover tint, linked rows emerald tint with gold underline on the link, right-aligned figures never wrap, codes never wrap, horizontal scroll on narrow screens. |
| Tabs | Bold labels; active = gold underline and deep emerald text; counts in pills. |
| Badge / StatusBadge | Pill, 11 px semibold, state tone + dot; `brand`, `gold`, `forest` tones for non-state labels. |
| Modal / Drawer | Native `<dialog>` (focus trap, Esc); pops in over a blurred emerald scrim; serif title; footer on paper. |
| Menus / dropdowns | 14 px radius, pop-in, eyebrow section titles, emerald check on the current choice. |
| Toast | Bottom-right, coloured left rule (success/danger/gold for info), auto-dismiss 4.5 s (errors 8 s). |
| Notice | Bordered tinted strip for info/warning/danger/success with icon. |
| Empty state | Gold ring icon, serif title, one-line explanation, optional action. |
| Error state | Danger panel with title, message and optional retry. |
| Loading | `.skeleton` shimmer blocks matching the final layout (`PageSkeleton` for pages). |
| Avatar | Forest disc with gold initials, or the photo. |
| Logo | Gold tile on dark surfaces, emerald tile on light (`<Logo variant>`). |
| Charts | Single emerald hue, warm grid, gold hover cursor, compact axis labels. |

## 6. Navigation

- Sidebar: forest with a soft radial glow; serif wordmark; active item = white 7% wash + gold left marker + gold icon; section sub-navigation on a gold hairline; badges in gold.
- Top bar: pharmacy switcher, branch picker (icon only on phones), global search (Ctrl K), online state, alerts, account.
- Mobile: hamburger opens the forest drawer.

## 7. Point of sale

Optimised for speed over decoration.
- Desktop: search/scan left, cart right (440 px). Tablet: cart 360 px; Hold and Clear become icon buttons. Phone: one pane at a time with a sticky forest summary bar ("Cart · n items", total, View cart) and Back to products.
- Keyboard flow unchanged (F2, F4, F8, F9, Enter). Active result has a gold left marker.
- The total is the largest figure on screen; **Pay is the only gold button in the app**, so it is found instantly.

## 8. Motion

- Durations 120–240 ms, `cubic-bezier(0.2, 0.8, 0.2, 1)`.
- Page header fade-up (240 ms); dialogs, menus, toasts pop in (180 ms); cart rows fade in as they are added; link cards lift 2 px on hover; buttons press 1 px.
- No looping or decorative animation on working screens. `prefers-reduced-motion` reduces all motion to an instant change.

## 9. Accessibility

- Text contrast meets WCAG AA (ink on cloud/white, ivory on forest, gold-700 for gold text on light).
- Visible focus ring on every interactive element (emerald, 2 px offset).
- Icon-only buttons keep an accessible name (visually hidden text or `aria-label`).
- Dialogs use native `<dialog>`; status messages use `role="status"` / `role="alert"`.

## 10. Checklist for a new screen

1. Use `PageHeader` (breadcrumbs become the eyebrow) — never a hand-written `<h1>`.
2. Put content in `Card`s; lists in `DataTable` with `LinkTabs`/`FilterBar`.
3. Figures right-aligned and tabular; codes in `.code`/`font-mono`.
4. Provide empty, loading (skeleton), error and success (toast) states.
5. Check at 390, 820 and 1440 px.
