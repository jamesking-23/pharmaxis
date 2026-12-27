# PharmAxis — Project Handoff

Single source of truth for any AI assistant or developer picking up this project without chat history.
Section 1 is kept current; Section 2 is append-only. Deeper detail lives in `docs/` (see "Key files").
No secrets are recorded here: keys live in Supabase/Vercel/GitHub secret stores only.

---

# 1. Current State (keep updated)

_Last updated: 2026-12-21_

## Project overview & tech stack
PharmAxis is a multi-tenant pharmacy / drug-shop management system for Uganda (UGX, Africa/Kampala): offline-first point of sale, batch inventory with FEFO and expiry, purchasing, customers and prescriptions, double-entry finance, reports, compliance registers, staff/roles, multi-branch and multi-pharmacy accounts, daily email reports, a help centre, and (since 2026-12-21) a subscription access gate with a developer console.

| Layer | Technology |
| --- | --- |
| Monorepo | pnpm 10 workspaces, Node ≥ 22, TypeScript 5.9 |
| Web app | `apps/web`: Next.js 16.4 App Router (**no Cache Components**), React 19.3, Tailwind 4, zod 4, Dexie (IndexedDB) for offline POS, service worker `public/sw.js` |
| Android app | `apps/mobile`: Expo SDK 58 (Expo Router), supabase-js, SQLite cache + POS outbox, local Expo module `modules/apk-download` |
| Shared logic | `packages/core`: permissions, money/cart maths, FEFO, sync protocol, schemas, help-centre content/search, report renderers, generated DB types |
| Database/backend | Supabase: Postgres 17 (RLS everywhere, SECURITY DEFINER RPCs, triggers), Auth, Data API, Storage, Edge Functions (Deno), pg_cron + pg_net, Vault |
| Email | Resend, verified domain `pharmaxis.shop` (senders `reports@`, `support@`) |
| Hosting | Vercel (web app + marketing site), Supabase free plan, GitHub Actions (CI, Android builds, backups) |
| Tests | Vitest (core, db-tests, mobile), Playwright E2E (web), Maestro on emulator (Android, CI) |
| Other apps | `apps/site` public website (Emerald & Gold, concept 08), `apps/design-lab` (52 website concepts), `apps/android-lab` (11 Android concepts) |

## Architecture & key files
- **The database is the authority.** Every multi-table business operation is a `SECURITY DEFINER` PL/pgSQL RPC that calls `app.require_permission` and runs in one transaction. RLS isolates tenants/branches. UI permission checks are cosmetic only.
- **Append-only:** `stock_movements`, `journal_entries/lines`, `payments`, `refunds`, `audit_events`, `dispensing_records`, `price_adjustments`, `platform_actions`, `platform_payments`, `sms_messages` (no delete; status changes only via sender RPCs), `sms_opt_outs`. Batch `qty_on_hand` changes only via the ledger trigger. Completed sales are never edited (refunds/reversals).
- **Idempotency:** every sale/refund carries a client UUID (`client_txn_id` / `client_refund_id`).
- **Cost secrecy:** `batches.unit_cost`, `stock_movements.unit_cost`, `products.default_purchase_price` hidden by column grants; never `select("*")` on `batches`, `stock_movements`, `products`; read costs via `v_batch_costs`, `v_product_costs`, `v_movement_costs`.
- **User FKs:** user reference columns have a parallel FK to `profiles` (migration 0009) so embeds like `creator:created_by(full_name)` work. Keep this for new tables.
- **Access gate (0040):** `organisations.access_status` = `trial | active | suspended`; `trial_ends_at`, `paid_until` (null while active = lifetime), `suspended_from/_reason`. "Pending payment" is derived (`app.org_access_state`), never stored. Trigger `a0_gate_<table>` → `app.gate_org_write()` on 39 business tables raises `account_inactive` / `account_suspended`; exempt tables in `app.gate_exempt_tables()` (a DB test fails if a new org table is neither). Skips when `pg_trigger_depth() > 1` or request role ≠ `authenticated`. Sale children pass via transaction flag `app.gate_ok_org` set only by a passing sales check. Offline grace: sales stamped (`sold_at`) before access ended sync within `platform_settings.offline_grace_hours` (72).
- **SMS (0042/0043, step 1 of 4; live on EgoSMS since 2026-12-25):** nothing sends directly; `app.queue_sms` (internal, not granted to app users) applies phone normalisation (+256), parts, dedupe key, opt-out (login codes exempt), failing-number, daily cap, quiet hours → row in `sms_messages`. Edge Function `sms-send` (pg_cron, Vault `sms_cron_token`) claims via `sms_claim_batch` and records via `sms_record_send`; `sms-callback` (token = Vault `sms_webhook_token`, in the URL path or `?token=`) → `sms_record_delivery` / `sms_record_inbound`. Provider adapter `supabase/functions/_shared/sms-provider.ts` (**EgoSMS** / Pahappa Comms since 2026-12-23; sandbox unless `EGOSMS_LIVE=true`). SMS tables are gate-exempt.
- **Platform admin** = `platform_staff.role = 'admin'` (roles: support, editor, admin). Granted only by SQL insert by an operator.

