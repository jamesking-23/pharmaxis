# Implementation status

_Last updated: 2026-11-30. Branch: `claude/pharmaxis-platform-architecture-u5ntoa`._

## Continuation record — improvement programme (2026-11-30)
Completed, tested and committed in this programme (cloud database has migrations 0010–0013; schema, policies and grants fingerprint-identical to local):
1. **Form input preservation** — ActionForm no longer resets fields on failure (all 21 forms); only passwords cleared. Password show/hide, live requirements, confirm password, friendlier auth errors; mobile login keeps email. (E2E `forms.spec.ts`)
2. **Organisation-local business dates** (migration 0010) — fixes Kampala 00:00–03:00 rejections and journal entries dated the previous day. (DB `local-dates.test.ts`)
3. **Barcode scanner** — expo-camera patched (centre metering instead of corner pixel, tap-to-focus, 1080p analysis); new scan UI with frame, scan line, torch, zoom, haptics, confirmation/cooldown, manual entry, recovery. Native patch compiled in Android build 2. **Not yet tested on a physical device.**
4. **Official icons** — Android icon/adaptive/monochrome/splash and web favicon/PWA icons from the PharmAxis mark (`scripts/generate-icons.mjs`).
5. **Multi-pharmacy accounts** (migration 0011) — always-visible switcher, create another pharmacy, leave, transfer ownership, co-owners, remove member, last-owner safeguards; Android duplicate-pharmacy bug fixed. (DB `multi-org.test.ts`, E2E `multi-org.spec.ts`)
6. **Profile photos** (migration 0012) — private bucket, self/admin managed; profiles self-update limited to name/phone (closed email-impersonation gap). (DB + E2E)
7. **Business hours + end-of-day reports** (migration 0013) — per-branch weekly hours, report settings, in-app preview/history, send-once claiming with retries, Edge Function `daily-reports` (Resend). **Email sending and the 15-minute schedule are not activated** (needs email provider approval; Edge Function not deployed).
8. **Android in-app updates** — automatic alert + More → App updates; in-app download with progress and package-installer hand-off; versionCode = CI run number. Installed builds 1–2 lack the updater: install the next build manually once.
9. **Backups** — nightly encrypted backup with restore verification (`.github/workflows/db-backup.yml`, `scripts/backup/*`, `docs/BACKUP-AND-RECOVERY.md`); verified end-to-end locally. **Inactive until `SUPABASE_DB_URL` and `BACKUP_PASSPHRASE` secrets are added.**

Next priorities: physical-device test of scanner and updater; UI/UX screenshot review pass (M5, not started); enable leaked-password protection (dashboard); email provider decision; per-ABI APK splits to cut the 118 MB universal APK; backup status visible to admins in-app; Supabase Pro + PITR before commercial go-live.

Legend: ✅ implemented and tested · 🟡 implemented, limited testing or partial scope · ⬜ not started / blocked

## Environment findings
- GitHub repository was empty → greenfield monorepo.
- Supabase: the pre-existing project ("strucal") is a different live product and was not touched. With owner approval a dedicated project **`pharmaxis`** (`gcytiqxbvaotppacjtil`, eu-central-1, free plan) was created and all migrations applied; the remote schema, policies and grants were verified identical to a local reset (see DEPLOYMENT.md). No data seeded.
- Vercel: project `pharmaxis` created (team `kkingg`), env vars for Preview/Development only. The first deployment was auto-targeted at production (repo default branch = dev branch) and failed at build for lack of production env vars — nothing published. A working preview was deployed by commit SHA (see DEPLOYMENT.md); automatic branch previews need the production branch changed in Vercel settings (owner action).
- Development and automated testing used a local Supabase stack (Postgres 17, Auth, Data API, Storage) via the Supabase CLI.

## Acceptance criteria
### Platform
| Criterion | Status | Evidence |
| --- | --- | --- |
| Web app builds and runs | ✅ | `next build` (≈70 routes); E2E against production build |
| Authentication works | ✅ | Sign-up → onboarding → dashboard (browser); sign-in in every E2E test; recovery/reset/callback routes implemented (email delivery untested locally beyond Supabase defaults) |
| Organisations and branches | ✅ | `create_organisation` bootstrap; branches CRUD; branch scoping tests |
| Users and permissions | ✅ | Roles, invitations, role matrix; DB + E2E permission tests |
| Database isolation verified | ✅ | `security.test.ts` (tenant, branch, role, anon) + catalogue checks (RLS on all tables, no anon execute) |

### Pharmacy operations
| Criterion | Status | Evidence |
| --- | --- | --- |
| Products managed | ✅ | Catalogue, pack units, barcodes, price history, CSV import; E2E creation |
| Batches received | ✅ | Goods receipts, opening stock; DB + E2E |
| Stock movements recorded | ✅ | Append-only ledger; invariant asserted after every DB test file |
| Expiry controls | ✅ | Sellability rule in DB; expiry page/report; tests 3–4 |
| FEFO allocation | ✅ | DB tests (split allocation, preferred batch, offline replay) + core tests |
| Purchasing | ✅ | PO approval → receive (short delivery) → payable → payment → return; DB + E2E |
| POS transactions | ✅ | Online/offline sales, split payments, discounts/overrides by permission; DB + E2E |
| Payments traceable | ✅ | Payments per sale, references, manual verification flag; journal |
| Refunds and reversals | ✅ | Quarantine on refund, reversal to original batch; DB tests |
| Prescriptions & dispensing | ✅ | Lifecycle, partial dispensing, dispensing register; DB tests; E2E Rx block |

### Finance
| Criterion | Status | Evidence |
| --- | --- | --- |
| Sales and payments reconcile | ✅ | Payment total = sale total enforced; journal balanced test |
| COGS from documented method | ✅ | Specific batch cost (FEFO allocations); reconciliation test |
| Gross profit tested | ✅ | Dashboard GP delta = revenue − batch cost; GL inventory = batch valuation |
| Expenses & payables traceable | ✅ | Expense record/void with reversing entries; supplier ledger |
| Reports match transactions | 🟡 | Financial figures computed from the journal; sales reports from sales tables; reconciliation tested for GP/trial balance/inventory, not for every report |

### Administration
| Criterion | Status |
| --- | --- |
| Staff permissions | ✅ |
| Branches isolated | ✅ |
| Audit records | ✅ (append-only, master data + sensitive actions) |
| Data exports | ✅ (reports, registers, stock, entity exports; CSV) |

### Platforms
| Criterion | Status | Notes |
| --- | --- | --- |
| Windows desktop build | ⬜ by decision | Deferred per updated strategy; PWA covers offline POS. See ROADMAP. |
| Offline POS & sync tested | ✅ | DB 10-hour multi-device outage test; E2E offline + restart + sync with real service worker |
| Android app builds and workflows tested | 🟡 | Redesigned to the selected **Material Pharmacy** concept (2026-12-02). Mobile typecheck and 15 tests pass; screens reviewed at 360/393/430 px through a React Native Web preview against the local database. The release workflow now launches the APK on an Android emulator at three sizes (`emulator-smoke`). Camera hardware, TalkBack and physical-device review still pending. |

### Quality
| Criterion | Status |
| --- | --- |
| Critical tests pass | ✅ 18 core + 66 DB + 16 E2E + 13 mobile = 113 passing |
| Security policies verified | ✅ (automated); independent review pending |
| Production build | ✅ |
| Error handling | ✅ friendly DB error mapping, error/empty states, server logging of failed queries |
| Documentation current | ✅ |
| No known critical data-integrity defects | ✅ none known (see limitations) |

## Module status
| Module | Status | Notes |
| --- | --- | --- |
| Auth & onboarding | ✅ | MFA not exposed in UI |
| Dashboard | ✅ | |
| Catalogue | ✅ | Brands managed via DB only (no brand admin screen yet) |
| Inventory | ✅ | |
| POS | ✅ | Browser printing only (80 mm CSS); no ESC/POS driver or cash-drawer kick; refunds online only |
| Purchasing | ✅ | Supplier invoice entry separate from GRN not built (invoice captured on GRN) |
| Customers & Rx | ✅ | Prescription attachments: storage bucket + column exist, upload UI not built |
| Finance | ✅ | Subledger + double entry; no bank reconciliation screen; cash movements via RPC only (no UI) |
| Reports | ✅ | 21 reports; PDF via browser print |
| Compliance | ✅ | Legal requirements intentionally unverified |
| Staff & branches | ✅ | |
| Settings & devices | ✅ | Receipt logo not supported |
| Android | 🟡 | Aurora native operations and secondary modules; physical-device validation pending — see `ANDROID-OPERATIONS-IMPLEMENTATION.md` and `ANDROID-ACCOUNT-3-IMPLEMENTATION.md` |

