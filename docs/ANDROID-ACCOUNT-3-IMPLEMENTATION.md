# Android secondary modules — Account 3

## Delivered

All screens are Expo Router / React Native screens using the Aurora theme in `apps/mobile/src/lib/theme.ts` and shared controls from `apps/mobile/src/components/ui.tsx`. Data is read through the existing Supabase client under RLS, and writes use existing RPCs where the backend owns a workflow.

- **Customers and prescriptions:** searchable customer accounts, permission-gated patient details, branch-scoped prescription lists and details, prescription creation, verification, medicine mapping, dispense hand-off to POS, and customer credit payment through `record_customer_payment`.
- **Suppliers:** supplier directory, payable balances, invoice and payment history, supplier creation, and invoice-aware payment through `record_supplier_payment`.
- **Finance and receivables:** journal-backed P&L, expense recording through `record_expense`, customer-account ledger and existing report links.
- **Reports:** native views for sales, valuation, expiry, low stock, P&L, trial balance and staff activity using the existing report RPCs and their permission checks.
- **Compliance:** requirements, inspections, dispensing, controlled medicine, prescription, disposal and audit registers. Requirement entries remain unverified; no legal certification is implied.
- **Branches:** accessible branch listing, permitted performance summary, branch switching and authorised branch management.
- **Staff and roles:** staff list, invitation creation/revocation, status and role assignment via existing staff RPCs; custom role permission matrix backed by the established role tables and `PERMISSIONS` catalogue.
- **Settings and devices:** organisation and operational settings, payment methods, taxes, branch hours, daily report configuration and history, device allocation and revocation.
- **Alerts:** existing report-backed expiry and low-stock alerts, branch-scoped and cached for offline viewing with explicit refresh state.
- **Navigation:** the More screen exposes available secondary modules based on permissions, and native stack routes use the shared dark emerald surfaces.

## Verification

- `apps/mobile/node_modules/.bin/tsc.cmd --noEmit` — passes.
- `apps/mobile/node_modules/.bin/vitest.cmd run` — 15 tests pass across 4 files.
- `apps/mobile/node_modules/.bin/expo.cmd export --platform android --output-dir dist` — Android Hermes bundle exports successfully.
- Physical Android device/emulator, live service workflows, screen-size review, TalkBack, keyboard overlap and safe-area checks were not available in this run.

## Known limitations

- Push notifications are not enabled by the repository backend. Alerts display live/cached expiry and stock reports; approval items remain in the existing More workflow.
- Invitation records can be created, but the native app does not send email. Email delivery requires configured provider services.
- Payment-provider verification is not implemented; mobile money and card receipts retain their existing manually recorded status.
- No new bank reconciliation, cash movement UI, export or unsupported supplier-invoice creation workflow was introduced. Existing web modules retain those established scope gaps.
- Physical-device and multiple Android screen-size QA remains outstanding.