| Path | Purpose |
| --- | --- |
| `supabase/migrations/` | Forward-only migrations 0001–0043 (latest: `20261222000042_sms_outbox.sql`, `20261223000043_sms_provider_egosms.sql`, `20261227000044_daily_report_sms.sql`; all applied in prod) |
| `supabase/functions/` | Edge Functions `daily-reports`, `staff-auth`, `support-notify`; `sms-send`, `sms-callback` (deployed, verify_jwt off); `_shared/sms-provider.ts` |
| `apps/web/src/app/(app)/` | Signed-in pharmacy pages (layout renders `AccessBanner`, admin link to console) |
| `apps/web/src/app/pos/` | Offline-first POS (outside the shell; shows `PosBlocked` when access is blocked) |
| `apps/web/src/app/platform/` | PharmAxis developer console (list, `[id]` detail, `settings`), 404 for non-admins |
| `apps/web/src/lib/` | `session.ts`, `actions.ts` (`callRpc`/`done`/`fail`), `platform.ts`, `access.ts`, `query.ts` |
| `apps/web/e2e/` | Playwright specs (helpers: `db`, `login`, `OWNER`; demo org name starts with `DEMO`) |
| `apps/mobile/src/app/` | Expo Router screens; `src/lib/access.tsx` (`useOrgAccess`, `AccessNotice`) |
| `packages/core/src/` | `permissions.ts` (must equal the `permissions` seed), `errors.ts` (`ERROR_MESSAGES`), `access.ts` (`accessBanner`), `daily-report.ts`, `business-report.ts`, `help-center/`, `database.types.ts` |
| `packages/db-tests/test/` | Vitest DB integration tests (helpers `setupPharmacy`, `createUser`, `rpc`, `rpcRows`, `admin`, `expectError`, …) |
| `docs/` | `ARCHITECTURE`, `DATABASE-DESIGN`, `BUSINESS-RULES`, `DEPLOYMENT`, `IMPLEMENTATION-STATUS` (detailed changelog), `OFFLINE-SYNC`, `STAFF-LOGINS`, `SECURITY-AND-PERMISSIONS`, `BACKUP-AND-RECOVERY`, `manual/` |
| `AGENTS.md` | Same rules + handoff instructions for non-Claude assistants (Cursor, Codex, …) |
| `.claude/settings.json`, `.claude/hooks/handoff-check.sh` | Claude Code Stop hook: nudges once per state to update this file when project files changed since it was last updated |
| `.github/workflows/` | `ci.yml`, `android-release.yml` (every push touching mobile/core builds an APK+AAB GitHub pre-release), `android-e2e.yml`, `db-backup.yml` |

