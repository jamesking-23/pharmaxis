# Business rules

Each rule is classified: **[Policy]** configurable business policy · **[Practice]** recommended operational practice · **[Verify]** awaiting regulatory verification. No rule here is presented as confirmed Ugandan law.

## Regulatory status
PharmAxis has not been certified or approved by any regulator. Requirements to verify with authoritative sources (e.g. the National Drug Authority and the National Drug Policy and Authority Act, the Pharmaceutical Society of Uganda, the Uganda Revenue Authority for tax/EFRIS) include: prescription record retention and fields, controlled-medicine registers and classifications, disposal procedures, premises licensing, and tax treatment of medicines. The in-app **Requirements register** tracks these; only an authorised user can mark one "confirmed legal", and must cite the source.

## Inventory
- Stock changes only through ledger movements with a type, reference and user. [Practice]
- FEFO allocation for sales and transfers. [Practice]
- Expired, recalled, quarantined and damaged stock can never be sold (enforced in the database). [Practice]
- Minimum remaining shelf life before sale: configurable, default 0 days (expiry date must be after the sale date). [Policy]
- Expired stock cannot be received. [Policy]
- Adjustments require a reason and, by default, approval by a different user (owners exempt; self-approval configurable). [Policy]
- Stocktake variances post only after approval by someone other than the submitter. [Policy]
- Customer returns are quarantined pending inspection; never resold automatically. [Practice]
- Disposal records capture quantity, reason, method, witness and authority reference. [Verify]
- **Every new product has a category** (database trigger `products_require_category`, for any signed-in user: forms, imports, both apps). A missing category can be created on the spot from the product form; imports create new category names automatically and match existing names regardless of capitals. A product's category can be changed but not cleared. Products created before this rule stay valid until edited. [Policy, owner request 2026-12-07]

## Pharmacy access (subscription)
- A pharmacy is on trial, active (until `paid_until`, or lifetime) or suspended. When the trial or paid period ends it becomes read-only ("pending payment"): no sales, stock or data changes; reading, exporting and support still work; nothing is deleted.
- Only PharmAxis platform admins change access; every change is logged with a note. Offline sales made before the end are accepted within the grace period.

## Ownership
- Every pharmacy keeps at least one active owner. [Practice]
- **Principal (original) owner** (`organisations.principal_owner_id`): co-owners added later cannot remove, suspend, change the roles or PIN of, or change the photo of the principal owner. Only the principal owner can hand the position on, by a full ownership transfer; if the principal owner leaves, the longest-standing remaining owner takes it. [Policy, owner request 2026-12-07]

## Sales
- Server recomputes all totals; client totals are ignored.
- Payments must equal the total exactly; cash may be over-tendered (change recorded).
- Mobile money, bank and card require a reference (configurable) and are recorded as "manual"; nothing is marked provider-confirmed without a verified integration.
- Discounts require `sales.discount` and are capped (default 10%, owners exempt). Price overrides require `sales.override_price`. [Policy]
- **Agreed price.** A seller may charge a price agreed with the customer. Lower than the list price needs `sales.discount` or `sales.override_price`; higher needs `sales.override_price`. No line may be charged below the product's **lowest selling price** (`products.min_selling_price`, per base unit × pack factor) or, when none is set, below its purchase price; owners are exempt. Without either floor, an agreed lower price obeys the discount cap. The till receives the lowest price, never the cost. [Policy, owner request 2026-12-07]
- **Catalogue permission scope.** `products.manage` is organisation-wide: a role granted at one branch can still create and edit products (matching the product tables' row policies). [2026-12-07]
- Prescription-only and controlled products require a linked **verified** prescription item with remaining quantity, sold by a user with `dispensing.dispense` (enforcement configurable, on by default). Product classifications are business configuration. [Verify]
- Cash sessions are retired (19 Dec 2026, owner request): cash sales and refunds need no open session and are not linked to one. `ensure_cash_session` returns null; old sessions stay as history (the last open ones were closed with counted = expected, no variance). [Policy]
- POS terminals register themselves for offline selling (`ensure_pos_device`, needs `sales.create`) on their first online sync. A terminal a manager revoked does not re-register itself; a manager can register it again from the Synchronisation panel.
- Completed sales are immutable; corrections use refunds (stock to quarantine) or reversals (stock to original batch, `sales.reverse`).
- Credit sales require the organisation setting, a credit-enabled customer, `sales.credit` and the credit limit. [Policy]

## Offline sales
- Offline sales already happened physically, so the server **accepts** them and records rule exceptions as sync conflicts (oversold stock, batch restricted at sync, price/discount/Rx violations, late cash session) for review. Structural errors (bad data) are rejected and stay visible on the device.
- Unmatched offline quantity (more sold than recorded stock) is costed at the device's batch cost and treated as unrecorded stock found and sold (Dr COGS / Cr inventory adjustments) — no negative stock is ever created.
- Prescription-only products cannot be dispensed offline (no verification possible).

## Purchasing
- Goods can be received against approved POs or directly; only posted receipts change stock and create a payable (due = invoice date + supplier terms).
- PO approval requires `purchasing.approve_po` and a different user than the creator (configurable).

## Finance
- Every financial event posts a balanced journal entry linked to its source; entries are immutable.
- Gross profit = revenue (excluding tax) − returns − COGS at actual batch cost.
- No tax rates are pre-configured; PharmAxis makes no tax-compliance claim. [Verify]