## Bugs found and fixed during testing (examples)
- Mobile navigation drawer hidden behind page content: it was rendered inside the sticky `backdrop-blur` topbar, which is a stacking context (z-30) and the containing block for `fixed` children, so the drawer was 64px tall. The existing `Sidebar` (`components/shell/sidebar.tsx`) now renders as the desktop rail at `lg+` and, below `lg`, as a fixed full-height drawer portalled to `<body>` at `z-[70]` with backdrop, Escape/outside-click/route-change/resize close, scroll lock, focus trap and safe-area padding. The topbar hamburger opens it via `openNavDrawer()`. `viewportFit: cover` set in the root layout.
- Journal balance check ran with caller privileges → cashiers' sales failed (made SECURITY DEFINER).
- POS Enter used stale search results under fast typing/scanners (now searches synchronously).
- Profile embeds failed silently → empty lists (migration 0009 + server error logging + E2E check).
- Blank optional numbers coerced to 0/NaN in forms (schema fix + tests).
- Online POS blocked sales on stale local stock (now server-authoritative online).

## Public website (`apps/site`) — in production
Concept 08 (Emerald & Gold) with the owner's changes (tilting product card beside inventory copy, barcode lookup section). Static build on its own Vercel project `pharmaxis-site` (public), production address https://pharmaxis-site-navy.vercel.app. Sign In links to the app's sign-in page (`APP_URL` in `apps/design-lab/src/content.ts`). Custom domain not bought yet.

## Emerald & Gold design system across the web app
The chosen concept now drives `apps/web`: tokens, self-hosted fonts (Manrope, Cormorant Garamond, JetBrains Mono), every shared component, the shell, sign-in/sign-up, onboarding, dashboard, POS and all module screens (they share the components). POS made responsive (tablet two-pane, phone single-pane with sticky cart bar). Reference: **docs/DESIGN-SYSTEM.md**. Verified: typecheck, lint, 18 unit, 66 DB and 16 E2E tests; screenshot review at 1440, 820 and 390 px.
- Official icons (favicon, PWA, Apple, Android adaptive + splash, website) recoloured to the gold tile with the emerald mark (`scripts/generate-icons.mjs`). The Android app picks them up in its next release build.

## Web app — in production
Released to production on Vercel project `pharmaxis` at https://pharmaxis-one.vercel.app (Supabase project `gcytiqxbvaotppacjtil`). Deployment protection: previews and per-deployment URLs require Vercel login; the production address is public. Owner action: in Supabase → Authentication → URL Configuration set Site URL to the production address and add `https://pharmaxis-one.vercel.app/**` to Redirect URLs, so confirmation and password-reset emails link to the live app.

## Website design laboratory (`apps/design-lab`)
Internal tool, not the public site. A single React page (esbuild → `dist/index.html`) holding 52 working homepage concepts, each with nav, hero, features, solutions/about, demo, pricing (no prices), FAQ, contact and footer, plus a floating WhatsApp menu. Previews run at desktop/laptop/tablet/mobile sizes via CSS container queries. Gallery: search, category filter, sort, favourites, shortlist, compare 2–4, choose a preferred direction, per-concept notes. Choices are saved to localStorage and to the artifact database doc `lab/state`.
- Copy comes only from `src/content.ts` (official description). WhatsApp numbers and the prefilled message live only in `CONTACTS` / `WHATSAPP_MESSAGE` there.
- Build: `pnpm --filter @pharmaxis/design-lab build`; `dist/local.html` is a full document for local browser testing.
- The production marketing site is **not** built yet: it waits for the owner to choose a concept.

## Android redesign — Material Pharmacy (concept 4, selected 2026-12-02)
- Light Material Design 3 theme (`apps/mobile/src/lib/theme.ts`) applied to every screen through shared tokens; vector icons (`react-native-svg`, `src/components/icons.tsx`) replace text glyphs.
- Floating pill navigation: Home · Sell · Inventory · Others. Inactive items show only an icon; the active item's pill turns green, reveals its label and springs wider while the other icons shift. Purchase Orders moved from the bar into Others.
- Header: "<Screen> · <Branch> ⌄" (branch sheet), Online/Offline chip, vector bell with alert count.
- Others: 3×3 tile grid (Purchase Orders, Suppliers, Stocktake, Expiry Alerts, Sales Reports, Approvals, Customers & Rx, Cash & Till, Settings) with live badges, then secondary modules, profile, pharmacy switcher, updates and sign-out. New screens: Approvals, Stocktake (read-only list; counting stays on the web), Cash & Till (session list; open/close stays on Sell).
- Home: search bar, greeting, assist chips, tonal sales card with 7-day bars, KPI tiles, expiry and stock list, "New sale" extended FAB.

## Staff logins (system email + PIN) — 2026-12-02
See `docs/STAFF-LOGINS.md`. Web: Add staff, Reset PIN, Login as staff, remembered login, 10-hour idle sign-out. Android: Login as staff with PIN keypad, remembered login, 5-minute idle lock for staff sessions. Tests: 5 DB tests (provisioning guard, lockout, reset, suspended, no client access to hashes), 5 core unit tests, web E2E `staff-login.spec.ts`. **Not yet deployed:** migration 0014 and the `staff-auth` function need owner approval to apply to production.

## Round 3 — end-to-end functionality (2026-12-02/03)
- **Staff logins live** on `name@pharmaxis.ug` (migration 0014 + `staff-auth` function deployed to production).
- **Speed:** web functions pinned to Frankfurt (`apps/web/vercel.json`, same region as the database), session read from local JWT claims, instant loading skeleton.
- **Sidebar:** collapsed rail expands over the page on hover, focus or tap.
- **Units (box / strip / tablet):** stock counted in the base unit; packs are `product_units` (Strip = 10, Box = 100). New products (web and Android) are created with their pack ladder in one transaction (`create_product`); the POS sells by Box, Strip or unit with availability shown; stock lists show "3 Boxes · 4 Strips · 6 tablets" (`packBreakdown`).
- **Android:** Add product (pack builder, barcode scan, opening stock in any unit), scanner "Add as new product", every product listed including out of stock (`v_branch_stock`), business report with PDF export, live sale notifications for owners/managers, Reorder low stock → purchase order. Fixed endless reload loops on ~20 screens (unstable branch-scope dependencies).
- **Reports:** `business_report` — sales, refunds, profit/margin, daily and hourly sales, payments, top products and slow movers, categories, staff (discounts, price overrides, refunds), cash tills and variances, stock value, low/expiring/expired, losses, purchasing and payables, expenses. Web page `/reports/business` with CSV/PDF/print; Android `Business report`.
- **Purchasing:** `reorder_suggestions` prefills an order with everything at or below reorder level and the most common last supplier (web and Android).
- **Import:** one "Stock list" sheet (products + packs + stock, loose headers, dates like 30/06/2027, preview with row errors) — `/inventory/import`.
- **Mobile money:** labelled "Mobile money transaction ID" (required by default).
- **Android size:** R8 minification + resource shrinking; release APKs are ARM-only (x86 was only for emulators).
- **Android E2E:** `.github/workflows/android-e2e.yml` builds against a local seeded Supabase and drives the app on an emulator with Maestro (`apps/mobile/e2e/owner-and-staff.yaml`).

## WhatsApp stock bot — removed 2026-12-04
Built on 2026-12-03 and removed at the owner's request (Meta business verification was blocking delivery). Migration 0019 drops its tables, functions and Vault token; 0018 stays in history.