**Environments (no secret values here):**
- Production Supabase project ref `gcytiqxbvaotppacjtil` (eu-central-1, **free plan**). Never touch the unrelated "strucal" project (`bunshysrzoozplnvxhui`) or its Vercel project.
- Vercel team `kkingg`: project `pharmaxis` (`prj_JUjhroCSYsjWEMbAe1v6tpYKOgcp`, root `apps/web`, region fra1) → **https://app.pharmaxis.shop**; project `pharmaxis-site` → **https://pharmaxis.shop**. DNS at Hostinger.
- Web env vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL`, server-only `SUPABASE_SECRET_KEY`; optional `NEXT_PUBLIC_SUPPORT_*`. Android reads `app.json` `extra` (public URL + publishable key) and optional `EXPO_PUBLIC_SUPPORT_*`.
- Edge Function secrets: `RESEND_API_KEY`, `REPORT_FROM_EMAIL`, `SUPPORT_FROM_EMAIL`, `SUPPORT_NOTIFY_EMAIL`, `APP_URL`. Scheduler token for daily reports lives in Vault (`daily_reports_cron_token`). SMS: `EGOSMS_USERNAME`, `EGOSMS_PASSWORD` (not set yet), `EGOSMS_LIVE`, optional `EGOSMS_SENDER_ID`; Vault `sms_cron_token`, `sms_webhook_token`. Setup SQL in `docs/DEPLOYMENT.md` → SMS.
- Local dev: `pnpm db:start` (Supabase CLI, Docker). Apply new migrations with `npx supabase migration up` (do not reset a DB holding data you need). E2E: set the three `NEXT_PUBLIC_*` vars to localhost values + `SUPABASE_SECRET_KEY` from `supabase status`, `pnpm build`, `npx playwright test <spec> --trace off` (port 3100).

## What works now
- Live in production: web app (app.pharmaxis.shop), website (pharmaxis.shop), Android APK via GitHub Releases with automatic background in-app updates, Edge Functions, daily end-of-day reports by email (scheduled every 15 min via pg_cron; Send today/yesterday on demand; period reports day/week/month/year).
- Add product (web + Android) sets Dosage form and Base unit (default tablet).
- Daily report SMS (migration 0044): Settings → Hours & daily report → SMS summary (web) and Android Settings; up to 2 numbers; one-part text with sales, gross profit, low stock, expiring; queued by a trigger on scheduled `daily_report_runs`; billed to PharmAxis for now.
- All modules: POS (offline, FEFO, packs, agreed price ≥ owner's lowest price, Enter completes sale, scan beep, A–Z browse, shortages shown), inventory (add/edit with stock, import CSV, price variations, profit % pricing, `22000/12` purchase-price expressions, optional expiry), purchasing, customers/Rx, finance (plain-words P&L), reports (count **products sold**, not receipts), compliance, staff (PIN logins on `name@pharmaxis.shop`, principal owner protected, ownership follows Owner role), branches (owner-only creation), multi-pharmacy, help centre + support console, festive theme, offline pages on web and Android.
- **Access gate (steps 1–3) live:** new pharmacies get a 14-day trial; expired/suspended pharmacies are read-only (data kept, never deleted); a trial is always marked (one-line notice; full reminder with How to pay in the last 7 days), banner + closed till on web and Android; developer console at `/platform` (grant 1/2/3/6/12 months, custom date or lifetime with payment record; extend trial; put on hold / lift hold; settings for trial days, offline grace, payment instructions). Pharmacies that existed on 2026-12-21 are active until 31 Jan 2027 (Kampala).
- The principal owner's login is already a platform admin in production.
- SMS step 1 in production (2026-12-22): migration 0042 applied, `sms-send` + `sms-callback` deployed, pg_cron job `pharmaxis-sms-send` every 5 min (calls the function only when a message is due). Smoke-tested from the DB: right token → "no provider key", wrong token → 403, callback → 200. Provider switched to EgoSMS on 2026-12-23. **Live since 2026-12-25:** owner's live EgoSMS account (comms.egosms.co) with `EGOSMS_USERNAME`, `EGOSMS_PASSWORD`, `EGOSMS_LIVE=true` in Supabase function secrets, credit topped up; two test SMS accepted (`Status OK`, UGX 35 each, 1 part).
- Tests at last run (2026-12-22): DB 161, core 79, mobile 15, web E2E all relevant specs passing; typecheck, web lint, `lint:sql` clean.

## Known issues & unfinished work
- **Payment instructions empty** in production `platform_settings` — owner must fill them in Console → Settings (shown to blocked owners).
- Console not yet tested by signing in on the live site.
- Supabase Auth URL config (owner action): Site URL `https://app.pharmaxis.shop`, redirect `https://app.pharmaxis.shop/**`.
- Leaked-password protection needs Supabase Pro (owner chose to stay on free plans for Vercel and Supabase) — not enabled.
- Leftover WhatsApp-bot Edge Functions may still be deployed (need a secret token); remove them.
- User manual and its generated help chapters still describe cash sessions (retired 2026-12-19).
- Android: scanner/updater never verified on a physical device by us; manual screenshot tour lost foreground after Alerts → Inventory in one CI run.
- `pnpm db:types` drops nullable args of `save_goods_receipt` and `save_purchase_order`; re-apply the hand patch (`| null` on `p_id`, `p_invoice_date`, `p_invoice_number`, `p_notes`, `p_po`, `p_expected_date`) after every regeneration.
- Free-plan limits: Supabase pauses inactive projects, no PITR; nightly backup workflow inactive until `SUPABASE_DB_URL` / `BACKUP_PASSPHRASE` GitHub secrets are added.
- SMS functions `sms-send` / `sms-callback` were not run locally (the local edge runtime cannot fetch jsr.io through this sandbox's proxy); covered by DB tests + adapter unit tests only. EgoSMS field names come from its public docs (developers.pahappa.com); send path confirmed live 2026-12-25. **No delivery report has arrived yet** (both tests still `sent`): owner must confirm the Delivery Report / Forward Message URL is saved in EgoSMS API Settings; the report payload shape is still unverified. EgoSMS documents no STOP/inbound replies (needed before customer messages).
- `parseSendResponse` retries only on /balance|credit/; EgoSMS's empty-balance text is "Money Not Enough To Send This Batch of Msgs", so it is marked failed instead of retried. One-line regex fix (add money|enough) + redeploy `sms-send` is waiting for the owner's approval.
- SMS log retention (clear text after 12 months) not built yet.
- Not built: daily summary email to the platform owner; thermal ESC/POS printing; MFA UI; Windows desktop app (deferred).
- Older client items not started: load CluzDrug Test1 prices from the owner's price sheet; clear test prices on product PX-00272; CluzDrug generic names.

## Next steps
1. **Finish SMS step 1:** confirm delivery reports arrive (owner checks the EgoSMS webhook URL); deploy the empty-balance retry fix (needs approval).
2. **Pharmacies paying for SMS (postponed by the owner 2026-12-27):** proposal on record: per-pharmacy SMS credit tab with manual MoMo top-up recorded in the console, price per SMS set by the owner; later research automatic MoMo collection (MTN/Airtel APIs, Yo! Payments, Flutterwave). EgoSMS's documented API cannot collect payments from third parties.
3. SMS steps 2–4: owner trial/payment SMS (phase 1), pharmacy SMS credits + owner alerts, customer messages with consent/STOP.
4. Owner fills Console → Settings → How to pay.
5. Daily summary email to the platform owner (deferred from console step 3).
6. Rewrite the manual/help chapters that still mention cash sessions; remove leftover WhatsApp functions.

## Working rules (from the owner)
- Do not reset the database, drop tables or overwrite data without explicit approval. Never put privileged Supabase keys in frontend code. Never commit secrets or `.env*` (only `.env.example`).
- Every production migration and every production deploy needs the owner's explicit approval ("Approve and publish"). Stop and ask before anything that could destroy data, expose private information, cost money, change production config or have an irreversible external effect.
- Stay on free plans (Vercel Hobby, Supabase Free).
- Work on branch `claude/pharmaxis-platform-architecture-u5ntoa`; each push builds an Android release automatically.
- Promote web: find the preview deployment for the full commit SHA in project `prj_JUjhroCSYsjWEMbAe1v6tpYKOgcp`, redeploy it with `target: production`, wait until READY with alias `app.pharmaxis.shop`.
- Workflow for schema changes: new migration file → apply locally → `pnpm lint:sql` → `pnpm test:db` → `pnpm db:types` (+ restore patch). Before finishing: `pnpm -r typecheck`, web lint, unit + DB tests, E2E for UI changes, update `docs/IMPLEMENTATION-STATUS.md` and this file.
- Do not invent regulatory requirements, tax rates or provider confirmations. Write plain-language UI text.

---

# 2. Chronological Session Log (append-only)

### 2026-11-29 - Greenfield build of the platform
- **Goal:** Build PharmAxis from an empty repo per the master prompt: multi-tenant pharmacy system with web, offline POS and Android companion.
- **Changes Made:** Monorepo; migrations 0001–0009 (schema, RLS, RPCs: sales, refunds, FEFO, purchasing, finance, compliance); `packages/core`; web modules (inventory, purchasing, POS with IndexedDB outbox + service worker, sales/refunds, customers/Rx, finance, 21 reports, compliance, staff/roles, settings, devices, export); Playwright E2E; Expo Android app; docs set, CLAUDE.md, CI; Android release workflow (APK + AAB to GitHub Releases).
- **Decisions & Gotchas:** Database is the authority (definer RPCs + RLS). Next 16 runs without Cache Components (per-user data). Dedicated Supabase project `pharmaxis` created with approval; the existing "strucal" project is a different product and must never be touched. Bugs fixed: journal balance check needed SECURITY DEFINER (cashier sales failed); profile embeds failed silently (0009 parallel FKs); blank numeric inputs coerced to 0; POS blocked online sales on stale local stock. First Vercel deploy auto-targeted production and failed for missing env vars (nothing published).

### 2026-11-29 - Improvement programme M1–M9
- **Goal:** Form input preservation, local business dates, scanner, icons, multi-pharmacy, photos, business hours + daily reports, Android in-app updates, backups.
- **Changes Made:** Migrations 0010–0013; `ActionForm` keeps input on failure; expo-camera patch (centre metering, tap-to-focus); `scripts/generate-icons.mjs`; pharmacy switcher/leave/transfer/co-owners; private photo bucket; Edge Function `daily-reports`; Android updater; `.github/workflows/db-backup.yml` + `scripts/backup/*`.
- **Decisions & Gotchas:** Org-local dates fixed Kampala 00:00–03:00 rejections. Profiles self-update limited to name/phone (closed email-impersonation gap). Backups inactive until GitHub secrets exist.

### 2026-11-30 - Website, design system, production web
- **Goal:** Choose a website direction and ship; restyle the app.
- **Changes Made:** `apps/design-lab` (52 concepts); owner chose concept 08 with tilting product card + inventory copy + barcode lookup; `apps/site` deployed (`pharmaxis-site`); Emerald & Gold design system across `apps/web` (`docs/DESIGN-SYSTEM.md`); recoloured icons; web app released to production; mobile nav drawer fix (sidebar portalled to `<body>`, z-70).
- **Decisions & Gotchas:** Drawer was trapped inside the sticky blurred topbar's stacking context. Domain purchase deferred by owner.

### 2026-12-01 to 2026-12-02 - Android redesign and staff logins
- **Goal:** Modernise Android; add staff PIN logins.
- **Changes Made:** `apps/android-lab` (11 concepts); owner chose concept 4 "Material Pharmacy" with a pill bottom nav (icon-only, active pill reveals label); migration 0014 + Edge Function `staff-auth` (system email + PIN, lockout, idle timeouts: web 10 h, Android 5 min); later 0016 full-name logins on `pharmaxis.shop` with numbering; web functions pinned to Frankfurt; sidebar expands on hover/tap.
- **Decisions & Gotchas:** See `docs/STAFF-LOGINS.md`. Staff E2E needs local edge functions (sandbox network may block their dependencies).

### 2026-12-02 to 2026-12-03 - Round 3 functionality
- **Goal:** End-to-end parity and missing workflows.
- **Changes Made:** Migration 0015 (`create_product` with pack ladder, `business_report`, `reorder_suggestions`, `v_branch_stock`); packs (Box/Strip/unit) at POS; business report CSV/PDF; stock-list import; reorder → PO; live sale notifications (Realtime); Android Maestro E2E; R8 + ARM-only APK; fixed ~20 Android reload loops (unstable deps).
- **Decisions & Gotchas:** Stock counted in base unit; packs are `product_units`.

### 2026-12-03 to 2026-12-04 - Email reports live; WhatsApp bot built then removed
- **Goal:** Send daily reports by email; WhatsApp stock bot.
- **Changes Made:** 0017 scheduler token in Vault + pg_cron; `RESEND_API_KEY` set as a function secret. WhatsApp bot (0018, Meta Cloud API) built, then removed at owner's request (0019).
- **Decisions & Gotchas:** Meta business verification/template approval blocked delivery; owner judged it not worth the effort. Never re-add without a new decision. The owner pasted keys in chat at the time; keys must only ever go into secret stores.

### 2026-12-04 - Offline, pickers, Android stability, POS fixes, profit %
- **Goal:** Pages and data offline; fix ANRs; scanner double-add; stale POS data; percentage pricing.
- **Changes Made:** Service worker v2 saves opened pages; Android restores cached context offline, `expo-network`; `dismissTo`/`replace` navigation (stacked tab layouts caused ANRs); system date/time pickers; haptics + scan beep; one item per scan (ignore CR+LF second Enter); POS refreshes on focus/after sale; DD/MM/YYYY `DateInput`; migration 0020 `bulk_adjust_prices` (Price variations) + profit % mode.
- **Decisions & Gotchas:** Expo Go on iPhone cannot run the app with the computer off without publishing (EAS Update) and iPhone dev builds need a paid Apple account; owner declined both — iPhone reviewers use the web app.

### 2026-12-05 to 2026-12-07 - Product form parity, stock entry/editing, QA crawl
- **Goal:** Same Add product on web and Android; enter/edit stock; QA everything.
- **Changes Made:** 0021 initial batch/expiry; 0022 `create_product_with_stock`; 0023 `edit_product_stock` (quantity changes become audited count-correction adjustments); info (i) tips on web (removed from Android at owner's request; Roles screen removed from Android); full Playwright crawl `audit.spec.ts` (double-submit lock, friendly errors, not-found for bad IDs); 0024 agreed price + lowest selling price; barcode edits; error banners; Android keyboard padding; branch-scoped `products.manage` bug fixed; background APK download via system download manager.
- **Decisions & Gotchas:** Stock never edited directly — always via ledger. An admin limited to one branch could not save products because the check was org-wide only.

### 2026-12-06 - CluzDrug Test1 catalogue load
- **Goal:** Load the client's official product/category list (from their PDF) into pharmacy "CluzDrug Test1".
- **Changes Made:** 287 products in 18 categories loaded in production; the 49 hand-entered test products (with their batches, barcodes, packs, opening-stock entries) deleted with owner approval (a local copy was kept in the session scratchpad).
- **Decisions & Gotchas:** Selling prices entered earlier were test values only. Later (12-14, 12-19) price sheets for the client were produced as tables; loading real prices is still open.

### 2026-12-07 to 2026-12-09 - Import fix, owner protection, manual, help centre
- **Goal:** Working import; protect the original owner; required categories; user manual; help & support.
- **Changes Made:** 0025 principal owner + required category; Android import screen; shared `saveStockList`; 0026 ownership follows Owner role; setup checklist links fixed (only dashboard redirects to onboarding); User Manual v1.0 (DOCX/PDF, 131 pages, `docs/manual/`); 0027 help & support centre (searchable help, tours, problem reports with consent + sanitised diagnostics, support console, editors); Edge Function `support-notify`; Android help screens.
- **Decisions & Gotchas:** Import did nothing because the (i) button sat inside the file input's `<label>`. Principal owner's account granted `platform_staff` admin on 2026-12-10.

### 2026-12-12 to 2026-12-15 - Receipts, offline menu pages, festive theme, auto sessions, auto updates
- **Goal:** Owner-reported fixes and a seasonal theme.
- **Changes Made:** Receipt printed from a `<body>` copy (dialog clipped it); tips/toasts as top-layer popovers; POS A–Z browse of every product; SW v3 pre-saves menu pages; shortages shown before payment; Clear notifications; staff ⋯ menu; festive theme (10 samples; chosen Confetti Pop / Nordic Frost; toggle in bell menu); 0028 auto cash session + terminal auto-registration; Android silent auto-install of updates (PackageInstaller session, after 2 min in background, held during a sale); 0029 receipt slogan; Enter completes sale.
- **Decisions & Gotchas:** First automatic install needs one manual in-app install (installer of record).

### 2026-12-19 - Free plans, cash sessions retired, domain, email, daily report rework
- **Goal:** Stay free; remove cash sessions; custom domain; better daily reports.
- **Changes Made:** 0030 retire cash sessions; `parseAmountExpression` (`22000/12`); domains `pharmaxis.shop` (site) and `app.pharmaxis.shop` (app) with Hostinger DNS; Resend domain verified, senders `reports@`/`support@pharmaxis.shop`; Android three-button nav inset fix; web POS pack choice in cart; 0031 sign-in email change; 0032 optional expiry; 0033 Send report now; 0034 full-detail report; 0035 yesterday's report; 0036/0037 count products sold everywhere; 0038 `build_report` for any period, product lines with "paid by", weekly stock check.
- **Decisions & Gotchas:** Leaked-password protection requires Supabase Pro → not enabled (owner refuses paid plans). Reports run server-side (pg_cron) so they send even when all devices are off.

### 2026-12-20 - Pricing card, toasts above dialogs, P&L, posters
- **Goal:** Simplify Add product; readable P&L; marketing posters.
- **Changes Made:** Add product uses the Pricing card (no "How is it sold?"); toasts above dialogs; plain-words P&L (`simpleProfitAndLoss`); Android errors inside pop-ups; 10 poster directions on a Design canvas (https://claude.ai/artifact/4tXfRS69KwxN1F7vQNdrsK), finals for 5, 6 and 9.

### 2026-12-21 - Sales history, owner-only creation
- **Goal:** Show drugs sold in history; limit staff powers.
- **Changes Made:** Sales history lists drugs sold (web + Android); 0039 owner-only branches/pharmacies, staff logins can't create pharmacies or change passwords; hidden side-menu scrollbar.

### 2026-12-21 - Pharmacy access gate (steps 1–3) and developer console
- **Goal:** Stop anyone who signs up from using PharmAxis free forever; let the developer grant time and monitor activity.
- **Changes Made:** Design doc https://claude.ai/artifact/64Cbih74EghC7ZtVEGAeZ1. Step 1: migration 0040 (access columns, `platform_settings`, gate triggers, `platform_*` RPCs, `my_org_access`), `access-gate.test.ts`. Step 2: `packages/core/src/access.ts` `accessBanner`, web `AccessBanner` + `PosBlocked`, Android `AccessNotice` + closed POS tab, E2E `access-gate.spec.ts`. Step 3: migration 0041 `platform_org_activity`, `/platform` console (`lib/platform.ts`, `app/platform/{layout,page,client,actions}.tsx`, `[id]`, `settings`), admin link in user menu, E2E `platform-console.spec.ts`. All applied to production with approval; web promoted (dpl_HcfZ5rLWiMipPF8ctbsbrs5XcQwr).
- **Decisions & Gotchas:** Free trial first (14 days); mobile money paid manually and recorded in the console; access ending = read-only, never deletion; existing pharmacies active until 31 Jan 2027. Pitfalls hit: the transaction flag leaked between sales in one `sync_push` (restricted to sale-child tables, set only on pass); `complete_sale` UPDATEs sales after insert (allowed via flag); `currency_code` is `character` (cast `::text` in RETURNS TABLE functions); anon could execute new trigger functions (revoke from public); `Date.now()` fails the React purity lint rule in server components (use `new Date().getTime()`); console pages must each call `requirePlatformAdmin` (layout 404 runs in parallel with page queries). First prod `apply_migration` timed out awaiting user confirmation — verify before retrying.

### 2026-12-21 - SMS design
- **Goal:** Decide whether/how to add SMS.
- **Changes Made:** Design doc "PharmAxis: SMS messages" (https://claude.ai/artifact/3UtFZAxviVaVjgNfBrrQQW): outbox + `queue_sms` rule checks (consent, opt-out, quiet hours 21:00–07:00, daily cap, credit), sender Edge Function every 5 min, delivery/STOP handler, SMS credit ledger, phases and screens. Provider chosen: **Africa's Talking** (free sandbox for testing). No code yet.
- **Decisions & Gotchas:** SMS is the only new running cost; no prices quoted (check provider). Customer messages require recorded consent and never name medicines.

### 2026-12-21 - AI-agnostic handoff system
- **Goal:** Let any AI assistant pick up the project without chat history.
- **Changes Made:** Created `PROJECT_HANDOFF.md` (this file); added the "Universal AI Handoff & Session Log" instructions to `CLAUDE.md`.
- **Decisions & Gotchas:** No secrets or personal email addresses are written here; `docs/IMPLEMENTATION-STATUS.md` remains the detailed per-feature changelog.

### 2026-12-21 - Handoff enforcement (AGENTS.md + Stop hook)
- **Goal:** Make handoff updates reliable for Claude Code and visible to other assistants.
- **Changes Made:** `AGENTS.md` (start-here pointers, core rules, verbatim handoff block); `.claude/settings.json` Stop hook running `.claude/hooks/handoff-check.sh`.
- **Decisions & Gotchas:** The hook blocks the stop (asks Claude to update this file) only when files other than this file, `pnpm-lock.yaml` and `.claude/*` changed in the working tree or in commits after this file's last commit, and this file is not already edited. It nags once per distinct state (marker in `.git/handoff-hook-state`), honours `stop_hook_active` to avoid loops, and lets trivial changes pass after one reminder. It only runs in Claude Code; other tools rely on `AGENTS.md`.

### 2026-12-22 - SMS step 1: outbox and sender
- **Goal:** Build the SMS foundation from the design doc (no real SMS yet; Africa's Talking sandbox first).
- **Changes Made:** Migration `20261222000042_sms_outbox.sql` (`sms_messages`, `sms_opt_outs`, SMS columns on `platform_settings`, `app.normalize_phone`, `app.sms_parts`, `app.sms_send_after`, `app.queue_sms`, `platform_send_test_sms`, `sms_claim_batch`, `sms_record_send`, `sms_record_delivery`, `sms_record_inbound`, `verify_sms_token`, two Vault tokens, gate-exempt list extended). Edge Functions `sms-send`, `sms-callback`; adapter `_shared/sms-provider.ts`; `config.jsonc` verify_jwt off for both. Tests `db-tests/test/sms.test.ts` (14) and `core/test/sms-provider.test.ts` (5). `docs/DEPLOYMENT.md` → SMS (secrets, cron SQL, callback URLs).
- **Decisions & Gotchas:** `org_id` = the pharmacy a message is about (null only for PharmAxis test messages); `billed_to` platform/org decides who pays — org-billed messages are `no_credit` until step 3 adds `sms_credits`. STOP applies to the pharmacy that last texted the number; provider opt-outs and STOP to a PharmAxis message cover every pharmacy; STOP is respected for all kinds except login codes. AT does not sign callbacks, so the URL carries a Vault token. Cron only calls the function when something is due (free-plan friendly). Queued messages older than 2 days expire; 3 send attempts with 5/10-min back-off; a number whose last 3 messages failed is skipped. Not applied to production.

### 2026-12-22 - SMS step 1 published
- **Goal:** Owner approved ("Publish").
- **Changes Made:** Prod: migration `sms_outbox` applied via MCP; Edge Functions `sms-send` and `sms-callback` deployed (v1, verify_jwt off, with `_shared/sms-provider.ts`); pg_cron job `pharmaxis-sms-send` `*/5 * * * *`.
- **Decisions & Gotchas:** Smoke tests via `net.http_post` from SQL (results in `net._http_response`). The provider key belongs in Supabase function secrets, not in this session's environment, so the owner adds it in the Supabase dashboard. No message has been queued in prod.

### 2026-12-23 - Trial notice from day one; base unit on Add product
- **Goal:** Owner reported (1) new users can't tell they are on a trial, (2) Add product fixes the base unit to tablet.
- **Changes Made:** `packages/core/src/access.ts` `accessBanner` returns a compact trial notice when more than 7 days are left (`compact` flag); web `AccessBanner` renders it as a thin strip; Android shows it via the same banner. `product-form.tsx` (web) and `apps/mobile/src/app/product/new.tsx` gain Dosage form + Base unit for new products (no DB change: `create_product` already stores both, lower-casing the unit). Tests updated/added.
- **Decisions & Gotchas:** Also confirmed the console works for the platform-admin login; another login of the same owner is not an admin (left as is at the owner's word). Web needs a production deploy; Android ships with the next push's release build.

### 2026-12-23 - SMS provider switched to EgoSMS
- **Goal:** Africa's Talking would not let the owner create an API key; owner chose EgoSMS (Ugandan, public docs, sandbox, self-service sign-up).
- **Changes Made:** Rewrote `_shared/sms-provider.ts` for EgoSMS; `sms-send` reads `EGOSMS_*` secrets; `sms-callback` accepts the token in the path and parses JSON delivery reports; migration `20261223000043_sms_provider_egosms.sql` (provider default, provider-neutral delivery status words); tests updated; DEPLOYMENT/IMPLEMENTATION-STATUS updated.
- **Decisions & Gotchas:** EgoSMS replies HTTP 200 even on failure (check `Status`); "Failed" replies are permanent except balance; transport failures retried (no idempotency key → rare duplicate possible). No documented inbound/STOP → solve before step 4. Delivery-status words beyond "Success" are undocumented, so matching is by keyword. Published 2026-12-23 with approval: migration 0043, `sms-send` v2, `sms-callback` v2 (prod check: send → `no provider credentials`, callback → 200 `unknown`), web promoted (trial notice + base unit).

### 2026-12-25 - EgoSMS live; report SMS and pharmacy payment design
- **Goal:** Get SMS sending for real; owner asked for daily report SMS to owner-chosen numbers, paid by pharmacies.
- **Changes Made:** No code changes. Owner set up the live EgoSMS account and Supabase secrets (incl. `EGOSMS_LIVE=true`) and topped up. Tests from SQL (`app.queue_sms(null,'test',…)` + `net.http_post` to `sms-send` with Vault `sms_cron_token`): first "Wrong Username or Password." (was hitting the sandbox), then "Money Not Enough…" (zero balance), then two sends accepted at UGX 35.
- **Decisions & Gotchas:** EgoSMS pricing per its FAQ: default UGX 35/SMS, volume-dependent; VAT and minimum top-up not stated; top-ups can't be withdrawn. 160 chars per SMS, 153 per part for longer (70/67 with Unicode); each part billed. KYC requirements are not documented anywhere public. Quiet hours 21:00–07:00 Kampala are our own setting (`platform_settings`), not a provider rule; login codes and tests ignore them. Owner shared an API key in a screenshot and was told to regenerate it (assume rotated). Also answered: offline selling has no time limit (`SNAPSHOT_MAX_AGE_HOURS=24` exists in core but is unused; a stale-stock warning was offered, not built); a hypothetical sale to one pharmacy means transferring repo, Supabase project, Vercel project/domain, Android signing key, Resend and EgoSMS accounts, then giving that pharmacy lifetime access.

### 2026-12-27 - Daily report SMS to up to 2 numbers
- **Goal:** Owner asked for pharmacy owners to choose phone numbers (max 2) that receive the daily report by SMS; pharmacies paying is postponed.
- **Changes Made:** Migration `20261227000044_daily_report_sms.sql` (column + check, `set_daily_report_sms_phones`, `daily_report_sms_preview`, `app.daily_report_sms_text`, trigger `daily_report_runs_queue_sms`); friendly errors `invalid_phone`, `too_many_phones`; web SMS summary card + `saveReportSmsPhones` action; Android settings fields; DB + E2E tests; docs.
- **Decisions & Gotchas:** Owner's text format kept (`UGX.` with a dot). Only scheduled runs trigger SMS (send-now is email only, to avoid cost). ASCII "..." for shortened names, because a Unicode ellipsis would switch the SMS to 70-char Unicode parts. Reports prepared after 21:00 send at 07:00 (quiet hours). The SMS needs the daily report turned on (it rides on the scheduled run). `billed_to='platform'` because `queue_sms` blocks org-billed SMS until pharmacy credit exists.
- **Published 2026-12-27 (owner approval):** migration 0044 applied in prod; web promoted (`app.pharmaxis.shop`). Prod check: SMS text for the 5 oldest pharmacies is 1 part each; anon cannot run the trigger function. Android ships with the push build.
