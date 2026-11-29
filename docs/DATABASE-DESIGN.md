# Database design

Postgres 17 on Supabase. Migrations in `supabase/migrations/` (apply in order):

| # | File | Contents |
| --- | --- | --- |
| 1 | foundation | Profiles, organisations, branches, memberships, permissions, roles, user_roles, invitations, devices, settings, document counters, audit log, permission helpers (`app.*`) |
| 2 | catalogue_inventory | Tax rates, categories, brands, dosage forms, products, units, barcodes, price history, suppliers, customers, batches, **stock_movements ledger**, FEFO allocation, adjustments, transfers, stocktakes, cost views |
| 3 | finance | Chart of accounts, journal entries/lines (balanced by deferred constraint trigger), payment methods, expenses |
| 4 | purchasing_inventory_ops | Purchase orders, goods receipts, supplier invoices/payments/returns, disposal register, all inventory workflow RPCs |
| 5 | sales_dispensing_sync | Cash sessions, sales, sale items, batch allocations, payments, refunds, customer credit, prescriptions, dispensing records, sync conflicts/operations, `complete_sale`, `refund_sale`, `sync_push`, `get_pos_snapshot` |
| 6 | onboarding_staff_compliance | Permission catalogue + role templates, `create_organisation` bootstrap, staff RPCs, inspections, requirements register, storage bucket |
| 7 | reports | Dashboard and report functions (timezone-aware, permission-checked, journal-reconciled) |
| 8 | additions | Prescription item mapping, device allocation |
| 9 | profile_relationships | Parallel FKs from user columns to `profiles` for Data API embeds |

## Key design decisions
- **Tenancy:** every business row carries `org_id`; branch-scoped rows carry `branch_id`. RLS uses `app.is_org_member`, `app.can_access_branch`, `app.has_permission(org, perm, branch)` (SECURITY DEFINER, fixed `search_path`).
- **Quantities** are integers in each product's base unit. Pack units have a factor and their own price.
- **Money** is `numeric(18,2)`; unit costs `numeric(18,4)`. No floating point anywhere in the database.
- **Stock ledger:** `stock_movements` is append-only (update/delete raise). A BEFORE INSERT trigger locks the batch row (`FOR UPDATE`), rejects negative balances and maintains `batches.qty_on_hand` and `balance_after`. A guard trigger blocks direct quantity edits. Batches start at zero.
- **FEFO:** `app.allocate_fefo` locks sellable batches ordered by preferred batch, expiry (nulls last), received time. Sellable = `available` status and expiry > date + configured minimum shelf life.
- **Costing:** specific identification by batch. COGS = Σ(allocated qty × batch unit cost). Free goods blend into batch cost: `qty_received × cost / (qty_received + qty_free)`.
- **Returns:** refunds create a separate *quarantined* batch (same batch number, expiry, cost; `parent_batch_id`); reversals (error correction) return stock to the original batch.
- **Journal:** `app.post_journal` writes balanced lines (skips zero lines, normalises negatives); entries are immutable; voids post reversing entries.
- **Idempotency:** `sales(org_id, client_txn_id)` and `refunds(org_id, client_refund_id)` are unique; `complete_sale` takes an advisory lock on the key then returns the existing sale.
- **Numbering:** gap-free per org/branch/type via row-locked `document_counters` (e.g. `KLA-000123`, `PO-KLA-000001`). Offline receipts keep device numbers `KLA-D02-000045`.
- **Timestamps** are `timestamptz` (UTC); business dates use the organisation timezone.
- **Cost confidentiality:** column grants hide cost columns; owner-privileged views with explicit permission filters expose them to authorised users.

## Main entities
organisations, branches, profiles, memberships, roles, role_permissions, user_roles, staff_invitations, devices, organisation_settings, audit_events · products, product_units, product_barcodes, product_categories, product_brands, tax_rates, product_price_history · suppliers, customers · batches, stock_movements, stock_adjustments(+lines), stock_transfers(+lines, items), stocktakes(+lines), disposal_records · purchase_orders(+lines), goods_receipts(+lines), supplier_invoices, supplier_payments, purchase_returns(+lines) · cash_sessions, cash_movements, sales, sale_items, sale_item_allocations, payments, refunds(+items), customer_account_entries · prescriptions(+items), dispensing_records · accounts, journal_entries, journal_lines, expenses · sync_operations, sync_conflicts · inspection_records, regulatory_requirements.

## Schema change process
New migration → `pnpm db:reset` → `pnpm lint:sql` → `pnpm test:db` → `pnpm db:types`. Never reset or drop production data; production migrations are applied with review (see `DEPLOYMENT.md`).