## Offline, pickers and Android stability — 2026-12-04
- **Web offline:** service worker v2 saves every signed-in page that is opened (newest 60) and serves the saved copy offline (exact URL → same page without query → section → `/offline`). An offline banner shows across the app. Saved pages are deleted on sign-out and on pharmacy or branch switch. E2E: `e2e/offline-pages.spec.ts`.
- **Android offline:** the session restores the cached pharmacy context (org, permissions, branches) whenever the network is unavailable. Before, `getUser()` returned no user offline and every screen stayed empty. The stored session is kept when the token cannot refresh offline. Sign-out works offline (local). `expo-network` gives instant Online/Offline detection; the cache answers immediately while offline, and data reloads when the connection returns.
- **Android stability:** "Back to inventory", scan results, "Open POS" and similar buttons return to the existing screen (`dismissTo` / `replace`) instead of stacking new copies of the tab layout and camera, which piled up memory and caused "app isn't responding". The camera is released before navigating away from a scan. Realtime channel topics are unique per subscription. A root error boundary shows "Try again" instead of closing the app.
- **Pickers:** Android date and time fields open the system calendar/clock (`@react-native-community/datetimepicker`): receiving expiry, invoice date, expected delivery, opening-stock expiry, prescription date, compliance follow-up, finance and report ranges, business hours. On the web, clicking anywhere on a date/time field opens the browser picker.
- **Dropdowns:** inventory filter (All first, default), report table selector and prescription status filter.
- **Feedback:** light haptic on navigation pills, buttons (including Charge/Confirm payment) and New sale. A 0.12 s beep and a vibration tick play the moment the scanner captures a code (`expo-audio`, `assets/sounds/scan-beep.wav`).
- These changes add native modules (expo-network, expo-audio, datetimepicker), so they need a new Android build (APK), not an over-the-air update.
- **Follow-up (same day):** one scan adds exactly one item on web and Android. Web ignores a scanner's second Enter (CR + LF); Android handles each scan once (`scanId`). The POS reloads products and stock when opened, when the tab or window regains focus, and after each online sale, so new products and sales show without a page reload; the Android inventory tab reloads on focus. Dates display DD/MM/YYYY everywhere: web `fmtDate`, the new `DateInput` (DD/MM/YYYY field that opens the browser calendar; the value stays ISO), and Android `fmtDate`/`fmtDateTime` and `DateField`.

