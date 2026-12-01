# Android operational workflows — Account 2

## Delivered

- **Inventory:** Aurora search, low-stock/expiring/expired filters, accurate branch-labelled stock rows, cached-read warning, and barcode shortcut. Expiry filters use `report_expiry`; quantity and branch scope come from `v_stock_levels`.
- **Product detail:** branch-scoped batch list, expiry and restriction labels, sellable versus non-sellable quantity using shared `isSellable`, and FEFO order from the database snapshot. Cost fields are not selected for this screen.
- **POS:** new native tab using `get_pos_snapshot` and `complete_sale`. Product search supports name, generic, SKU and exact barcode; the screen previews eligible FEFO stock using `packages/core`, blocks prescription-only items from the general sale path, supports line discounts only when the session permission allows them, collects a configured payment method/cash tender/reference, and uses `computeCart` / `validatePayments`.
- **Sale confirmation:** the database rechecks permission, discounts, stock, expiry, FEFO allocation and payment totals. The server result is shown as a receipt with native share. Uncertain network results retain a stable `client_txn_id` and immutable request payload in screen state; edits are locked while that result is unresolved. Explicit server rejections release the pending request so the user can correct the cart.
- **Barcode scanner:** retained the Expo Camera, scan guard, haptics, torch, zoom, manual entry, permission rationale and recovery states; restyled its sheet for Aurora. When opened from POS, a successful scan returns the code to the POS snapshot lookup and honors any unit mapped to that barcode.
- **Purchasing:** new order list and detail screens with status, received quantities, branch access, role-gated approval/return-to-draft actions and self-approval messaging. Receiving captures batch number, required expiry, received quantity, cost and invoice details, then calls `save_goods_receipt` and `post_goods_receipt`. A saved draft receipt ID is retained so a posting retry does not create a second receipt.
- Main navigation now exposes Home, POS, Inventory, Orders and More. Scan and Alerts remain available through in-context controls and the persistent alerts shortcut. Authentication, session storage, branch access, update UI and existing More approvals are preserved.

## Verification added

`apps/mobile/test/pos-workflow.test.ts` covers shared FEFO/sellability ordering and barcode/SKU lookup. Existing secure storage, scan guard and update feed tests remain in place.

## Known limitations and follow-up

- Android POS is **online-only**. If connectivity fails during a charge, the screen keeps the request in component state for same-key retry; killing the process before the response is resolved loses that in-memory retry context. No separate mobile offline sales/outbox was added because the repository's durable offline transaction and sync implementation currently belongs to the web POS.
- The mobile POS currently handles one payment method per sale. It honors pack units encoded in scanned barcodes; manual pack-unit selection, split payments, customer selection, credit sales, prescription/Rx dispensing, refunds/reversals, cash-session management, and saved transaction history are not implemented in this phase. Prescription-only products and credit payment methods are therefore excluded from this flow.
- The native purchasing phase lists, approves and receives orders; creating/editing a PO remains in the existing web workflow. A dedicated mobile draft-PO form is follow-up work.
- The receipt can be shared through Android's share sheet. Thermal printing and a full receipt-history screen are not implemented here.
- Receiving's save and post RPCs are separate calls by design. The UI retains a draft ID after a confirmed save if posting fails. If the connection drops after the server saves but before the client receives that ID, staff should verify the draft receipt in the existing purchasing workflow before retrying.
- No Android device/emulator, TalkBack, font-scaling, camera hardware, or visual regression pass was available in this environment.

## Test status

`pnpm --filter @pharmaxis/mobile typecheck` passes. `pnpm --filter @pharmaxis/mobile test` passes all 15 tests across 4 files, including the new FEFO and barcode/SKU helpers. `git diff --check` passes.
