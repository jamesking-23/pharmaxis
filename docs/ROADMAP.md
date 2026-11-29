# Roadmap

## Done (this release candidate)
Multi-tenant foundation, RLS, roles/permissions; catalogue; batch inventory with ledger and FEFO; purchasing with approvals and payables; offline-first POS (PWA); refunds/reversals; prescriptions and dispensing; double-entry finance; 21 reports; compliance registers; staff, branches, settings, devices, export; Android companion foundation; 75 automated tests.

## Next — to reach commercial release
1. Provision dedicated Supabase + Vercel projects; preview deployment; production SMTP; backups/PITR.
2. Regulatory verification with NDA / PSU sources; update the requirements register and any rule changes.
3. Pilot with 1–2 pharmacies: data import from their current system, staff training, feedback.
4. Thermal printer integration beyond browser printing (ESC/POS via WebUSB/WebSerial or desktop bridge); cash drawer kick.
5. MFA in UI, CSP header, Vercel firewall rate limits, security review / pen test.
6. Android: EAS development & preview builds, device testing, push notifications for alerts/approvals.
7. Performance: load test with realistic volumes (≥ 10k products, ≥ 1M movements); add indexes/materialised summaries where needed.
8. Accessibility audit (axe) and visual regression tests.

## Later
- Payment provider integrations (MTN MoMo, Airtel Money) with verified webhooks; EFRIS integration after tax verification.
- Subscription billing and licensing on the existing `plan_code`/`plan_status` hooks.
- Supplier price lists, automatic reorder suggestions to draft POs, consignment stock.
- Insurance/medical-scheme claims; loyalty.
- **Windows desktop (Tauri + SQLite):** re-assess when a customer needs guaranteed local durability beyond browser storage, direct hardware control (printers/drawers/scales), or multi-day offline operation. The sync protocol (`sync_push`, idempotent ops, conflicts) and `packages/core` are already client-agnostic.
- Additional markets: currency/timezone already configurable; localisation of UI text.
