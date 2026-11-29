# PharmAxis — Product Requirements

## Vision
A single source of truth for pharmacy operations: what is in stock (by batch, cost and expiry), what was sold and dispensed, what was purchased and is owed, how much the business earns, and which operational problems need attention — replacing spreadsheets, paper registers and disconnected tools.

**Positioning:** premium pharmacy operating system. **Initial market:** Uganda (UGX, Africa/Kampala). **Segments:** independent, medium and large pharmacies and multi-branch chains.

## Users and roles
Owner, Administrator, Branch manager, Pharmacist / authorised dispenser, Cashier, Inventory officer, Accountant. Roles are templates copied into each organisation and are editable (except Owner). Assignments are organisation-wide or per branch.

## Modules (initial release scope)
| Module | Key capabilities |
| --- | --- |
| Authentication & onboarding | Sign-up, sign-in, password recovery/reset, invitations, organisation + first branch creation, setup checklist, CSV import of products and opening stock |
| Dashboard | Role-aware KPIs (sales, gross profit, stock value, payables, receivables), expiry/low-stock/restricted alerts, approvals queue, trends, top products, categories, payment mix, branch performance — all linked to detail |
| Product catalogue | Medicines and non-medicines, generic/brand, ingredients, strength, form, base unit, pack units, barcodes, prices and price history, reorder levels, classification |
| Inventory | Batch stock, append-only ledger, FEFO, expiry monitoring, adjustments with approval, transfers, stocktakes with variance approval, quarantine/recall/disposal, sync conflicts |
| Point of Sale | Fast keyboard/scanner-first POS, FEFO, pack units, discounts/overrides by permission, split payments, receipts, held sales, recovery, cash sessions, refunds/reversals, offline selling |
| Purchasing | Suppliers, purchase orders with approval, goods receiving (batch/expiry/cost, short deliveries, free goods), payables, supplier payments, returns |
| Customers & prescriptions | Customers/patients, credit accounts, prescriptions (Received → Verified → Partially dispensed/Dispensed → Closed), dispensing records |
| Finance | Double-entry journal posted from every financial event, expenses, receivables, payables, P&L, trial balance |
| Reports | 21 reports across sales, inventory, purchasing, finance and staff with period/branch/currency/method headers, print/PDF and CSV |
| Compliance | Dispensing, controlled, prescription and disposal registers; inspections; requirements register with explicit verification status; audit trail |
| Staff & branches | Invitations, roles and permission matrix, suspension, branches |
| Settings | Business details, policies, receipts, payment methods, tax rates, devices, data export |

## Platform strategy
1. Full web app, installable as a PWA, with an offline-first POS (IndexedDB + service worker).
2. Android companion app focused on oversight: dashboard, inventory lookup, scanning, alerts, approvals.
3. Windows (Tauri) desktop **deferred** until browser limits or customer needs justify it; the sync protocol and shared core are client-agnostic.

## Out of scope for the initial release
AI clinical recommendations or automated prescribing; payment-provider integrations (boundary documented); tax/EFRIS integration; subscription billing (data model hooks exist).

## Acceptance criteria
See the prompt-derived checklist in `IMPLEMENTATION-STATUS.md`, which records what is demonstrably satisfied and what is not.
