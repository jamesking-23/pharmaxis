# UI/UX blueprint

## Principles
Trust, precision, control. Dense but calm enterprise layouts; small radii (4–8 px), hairline borders, near-zero shadow; semantic colour reserved for state; every number tabular; every KPI links to its records.

## Tokens and visual language
Superseded by the Emerald & Gold system: see **docs/DESIGN-SYSTEM.md** (tokens in `apps/web/src/app/globals.css`). Typefaces: Manrope (text and figures), Cormorant Garamond (titles), JetBrains Mono (codes) — all self-hosted so the offline POS renders correctly.

## Components (`apps/web/src/components/ui`)
Button/LinkButton (primary, secondary, ghost, danger, subtle; sizes; loading), Field/Input/Select/Textarea/Checkbox with errors, Badge/StatusBadge, Card/DescriptionList, PageHeader with breadcrumbs, DataTable + Pagination, LinkTabs, StatCard, Modal and Drawer (native `<dialog>`, focus-trapped), Toasts, ConfirmAction (with mandatory reasons for sensitive actions), filters (search, select, date range with presets), Empty/Error/Notice/AccessDenied states, skeletons, single-series charts (one hue, tooltips) and ranked bars.

## Shell
Collapsible emerald sidebar (permission-aware, section sub-navigation), branch selector (incl. "All branches" for org-wide users), organisation switcher, global search (Ctrl K), online indicator, alerts menu, account menu. Mobile: drawer navigation.

## Module patterns
- **Dashboard:** KPI row → alert tiles → trends → rankings → recent activity.
- **POS:** dedicated full-screen layout; left: scan/search with stock and Rx badges; right: cart, totals, Hold/Clear/Pay. Keyboard: F2 search, F4 customer, F8 hold, F9/F12 pay, Enter = new sale. Barcode scanners work as keyboard input; camera scanning where `BarcodeDetector` exists.
- **Product detail:** tabs — Overview, Batches, Stock movements, Purchase history, Sales history, Pricing history.
- **Batch detail:** details, traceability summary, movement history, actions (release, quarantine, recall, recall everywhere, dispose).
- **Purchasing:** POs and goods receiving are separate flows; receiving supports batch split, free goods, short-delivery notice.
- **Workflows with approval** show who requested, who decided and why, and prevent self-approval.
- **Reports:** a standard header stating organisation, branch, period, currency, generation time and calculation method; print/PDF and CSV.

## Accessibility
Labelled controls, `aria-current` navigation, focus-visible rings, keyboard-first POS, native dialogs, colour never the only signal (icons + labels on status), contrast-checked palette. To do: full screen-reader audit and automated axe checks.

## Android
Bottom tabs: Home, Inventory, Scan, Alerts, More. Large touch targets (48 dp), one-handed layout, offline banners with cache times.