## Profit % pricing and Price variations — 2026-12-04
- **Profit % on new/edited products** (web product form, Android Add product): choose "Typing the price" or "Profit %". Profit % mode needs the purchase price (shown only to roles that can see costs) and fills the selling price as `purchase price × (1 + profit %/100)`, rounded for the currency (`priceFromMarkup` in `@pharmaxis/core`). The form still submits a plain selling price.
- **Price variations** (web `/inventory/price-variations`, linked from Stock overview; Android screen from the Inventory tab, `products.manage` only): filter by category, "Edit for all" shows ticked boxes beside every product, untick products to leave alone, choose Increase/Decrease and a %, preview new base and pack prices, apply.
- Database: migration `20261205000020_bulk_price_adjustment.sql` — append-only `price_adjustments` (client request id = idempotency key, parallel FK to profiles) and `bulk_adjust_prices(p_org, p_request_id, p_pct, p_product_ids, p_category)` (SECURITY DEFINER, `products.manage`, only this org's active products, base and active pack unit prices scaled together, currency rounding matching `currencyDecimals`, audited; price history via the existing trigger). Range −99 % … +1000 %, never 0.
- Tests: `packages/core/test/pricing.test.ts`, `packages/db-tests/test/price-variations.test.ts`, `apps/web/e2e/price-variations.spec.ts`.

## Add-product parity, info icons and full QA pass — 2026-12-05
- **Add product, web = Android.** Web "New product" now asks "How is it sold?" (Tablets, Capsules, Sachets, Bottle, Tube, Vial / ampoule, Piece / device, Other… — `SELL_FORMS` in `@pharmaxis/core`, shared with Android), shows strips/boxes only for packable forms with a live "1 Box = 10 Strips = 100 capsules" preview, prices per base unit with suggested strip/box prices, and a **Batch and expiry** card. Android dropped "Stock on hand" (opening stock is entered by receiving goods or the import page) and gained a Category picker and the "Controlled" classification.
- **Batch and expiry on the product.** Migration `20261205000021_product_batch_expiry.sql` adds `products.initial_batch_number` and `initial_expiry_date` (readable by all staff; `create_product` refuses a past expiry with `expiry_in_past`). Stock still enters only through receipts and the ledger: the values pre-fill the first goods receipt for that product (web and Android; a past expiry is not pre-filled) and show on the product page.
- **Info icons everywhere.** A superscript (i) next to every input, filter, KPI, card and page title on the web (hover or focus shows it, click pins it, Escape closes) and next to labels, KPIs, tiles and inputs on Android (tap opens a small card). Text lives in one place: `packages/core/src/help-text.ts` (`helpFor(label)`); rule descriptions were checked against the database functions.
- **QA fixes found by the new crawl (`apps/web/e2e/audit.spec.ts`):** forms could be submitted twice by a fast double click (synchronous lock in `ActionForm`); the business report showed a raw `permission_denied` to cashiers (now the access-denied page); error boxes now always show friendly text; access-denied pages have a real page title, plain-language permission names and a link back; malformed record links return "not found" instead of a database error (`recordId` in `lib/query.ts`); Add staff no longer overwrites a login name the admin typed with the delayed suggestion; POS lists sellable products before out-of-stock ones; POS has an accessible page title.
- **Crawl coverage:** every page as owner and as cashier, every page at phone width (no sideways scrolling), every internal link on every page (none broken), unknown-record pages, weird input (Unicode/emoji/quotes/HTML in names, negative prices, double-click).
- Not verifiable in the build sandbox: the staff-login E2E (the local edge-function container cannot download its dependencies through the sandbox network). The Android UI was checked by typecheck and unit tests only — no emulator is available here.

## Android: Roles screen removed, chip rows fixed — 2026-12-05
- The Roles & permission matrix screen is removed from the Android app (More tile, Staff button and route). Roles are managed on the web app (Staff → Roles); Android still shows and assigns a member's roles on the Staff screen.
- Horizontal chip rows (Compliance tabs, Reports, dashboard chips, branch hours) no longer get squashed by the list below them, which had cut off their text.

## Android: help icons removed — 2026-12-05
- At the owner's request the (i) help icons are removed from the Android app (the web app keeps them). This also fixes page titles such as "Compliance" being cut off: the icon wrapper was allowed to shrink in screens whose list fills the rest of the page.

## Required manual actions from the owner
1. ~~Dedicated Supabase project~~ — done. Set Auth → URL Configuration: Site URL and redirect URLs (`https://<preview-or-prod-host>/auth/callback`, `/auth/confirm`) in the Supabase dashboard.
2. Vercel: change the production branch (Settings → Environments → Production → Branch Tracking, e.g. `main`) so the dev branch builds as a preview; then redeploy. Production only after review.
3. Provide SMTP credentials for auth emails (via Supabase dashboard) and a domain when ready.
4. Android: create and safeguard an upload keystore and add the `ANDROID_UPLOAD_*` repository secrets so release builds are Play-ready.
5. Engage a pharmacist/regulatory adviser to verify Ugandan requirements.

## Next-step checklist
See `ROADMAP.md` → "Next — to reach commercial release".

## Stock quantity when adding a product (web + Android)
- Migration 0022 `create_product_with_stock`: creates the product and, when a quantity is given, posts it as opening stock (batch + ledger movement + journal) in the same transaction. Quantity arrives in the smallest unit; cost is the product's purchase price (0 when none was entered). Needs `products.manage` and `inventory.receive` on the branch; an expiry date is required when the product needs one.
- Web Add product: last card "Stock being added": quantity, "Counted in" (smallest unit / strips / boxes, following "How is it sold"), branch when more than one. The server action converts to the smallest unit.
- Android Add product: same section at the end (quantity, counted-in chips, branch dropdown when needed).
- Tests: `db-tests/test/product-with-stock.test.ts`; E2E `price-variations.spec.ts` (2 boxes of capsules → 200 in stock).

## Edit a saved product, including its stock (web + Android)
- Migration 0023 `edit_product_stock(product, batches, add, note)`: one transaction. A changed quantity becomes a "count correction" stock adjustment per branch (ledger + journal), never a direct edit. The approval rule still applies: it posts at once when the editor could approve it themselves (owner, or self-approval allowed, with `inventory.approve_adjustment`), otherwise it waits in Adjustments. Batch number / expiry corrections need `inventory.manage_batches` and are audited. "Add more stock" posts a new opening-balance batch (`inventory.receive`). A quantity that changed since the screen loaded is refused (`stock_changed_since_loaded`).
- Web Edit product: new "Stock" card (each batch's number, expiry, quantity; reason; add more stock counted in units/strips/boxes).
- Android: new `product/edit` screen (details, prices, pack prices, extra barcode, purchase price, default batch/expiry, and the same stock editing), opened from the product screen's "Edit product and stock" button.
- Tests: `db-tests/test/edit-product-stock.test.ts`; E2E in `price-variations.spec.ts`.

## Android Add / Edit product match the web form
- Android Add product now has every web field: product type, product code (SKU, automatic when empty), active ingredients, brand, "Other…" sell form (custom base unit + dosage form), "Batches require an expiry date", reorder quantity, tax rate, notes, and the web's classification wording. Cards follow the web order: Identification → How is it sold / pricing → Stock control → Dispensing controls → Batch and expiry → Stock being added.
- Android Edit product has the same fields.

## Agreed prices, lowest selling price, barcode edits, error banners, keyboard — 2026-12-07
- **Bug fixed:** an Administrator assigned to one branch could not save a product (the product functions checked `products.manage` organisation-wide only, while the tables accept it from any branch). `app.require_permission` now treats `products.manage` like the table policies. Settings and staff management stay organisation-wide (test).
- **Agreed price at the till (web + Android):** sellers with the discount (or price-override) permission type the price agreed with the customer. Never below the owner's *Lowest selling price* (new optional product field, web + Android add/edit), or the purchase cost when none is set; owners exempt. Enforced in `complete_sale` (migration 0024, `price_below_minimum`; offline sales become sync conflicts). The POS snapshot carries `min_price`, not the cost.
- **Barcodes can be corrected later:** the edit form lists every barcode (web + Android); change one, clear it to remove it, or add a new one.
- **Errors as banners:** web forms show the error as a banner at the top of the form (scrolled into view) as well as the toast; Android product forms show a floating error banner over the screen.
- **Keyboard no longer covers the Android app:** edge-to-edge Android does not resize for the keyboard, so every screen and every bottom sheet now pads for it; the tab bar hides while typing.
- Tests: `agreed-price.test.ts` (8 DB tests), E2E for barcode edits / lowest price / banner.

## Android updates download in the background — 2026-12-07
- The in-app update used to download inside the app, so leaving the screen or closing the app stopped it. Updates now download through Android's system download manager (local Expo module `apps/mobile/modules/apk-download`): the download carries on in the background, shows progress in the notification shade and resumes after a network drop. Reopening the app picks the download up again, verifies its size and offers Install. Builds without the module fall back to the old in-app download.

## Import fix, original owner, required categories, Android import — 2026-12-07
- **Import did nothing (web).** The `(i)` help button sat inside the file picker's `<label>`; a label activates its first labelable child, so clicks opened the help tip instead of the file picker. The help icon now sits outside the label (`htmlFor` + input id) on both import tabs (same fix on the price-variations percentage label). The picker accepts all CSV MIME types phones use, and Excel/PDF files get a clear "save as CSV" message.
- **Android import.** New *Import stock list* screen (Inventory → Import, `expo-document-picker`), same format and rules as the web. The save logic is shared: `saveStockList` in `packages/core/src/stock-import.ts` (used by the web action too).
- **Principal owner** (migration 0025): `organisations.principal_owner_id`, backfilled from the creator or the longest-standing owner; `app.guard_principal_owner` in `remove_member`, `set_member_status`, `set_member_roles`, `reset_staff_pin`, `app.can_manage_profile`; full transfer by the principal moves the position. Web staff list shows "Original owner" and hides actions on them; Android labels them.
- **Category required** (migration 0025 trigger + `productSchema`): web product form uses `CategorySelect` ("+ New category…" creates it inline via `addCategoryInline`); Android uses `CategoryPicker`; both import formats require a Category column/value.
- Tests: `principal-owner.test.ts` (DB), core schema/stock-list tests, `e2e/import-category.spec.ts`.

## User manual v1.0 — 2026-12-08
- `docs/manual/PharmAxis-User-Manual-v1.0.docx` and `.pdf`: 23 chapters, 131 pages, 107 annotated screenshots from the running web app and Android emulator; every module, 12 end-to-end workflows, roles and the 48-permission matrix (generated from the seed and `permissions.ts`), settings, offline, security, troubleshooting, known limitations, glossary. Generator in `docs/manual/source/`.
- Android screenshot tour (`apps/mobile/e2e/manual-screens.yaml`) runs read-only in CI before the main flow. In run 48131736016 it captured sign-in and Home, then the app was no longer in the foreground after Alerts → Inventory — to be investigated with the Android stability work.
- The main Android E2E flow in that run stopped at the Add product step (`Price per tablet`); the flow may need updating for the required category field.
- `apps/web/e2e/price-variations.spec.ts` now picks the DEMO organisation explicitly (it picked an arbitrary org in CI).
- `docs/OFFLINE-SYNC.md`: Android section corrected (the POS has an offline outbox).

## Setup checklist links, ownership follows roles, daily report download — 2026-12-08
- **Setup checklist:** "Start" on the new-pharmacy checklist bounced back because the app layout redirected every page to `/onboarding` until setup was finished. Only the dashboard redirects now, so each step opens its page (E2E: `multi-org.spec.ts`).
- **Ownership follows the Owner role (migration 0026):** changing a co-owner's roles (e.g. Owner → Cashier) left `memberships.is_owner = true`, so the person kept every permission and the "Owner" tag. `set_member_roles` now sets ownership from an organisation-wide Owner role; the original owner must keep it and the last owner cannot lose it; the Owner role cannot be branch-scoped. The migration repairs existing stale owners (never the original owner, never leaving a pharmacy ownerless). DB test: `owner-follows-roles.test.ts`.
- **Daily report on demand:** Settings → Hours & daily report has a day picker with **Download** (HTML file, same as the email) and **Print / save as PDF** (`/settings/daily-report/download?date=…[&view=1]`). The renderer lives in `packages/core/src/daily-report.ts`; a unit test keeps it identical to the Edge Function's copy.

## Help & Support centre (web) — 2026-12-08
- **Where:** the **?** button in the top bar and on the POS (or press `?`), Settings → **Help & Support**, account menu → **Help & Support**, and `/help`.
- **Content** comes from the user manual's chapter sources (`pnpm help:content` → `packages/core/src/help-center/manual-content.ts`): 23 chapters, 107 sections as articles, the manual's 104 screenshots (`apps/web/public/help/img/*.webp`), chapter 20's known problems and FAQs, and the glossary. No feature is described that the manual does not describe.
- **Search** (`packages/core/src/help-center/search.ts`) covers modules, articles, sub-sections, guided tours, known problems, FAQs, all error messages (mapped to the right section), field help and the glossary. It tolerates typos (edit distance), partial words and synonyms ("money back", "momo", "register drug"). Unit tests: `packages/core/test/help-center.test.ts`.
- **Contextual help:** the ? panel opens on the module of the current page (e.g. Inventory → Inventory help), with its articles, tours and support links.
- **Guided tours** (`?tour=<id>` on the real page): find your way, make a sale, purchase order, receive goods, add product, add staff, report a problem. A tour spotlights real controls with Back / Next / Skip / Esc and covers the page so nothing can be clicked or saved. Tours that need a permission are offered only to people who hold it. E2E checks every tour finds every target.
- **Report a problem** (`/help/report`): category, module, description, trying to / expected / actual, up to 3 attachments (PNG, JPEG, WebP, PDF, text; 5 MB each; private bucket `support-attachments`), technical details (app version, build, page with record IDs removed, browser, screen, language, time zone, connection, recent error messages with emails, phone numbers, tokens and IDs redacted). The person reviews everything and must consent before sending; the database keeps only whitelisted diagnostic keys (`app.clean_support_diagnostics`). Reference `PX-YYMMDD-XXXXX`; resending is idempotent (`client_ticket_id`); 20 reports per person per day.
- **My requests:** status, conversation, attachments; owners also see their staff's requests. Support replies are signed "PharmAxis Support".
- **Support console** (`/help/admin`, PharmAxis staff only — `platform_staff`): request queue for every pharmacy with status filters, replies and status changes; help feedback (helpful / not helpful, comments, suggested topics); help content: edit or add articles, mark them outdated (with a note), hide them, keep drafts. Every save writes a revision. Ordinary pharmacy users, owners included, cannot edit help content.
- **Contact:** only channels configured with `NEXT_PUBLIC_SUPPORT_*` are shown (see `DEPLOYMENT.md`); none are configured yet.
- **Manual v1.1** adds chapter 23 (Help & Support) and the daily report download; served at `/help/PharmAxis-User-Manual.pdf`.
- **Database:** migration `20261209000027_help_support_centre.sql` (applied to production 2026-12-09 as `help_support_centre_a`/`_b`). DB tests: `help-support.test.ts`. E2E: `apps/web/e2e/help.spec.ts` (search, panel, every tour, report with consent and sanitised diagnostics, support console, authorisation, phone layout).
- **Note on generated types:** `pnpm db:types` loses the nullable `p_id`/`p_invoice_*`/`p_notes`/`p_po`/`p_expected_date` args of `save_goods_receipt` and `save_purchase_order`; they were restored by hand.
- **Email notifications** (Edge Function `support-notify`, 2026-12-09): a new request or a customer reply emails the support team (`SUPPORT_NOTIFY_EMAIL`, else `platform_staff` with the support/admin role); a support reply emails the reporter (not staff system accounts). Emails carry only the reference, title, pharmacy and a link — no description, messages or diagnostics. Idempotent per message; best-effort (never blocks the action); needs `RESEND_API_KEY`.

## Help & Support centre (Android) — 2026-12-09
- **Where:** the **?** button in the tab header and in the header of every other screen (opens Help for that screen), Others → **Help & Support**, Settings → **Help & Support**.
- **Screens** (`apps/mobile/src/app/help/`): home (search, help for this screen, recently viewed, guided tours, common tasks, modules by group, FAQs, manual, contact, suggest a topic), module, article (manual blocks with the real screenshots loaded from the web app, tables as cards, section links, "Show me on the screen", feedback, related articles, breadcrumbs), troubleshooting (quick checks per problem kind, known problems, FAQs), report a problem, My requests, request detail (conversation, attachments, reply, close/reopen).
- **Same content and search as the web** (`@pharmaxis/core/help-center`, platform `android`); editors' changes are loaded from `help_articles` and cached for offline reading. Pictures need a connection; articles read without one.
- **Guided tours** (`src/lib/tour.tsx`): sell, add product, check expiry, report a problem. The guide opens the real screen and explains each step with Back / Next / Skip / Close (hardware back closes it). The screen behind is dimmed and cannot be tapped, so a guide never acts. Offered only to people whose role allows the task.
- **Report a problem:** same RPCs, limits, consent step and reference as the web; diagnostics are app version and build, screen (IDs removed), device model, Android version, language, time zone, connection and recent on-screen error messages (redacted, remembered by `FloatingError`). Up to 3 attachments via the document picker.
- **Contact:** only `EXPO_PUBLIC_SUPPORT_EMAIL` / `_WHATSAPP` / `_HOURS` that are set at build time are shown; none are set. The manual PDF opens from `EXPO_PUBLIC_HELP_SITE_URL` (default: the production web app; `proxy.ts` now serves `.pdf` without sign-in).
- **Tests:** mobile typecheck and unit tests; Metro/Hermes release bundle; Maestro flow `apps/mobile/e2e/help.yaml` (? button, typo search, module, article, tour Next/Back/Close, report with consent and reference, request detail) runs in the Android E2E workflow.

## Fixes — 2026-12-09
- Android E2E `owner-and-staff.yaml`: Add product now creates a category with "+ New category…" (category became required on 7 Dec) and scrolls to "Price per tablet".
- Support email notifications (see the web Help & Support section); called from the web server actions (`after()`) and from the Android report and reply screens.
- Production (2026-12-09): help-centre migration applied, Edge Function `support-notify` deployed (JWT required), web deployed (dpl_6tTxv7CPeS7JpBqECPrc2NUCmywX). Not configured yet: `RESEND_API_KEY`/`SUPPORT_NOTIFY_EMAIL` secrets for `support-notify`, `NEXT_PUBLIC_SUPPORT_*`/`EXPO_PUBLIC_SUPPORT_*` contact channels, and no `platform_staff` rows.
- Web E2E `profile-photo.spec.ts` waits for the uploader's `data-ready` hydration marker instead of retrying uploads.
- 2026-12-10: the principal owner's account was granted `platform_staff` role `admin` in production (support console + help editing; receives support emails via the staff fallback). Resend is still in test mode (no verified domain), so email reaches only the Resend account owner; daily reports to other recipients fail with 403 until a domain is verified and `REPORT_FROM_EMAIL`/`SUPPORT_FROM_EMAIL` use it.

## Fixes — 2026-12-12
- **POS receipt printing:** the receipt was printed from inside the sale dialog, so the dialog's height, scrolling and centring clipped it (items after the first few and the totals were cut off) and placed it mid-page. A copy is now rendered directly under `<body>` and is the only thing printed, 72 mm wide from the top-left (works on 80 mm thermal rolls and A4).
- **Info (i) tips inside dialogs** (e.g. Record expense → Payee) opened behind the dialog: native `<dialog>` sits in the browser top layer. Tips are now shown as manual popovers, which join the top layer above the dialog.
- **POS browsing without search** listed only the first 40 products (all starting with "A"). Web: every product, sellable first and A–Z, 100 at a time with "Show more", plus an A–Z bar (letters with no products are disabled; "#" for names starting with a number or symbol). Android Sell: the browse list was capped at 60; it now lists every product (virtualised) with the same A–Z bar.
- **Offline pages never opened before:** the service worker (v3) now saves every page in the signed-in person's menu, plus Help and Account, in the background (one at a time, at most every 30 minutes per tab, starting 4 s after a page loads), together with the scripts and styles each page references. Opening, say, Inventory → Expiry offline now shows the saved copy instead of "You're offline". Saved pages are still deleted on sign-out and pharmacy switch. E2E: `offline-pages.spec.ts`.
- **Android parity:** Alerts, Cash sessions and Stocktakes are fetched in the background after sign-in (5 s delay, at most every 30 minutes, only for branches the person may view), and every tab screen is mounted at start-up, so they show cached data offline even if never opened. The Android receipt prints at 72 mm with 4 mm margins and the sale date. The (i) tip fix is web-only (Android tips are bottom sheets).
- **CI:** the offline POS E2E read the receipt number from the hidden print copy, where `innerText` runs lines together; it now reads the visible dialog.

- **POS stock shortages shown before paying:** cart lines that need more units than the terminal's stock picture shows (several lines of one product counted together) are marked in red with "N units short · only M in stock" and a "Sell M instead" shortcut (web), and listed in a summary above the total. If the server still refuses a sale for stock, the message names each short item and the stock picture refreshes. Same on Android Sell (red lines, summary banner, named error). E2E: `pos-offline.spec.ts`.

- **Clear notifications:** the bell menu (web) and the Alerts screen (Android) have a Clear button. Operational alerts are live stock counts, so clearing remembers the counts seen (web: localStorage, Android: local cache `pref:px.alertsSeen:<org>|<branch>`); the badge then counts only alerts that are new or have grown. Cleared alerts can be shown again (web) and the Android list still lists everything. Rules: `packages/core/src/alerts-seen.ts` (tested). E2E: `alerts-clear.spec.ts`.

- **Staff row actions in one ⋯ menu (web):** Roles, Photo, Reset PIN, Make co-owner, Transfer ownership, Suspend/Restore and Remove moved from a block of buttons into an options menu (`components/ui/action-menu.tsx`, a top-layer popover so the table never clips it; arrow keys and Esc work). Each item opens the same confirmation dialog as before (`ConfirmAction` and `ResetPin` gained a controlled mode). Android staff cards already show only two buttons, so they are unchanged. E2E: `staff-menu.spec.ts`.

## Festive theme — 2026-12-12 (replaces the first holiday theme)
- **Schedule** (`packages/core/src/holiday.ts`, device local time, tested): 1–25 Dec Christmas; 26–31 Dec "Wish you a Happy New Year"; 1–2 Jan "Welcome to the New Year…" with fireworks when the platform opens (once per day per browser tab session); from 3 Jan 00:00 the default UI and no toggle. The 31 Dec pre-New Year phase runs to midnight (no gap between 23:00 and 00:00).
- **Toggle:** "Festive theme" switch in the Notifications (bell) menu, saved per browser (`localStorage["px.holidayTheme"]`), hidden outside the window. Android: same switch on the Alerts screen, saved on the device.
- **10 design samples** (`apps/web/src/components/festive/samples.ts`): Evergreen, Candlelight, Nordic Frost, Gold Foil, Ribbon & Bow, Paper Cut, Starlit Night, Minimal Line, Garland, Confetti Pop. Each has a look for all three phases. Animations (snow, fairy lights, sparkles, stars, shimmer, garland, confetti, streamers) stay inside the greeting banner; cards get only a thin top edge; figures, inputs, tables and buttons are untouched. Fireworks are a short full-screen canvas with a soft dim, never blocking clicks. Everything stops for `prefers-reduced-motion`.
- **Preview:** open any signed-in page with `?festive-preview=1` (optional `&phase=christmas|prenewyear|newyear&sample=1-10`) for a floating switcher (Sample 1–10, Xmas / Pre-New Year / New Year Fireworks, Replay fireworks, Exit). Preview is per browser tab and changes nobody's setting.
- **Chosen designs (owner's pick, 12 Dec):** Christmas = 10 Confetti Pop, pre-New Year = 10 Confetti Pop, New Year = 3 Nordic Frost (`FESTIVE_CHOICE` in `samples.ts`). Preview starts on these.
- **Page decorations** (modelled on the owner's reference mock-up): one shared set of drawings in `packages/core/src/festive-art.ts` (shape data, tested) drawn by the web (CSS backgrounds from `components/festive/styles.tsx`, inline `ArtSvg` for the banner scene) and by Android (`components/festive-art.tsx`, react-native-svg). Per phase: a garland along the top of every page (pine with baubles/bow/lights; gold bunting; frost and icicles), a hat on the page title (Santa hat; party hats), a corner ornament on each KPI card (holly, candy cane, bow, gift + snow cap; star, party popper, champagne, midnight clock; snowflake, firework, balloon, star), an illustrated empty state (gift, snow globe, tree, stocking; …), a scene in the greeting banner, faint flakes/sparkles behind the cards, and a wish after the dashboard greeting. All of it hangs off `html[data-holiday]`, sits on edges and corners only (card sub-lines get right padding so text never runs under an ornament), and is hidden when printing. Android Home gets the garland, title hat, wish line, snow cap, KPI ornaments, the new greeting card with its scene, and the illustrated empty states.
- E2E: `holiday.spec.ts` (toggle, chosen design, decorations present and removed when off, schedule boundaries, fireworks once per day, preview).

## Automatic cash sessions and terminal registration (12 Dec 2026)
- Migration `20261212000028_auto_cash_session_and_terminals.sql`: `cash_sessions.auto_opened`, `ensure_cash_session`, `set_cash_session_float`, `ensure_pos_device`. DB tests: `packages/db-tests/test/auto-session-terminal.test.ts`.
- Web POS and Android Sell: the cashier's session opens by itself (toast/banner says so) and the close dialog shows the starting cash with a "Change starting cash" option. Terminals register themselves on first sync (web name like "Chrome on Windows", Android `Android <model>`); a revoked terminal stays off until a manager re-registers it.
- E2E `pos-offline.spec.ts` now expects the terminal to be registered without a manual step.
- Android greeting card now has the web banner's moving effects (`components/festive-effects.tsx`): confetti + snow (Christmas), confetti + streamers (pre-New Year), twinkling stars + sparkles (New Year). Native-driver animations; frozen when Android "Remove animations" is on.

## Automatic Android updates (13 Dec 2026)
- `modules/apk-download`: quiet downloads (`start(..., quiet)`, no notification) and `installSession` (PackageInstaller session; `USER_ACTION_NOT_REQUIRED` on Android 12+). `canInstallSilently` is true once the app is its own installer of record, which every in-app install now makes it.
- `lib/updates.tsx`: with "Update automatically" on (default, More → App updates), a found update downloads quietly and installs only after the app has been in the background for 2 minutes with no hold set. The POS holds installs while a cart, the charge sheet or an uncertain charge is open (`setUpdateHold`). If Android would still ask, nothing is shown in the background; the usual prompt appears next time. Manual "Check for updates" is unchanged.
- First automatic install needs one ordinary in-app install of a build with this code (Android records the installer then). Android installs replace the app process; the app is not reopened by itself, so the next launch is the new version.

## POS Enter key and receipt slogan (15 Dec 2026)
- Web POS Take payment: Enter completes the sale when the payment is valid (it used to press the focused close button). Payment-method and quick-amount buttons and Back keep their own Enter; the dialog opens in the cash-received field.
- Migration `20261215000029_receipt_slogan.sql`: `organisation_settings.receipt_slogan` (≤120 chars). Set in Settings (web and Android); printed in italics under the pharmacy name on web and Android receipts. Android receipts now also print the receipt header and footer. DB test: `receipt-slogan.test.ts`.


## Cash sessions retired (19 Dec 2026)
- Migration `20261219000030_retire_cash_sessions.sql`: `complete_sale` / `refund_sale` no longer require an open session for cash (a closed or foreign session sent by an older app is ignored, not an error); `ensure_cash_session` is a no-op returning null; open sessions are closed with counted = expected and no variance journal.
- Web POS: session button, "no cash session" warnings and the cash-lock in Take payment removed; menu entry "Cash sessions" removed (page kept for history); refund hint removed; daily report hides the empty sessions section.
- Android: session chip, session modal, cash-lock and refund drawer lookup removed; "Cash & Till" removed from More (screen kept).
- Help tours/text updated. The User Manual and its generated help chapters still describe sessions: to be rewritten.

## Purchase price from box price (19 Dec 2026)
- Purchase price inputs (web product form, Android new/edit product) accept a plain number or a calculation such as `22000/12` (box price / units per box); the per-unit price is shown as you type and saved. Shared parser `parseAmountExpression` in `packages/core/src/pricing.ts` (also accepts `*`/`x`, commas; 2 decimals; rejects division by zero).

## Custom domain (19 Dec 2026)
- `pharmaxis.shop` (+ `www` → 308) serves the website (Vercel project `pharmaxis-site`); `app.pharmaxis.shop` serves the web app (project `pharmaxis`). DNS at Hostinger: A `@` 76.76.21.21, CNAME `www`/`app` cname.vercel-dns.com. Old `*.vercel.app` addresses keep working.
- Website sign-in links, canonical URLs, email links (Edge Function `APP_URL` default) and Android help links now use the new addresses.
- Email: `pharmaxis.shop` is a verified Resend sending domain (Hostinger DNS: TXT `resend._domainkey`, CNAME `rsend` → rsend-euw1.forge.rmta.net, CNAME `send` → send.forge.rmta.net). Default senders: `reports@pharmaxis.shop` (daily reports) and `support@pharmaxis.shop` (support emails). Edge Functions `daily-reports` (v4) and `support-notify` (v3) redeployed; a test daily report was delivered on 19 Dec 2026.
- Android build 66 (released from this commit range) uses the new help address.
- Owner action still open: Supabase → Authentication → URL Configuration → Site URL `https://app.pharmaxis.shop`, add `https://app.pharmaxis.shop/**` to Redirect URLs.

## Android: three-button navigation bar (19 Dec 2026)
Android 15+ draws apps edge-to-edge, under the navigation bar. On phones with the three-button bar (~48 dp) the lowest content, the floating Add/New sale buttons and bottom sheets were hidden behind it. Fix: `useBottomInset()` (`apps/mobile/src/lib/insets.ts`) pads every stack screen (`contentStyle`), every tab scene (`sceneStyle`) and every modal (`components/keyboard-modal.tsx`, which also paints a sheet-coloured strip behind the bar). The inset drops to 0 while the keyboard is open. The barcode scanner's manual-entry sheet now uses the shared modal too.

## Web POS packs, sign-in email, pharmacy details (19 Dec 2026)
- POS product list no longer shows pack buttons or pack breakdowns (they squeezed the name off the row on phones). Adding a product sold in packs puts a line in the cart marked "Choose how this is sold" with buttons for the base unit, strip, box… (price per option) and the stock in packs. Pay, F9 and completing are blocked until every such line has a choice. A barcode registered to a pack still adds that pack directly. Android already asks for the pack in a sheet before adding.
- My account → Sign-in email: owners change their sign-in email (Supabase Auth sends a confirmation link; staff logins are excluded). Migration 0031 keeps `profiles.email` in step with the confirmed address (invitations match on it).
- My account → Your pharmacies: owners (and administrators, for the current pharmacy) rename and edit a pharmacy's details (legal name, registration, TIN, phone, email, address, time zone) in a dialog, with a link to the full Settings page.
- Barcode scanning in product forms: web Add/Edit product barcode fields have a Scan (camera) button (`components/barcode-scanner.tsx`; the browser's BarcodeDetector, or the `barcode-detector` WebAssembly reader on Safari/iPhone and Firefox — the POS Camera button now uses it too, so it also works on iPhones). Android Edit product → "Add a barcode" has the same scan button as Add product (scanner `mode=capture&returnTo=edit`).
- Category picker (web Add/Edit product) is now an uncontrolled select: a category chosen before the page finished loading was reset to empty by hydration on slow phones, so saving failed with "Choose a category".

## Optional expiry date on Add/Edit product (19 Dec 2026)
Migration 0032 removes the expiry-date check from `post_opening_stock` (stock entered when adding a product, or "Add more stock" when editing) and from batch corrections in `edit_product_stock`. Web and Android forms mark the expiry date "Optional". Goods received against purchases (`save_goods_receipt`) still require it for products whose batches need one.

## Send the end-of-day report now — 2026-12-19
- Settings → Hours & daily report (web) and Settings → Daily report (Android) have **Send report now**. It emails today's figures so far to the configured recipients, or to the requester's own email when none are set (staff system addresses are refused).
- Migration 0033: `daily_report_runs.kind` (`scheduled` | `on_demand`) and `requested_by`; the one-per-day rule now applies to scheduled runs only; new status `sending`. `request_daily_report_now(org)` checks `reports.view`/`settings.manage`, allows one request every 5 minutes and records an audit event. `claim_daily_report_run` / `claim_due_daily_reports` are service-role only; the cron picks up any on-demand run left pending for over a minute.
- Edge Function `daily-reports`: a POST with `{"send_now": org_id}` and the user's token sends at once; the subject reads "report so far today (HH:MM)". The renderer copy in `packages/core/src/daily-report.ts` is kept identical.

## Daily report shows everything — 2026-12-19
- Migration 0034 removes `top_products` from `app.build_daily_report` and adds `sales_list` (every sale: time, number, cashier, customer, branch, items, payment methods, total, refunds), `staff`, `refunds_list`, `expenses_list`, `goods_received`, `low_stock_list`, `expiring_list` and `expired_list`. No purchase costs are added. The top-products list is no longer shown anywhere in the daily report.
- The email, the download/print copy and the web preview show all of these sections. The renderer in `packages/core/src/daily-report.ts` and the Edge Function copy stay identical.

## Send yesterday's report — 2026-12-19
- After midnight a new day starts, so "today so far" is nearly empty. The send buttons are now **Send today so far** and **Send yesterday's report** (web Settings → Hours & daily report; Android Settings → Daily report email).
- Migration 0035: `request_daily_report_now(p_org, p_date default null)` accepts today (default) or yesterday in the pharmacy's timezone (`report_day_not_allowed` otherwise). Yesterday's report is a full day, so it is not marked "so far". The 5-minute limit applies to both. The Edge Function passes `date` from the request body.

## Daily report counts products sold — 2026-12-19
- The daily report (email, download, preview) counts **products sold** (sum of quantities in the unit sold), not sales: a receipt with 10 products is 10 products sold. The first card is "Products sold · worth <amount>"; branch and staff tables, the subject line and the receipt list use product counts; each receipt shows its product count.
- Migration 0036 adds `sales.items`, `sales.offline_items`, `branches[].items`, `staff[].items` and `sales_list[].item_count` to `app.build_daily_report`. Reports stored before it fall back to the sale count.
- Migration 0037 (same day) does the same for the rest of the app:
  - `dashboard_summary`: `items_sold`, `daily[].items`, `branches[].items`. Web dashboard first card is "Products sold · worth …"; branch performance and the Branches pages (web and Android) show products sold; Android Home shows a "Products sold" tile and "Sold today".
  - `business_report`: `sales.items`, `sales.offline_items`, `daily/hourly/branches[].items`, `staff[].items`. The web page, CSV, PDF/print (`packages/core/src/business-report.ts`, `productsSold()`) and the Android Business report show products sold.
  - `report_sales` gains an `items` column and `report_staff_activity` an `items_sold` column (both dropped and recreated with the same grants). Web reports show "Products sold" instead of "Transactions" (payment methods keep "Receipts"; "Smallest units" stays only on Sales by product); Android Sales Reports likewise.
  - Existing fields (`sales_count`, `transactions`, `count`, `sales`) are kept, and the screens fall back to them, so older app builds keep working.
  - Android report tables no longer show counts as money (fixed `cell()` in `report-tables.tsx`).
- Still counted per receipt on purpose: Sales history lists, the customer purchase count, and payment-method counts.

## Daily report lists products; weekly stock check; reports by period — 2026-12-19
- Migration 0038: `app.build_report(org, from, to)` builds the report for any period; `app.build_daily_report` now calls it for one day. New `sold_list` has one row per product line (time, receipt number, product, quantity, unit, total, refunded, branch, cashier, **paid by**), capped at 5,000 rows (`sold_list_truncated`). `sales_list`, cash sessions and product counts are no longer shown.
- Refunds, expenses and goods received are shown only when there are any.
- Low stock and expiring within 30 days are included only when `stock_review` is true: on the last open day of the ISO week (`app.is_report_week_end`, from business hours; Sunday when no hours are set) and on every multi-day report. Expired stock still in stock is always shown when present.
- `public.period_report(org, from, to)` (reports.view, finance.view or settings.manage; up to 366 days). Web Settings → Hours & daily report → Report preview has a Day/Week/Month/Year picker; preview, download and print use the chosen period (`reportRange` in `packages/core/src/daily-report.ts`; weeks run Monday–Sunday). Multi-day reports add "Sales by day".
- Email and download renderer kept identical in `packages/core/src/daily-report.ts` and the Edge Function.

## Add product: Pricing instead of "How is it sold?"; warnings above dialogs — 2026-12-20
- Web and Android Add product no longer show "How is it sold?" (form buttons, tablets per strip, strips per box, the "1 Box = …" line, strip and box prices). In its place is the same **Pricing** card as Edit product: Set the selling price by (Typing the price / Profit %), Default purchase price, Selling price per base unit. New products get base unit "tablet" and no pack units; "Batches require an expiry date" moved to Dispensing controls on the web form (Android already had it there). Strips and boxes can still be added later under Pack units on the product page, and the import template is unchanged.
- Toasts (warnings and confirmations) are a manual popover in the browser's top layer, shown again after each new message, so a warning raised while a dialog is open (e.g. "Count every line before submitting the stocktake") appears above the dialog's blurred backdrop instead of behind it. E2E: `toast-over-dialog.spec.ts`.
- Profit and loss in plain words (web report, web Finance page, Android Finance and Reports): no account codes (4000, 5000, 5100). Rows: **Total sold**; **Loss** (stock lost, damaged or written off, cash short: accounts 5100/5200/5300) and **Expenses**, each only when there are any; **Total profit** (or **Overall loss** when negative) = sold − cost of the goods sold − losses − expenses. Helper `simpleProfitAndLoss` / `simpleProfitAndLossRows` in `packages/core/src/business-report.ts`.
- Android: errors raised while a pop-up form is open (POS charge, customer, supplier, expense, staff, branch, device, prescription, compliance forms) now also show inside the pop-up (`FloatingError` inside each `<Modal>`), not only on the screen behind it. The receipt pop-up is unchanged.

## Sales history shows the drugs sold — 2026-12-21
- Web `/sales`: the Cashier column is replaced by **Drugs sold** (each product name × quantity, in receipt-line order). The cashier is still on the sale's detail page.
- Android Sales history: each card now shows the drugs sold, with the customer underneath.
- E2E: `apps/web/e2e/sales-drugs.spec.ts`.

## Owner-only branches and pharmacies; staff logins have no password; hidden side-menu scroll bar — 2026-12-21
- Migration `20261221000039`: new branches need the owner (`branches_insert` uses `app.is_org_owner`); editing and (de)activating still need `branches.manage`. `create_organisation` refuses staff PIN logins (`app.is_system_account`).
- Web: "Create another pharmacy" hidden for staff logins (account page and top-bar menu); `/onboarding?new=1` sends staff back to the dashboard. "New branch" shows only to owners, and `saveBranch` refuses non-owners. Staff see no "Change password"; `/reset-password` explains that the owner manages their PIN, and `updatePassword` refuses staff logins.
- Android: the branch "Add" button shows only to owners (session now loads `is_owner`).
- Side menu scrolls without a visible scroll bar.
- Tests: `packages/db-tests/test/owner-only-creation.test.ts`; E2E `apps/web/e2e/staff-limits.spec.ts` (needs the local staff-auth function).

## Pharmacy access gate (subscriptions), step 1: database — 2026-12-22
- Migration `20261222000040_pharmacy_access_gate.sql`. `organisations` gains `access_status` (trial · active · suspended), `trial_ends_at`, `paid_until` (null while active = lifetime), `suspended_from`, `suspended_reason`, `access_changed_at`. "Pending payment" is derived (`app.org_access_state`), never stored.
- New pharmacies always start on a trial of `platform_settings.trial_days` (14). Pharmacies that existed when the migration ran are active until 31 Jan 2027 (Kampala). Owners cannot change access columns (`organisations_guard_access`).
- Enforcement: trigger `a0_gate_<table>` (`app.gate_org_write`) on every business table with `org_id`; exempt tables are listed in `app.gate_exempt_tables()` and a DB test fails if a new org table is neither. Raises `account_inactive` / `account_suspended`. Reads, exports, login, support, staff removal and report emails keep working; nothing is deleted.
- Offline sales: a sale stamped before access ended is accepted if it syncs within `platform_settings.offline_grace_hours` (72) of the end; its lines, stock and postings follow it.
- Platform admin RPCs (`platform_staff.role = 'admin'` only): `platform_grant_access` (1/2/3/6/12 months from today or the current end, custom date, lifetime; amount 0 = free), `platform_extend_trial`, `platform_suspend`, `platform_reinstate` (restores the earlier status), `platform_get_settings`, `platform_update_settings`, `platform_list_pharmacies` (counts and totals only). Logs: `platform_actions`, `platform_payments` (append-only) + the pharmacy's `audit_events` (`platform.*`).
- `my_org_access(org)` for the pharmacy banner (step 2); payment instructions are returned to owners only.
- Not yet: web/Android banner and disabled buttons (step 2), `/platform` console (step 3). Until step 2 the friendly messages come from `ERROR_MESSAGES` (`account_inactive`, `account_suspended`).
- Tests: `packages/db-tests/test/access-gate.test.ts` (12).

## Pharmacy access gate, step 2: what pharmacies see — 2026-12-22
- Shared wording: `accessBanner()` in `packages/core/src/access.ts` (trial countdown in the last 7 days, renewal reminder for paid access, "trial/subscription has ended" and "on hold" when blocked; payment instructions only for owners; nothing for lifetime).
- Web: `AccessBanner` under the top bar on every app page (`getOrgAccess` → `my_org_access`). The POS page shows a closed-till notice instead of the till while blocked, so no offline sales pile up that the server would refuse.
- Android: `AccessNotice` on the home screen; the POS tab shows "Point of Sale is closed" with the notice while blocked (`useOrgAccess`, cached for offline).
- Other write buttons are not disabled one by one: the database refuses the change and the friendly `account_inactive` / `account_suspended` message is shown.
- Tests: `packages/core/test/access.test.ts`; E2E `apps/web/e2e/access-gate.spec.ts`.

## Pharmacy access gate, step 3: the PharmAxis console — 2026-12-22
- Web `/platform` (own layout outside the pharmacy shell; 404 for anyone who is not `platform_staff.role = 'admin'`). Admins see a "PharmAxis console" link in the top-bar user menu.
  - **Pharmacies**: totals (pharmacies, sign-ups this week, on trial, ending within 7 days, pending payment, no activity for 7+ days), filter tabs, and a table with owner, access state, end date, last activity, sales count and value for 7 and 30 days, branches · users · products.
  - **Pharmacy page**: access details and usage; Grant access (1/2/3/6/12 months, custom date, lifetime; amount and reference recorded as a payment), Extend trial, Put on hold (reason required, shown to the owner) / Lift hold; payment history, access history and the pharmacy's recent audit log.
  - **Settings**: trial length, offline grace hours, and the "How to pay" text owners see in the banner.
- Migration `20261222000041_platform_console.sql`: `platform_org_activity(org, limit)` (admin only; at most 200 rows).
- Not built: the daily summary email to the PharmAxis owner.
- Tests: `access-gate.test.ts` (+1); E2E `apps/web/e2e/platform-console.spec.ts`.

## SMS, step 1: outbox and sender (no real SMS yet) — 2026-12-22
- Migration 0042: `sms_messages` (append-only outbox; status queued → sending → sent → delivered, or failed,
  opted_out, no_credit, skipped, expired), `sms_opt_outs` (append-only STOP/START log), SMS settings on
  `platform_settings` (quiet hours 21:00–07:00 Kampala, daily cap 300 per pharmacy, monthly allowance, low-balance
  alert). Both tables are exempt from the access gate (access messages reach read-only pharmacies).
- `app.queue_sms` is the only way in: normalises the phone to +256…, counts SMS parts, dedupe key, opt-out
  (login codes exempt), number failing 3 times, daily cap, quiet hours; pharmacy-billed messages wait as
  `no_credit` until step 3. `platform_send_test_sms` for platform admins.
- Sender RPCs (service role): `sms_claim_batch` (expires >2-day-old, recovers stuck sends), `sms_record_send`
  (3 attempts with back-off), `sms_record_delivery` (never backwards), `sms_record_inbound` (STOP/START against the
  pharmacy that last texted the number; provider opt-out covers all). `verify_sms_token` for the Vault tokens.
- Edge Functions `sms-send`, `sms-callback`; adapter `_shared/sms-provider.ts` (Africa's Talking, sandbox by default).
- Tests: `packages/db-tests/test/sms.test.ts` (14), `packages/core/test/sms-provider.test.ts` (5).
- Published 2026-12-22: migration, both functions and the 5-minute pg_cron job are in production and smoke-tested
  (token checks, callback). No provider key yet, so nothing is sent. Functions were not run locally (the local edge
  runtime cannot fetch jsr.io through this sandbox's proxy). Steps 2–4 per the design doc.

## Trial always marked; base unit when adding a product — 2026-12-23
- A pharmacy on its free trial now always sees a one-line "Free trial: N days left. Your free trial ends on …"
  notice (web top bar, Android Home and till). The fuller reminder with How to pay still starts 7 days before the
  end (`accessBanner` returns `compact: true` for the early notice; paid pharmacies still see nothing until the last week).
- Add product (web and Android) now has Dosage form and Base unit (default tablet, suggestions bottle, tube, sachet …).
  Before, new products were always created per tablet; the base unit could only be changed when editing.
- Tests: core access test, E2E `access-gate.spec.ts` (early trial notice), `workflows.spec.ts` (syrup per bottle).

## SMS provider switched to EgoSMS — 2026-12-23
- Africa's Talking would not issue an API key, so the adapter `_shared/sms-provider.ts` now speaks EgoSMS (Pahappa
  Comms): JSON `SendSms` with `userdata` username/password, numbers without "+", sandbox comms-test.pahappa.net unless
  `EGOSMS_LIVE=true`. API-level "Failed" replies are not retried (they fail the same way) except an empty balance;
  transport failures are (EgoSMS has no idempotency key, so a lost reply can rarely mean a duplicate).
- `sms-callback` reads EgoSMS delivery reports (`MsgFollowUpUniqueCode`, `Status`), token in the path or `?token=`.
- Migration 0043: provider default `egosms`; `sms_record_delivery` matches by message id and reads status words
  case-insensitively (Success → delivered; fail/reject/undelivered/expired … → failed).
- Tests: core `sms-provider.test.ts` (5, rewritten), DB `sms.test.ts` (+1).

## Daily report by SMS (up to 2 numbers) — 2026-12-27
- Migration 0044: `organisation_settings.daily_report_sms_phones` (max 2, normalised +256), RPC
  `set_daily_report_sms_phones` (settings.manage), `daily_report_sms_preview`, internal `app.daily_report_sms_text`.
- When the scheduled end-of-day report row is created, a trigger queues one `daily_summary` SMS per number through
  `app.queue_sms` (dedupe per org/day/number; quiet hours, cap and opt-outs apply). On-demand "send now" does not SMS.
- Text (always one part, long pharmacy names shortened with "..."):
  `PharmAxis <name> <d Mon>: Total Sales UGX. <n>, Gross profit: UGX. <n>. Low stock <n>, expiring <n>.`
  Low stock / expiring counts are computed daily for the SMS (the email lists them weekly).
- Paid by PharmAxis for now (`billed_to = 'platform'`); pharmacy SMS credit is postponed.
- UI: web Settings → Hours & daily report → "SMS summary" card (preview, 2 numbers, stop); Android Settings → daily
  report section. Tests: DB `daily-reports.test.ts` (+4), E2E `daily-report.spec.ts` (+1).

