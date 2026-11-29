# Implementation status

_Last updated: 2026-11-29. Branch: `claude/pharmaxis-platform-architecture-u5ntoa`._

Legend: ✅ implemented and tested · 🟡 implemented, limited testing or partial scope · ⬜ not started / blocked

## Environment findings
- GitHub repository was empty → greenfield monorepo.
- Supabase: the only project ("strucal") is a different live product. **PharmAxis was not installed there.** A dedicated project is needed (requires owner approval).
- Vercel: no PharmAxis project. Nothing deployed.
- All development and testing used a local Supabase stack (Postgres 17, Auth, Data API, Storage) via the Supabase CLI.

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
| Android app builds and workflows tested | 🟡 | Typecheck + Android Hermes JS bundle (`expo export`) succeed; 2 unit tests. **No APK/AAB built** (needs EAS account) and no device/emulator tests yet |

### Quality
| Criterion | Status |
| --- | --- |
| Critical tests pass | ✅ 18 core + 45 DB + 10 E2E + 2 mobile = 75 passing |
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
| Android | 🟡 | Foundation screens; approvals; read-only cache |

## Bugs found and fixed during testing (examples)
- Journal balance check ran with caller privileges → cashiers' sales failed (made SECURITY DEFINER).
- POS Enter used stale search results under fast typing/scanners (now searches synchronously).
- Profile embeds failed silently → empty lists (migration 0009 + server error logging + E2E check).
- Blank optional numbers coerced to 0/NaN in forms (schema fix + tests).
- Online POS blocked sales on stale local stock (now server-authoritative online).

## Required manual actions from the owner
1. Approve creating a dedicated Supabase project for PharmAxis (do not reuse "strucal").
2. Approve creating a Vercel project and a preview deployment; production only after review.
3. Provide SMTP credentials for auth emails (via Supabase dashboard) and a domain when ready.
4. Expo account for Android builds.
5. Engage a pharmacist/regulatory adviser to verify Ugandan requirements.

## Next-step checklist
See `ROADMAP.md` → "Next — to reach commercial release".
