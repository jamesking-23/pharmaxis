# Android operational workflows — Account 2

## Delivered

- **Inventory:** Aurora search, low-stock/expiring/expired filters, branch-labelled stock rows, cached-read warning, barcode shortcut and product detail with batch/expiry/restriction data. Sellability and FEFO use the shared rules and database snapshot; sensitive costs are permission-scoped.
- **POS:** native product discovery by name, generic, SKU and barcode; pack selection; FEFO-aware stock preview; permission-gated discounts; customer and verified prescription linking; split payments, credit eligibility, cash sessions, and server-confirmed receipts. The server remains authoritative for permissions, discount limits, stock, expiry, FEFO, prescription dispensing and payment totals.
- **Durable sale recovery:** transaction requests are persisted to SQLite before submission with a stable idempotency key. Uncertain online outcomes can retry the exact payload. Registered terminals can use the shared `sync_push` protocol and existing offline allocation rules. Queued operations survive app restart and sign-out; rejected operations show the server reason and can be retried after correction.
- **Receipt and history:** receipt share and Android print dialog (including available system printer services); branch-scoped sale history and detail show transaction, payment and refund information. Refunds and reversals call the established `refund_sale` RPC, require reason and permission, preserve idempotency across network retries, and use the backend's quarantine/reversal inventory rules.
- **Barcode scanner:** Expo Camera with scan guard, haptics, torch, zoom, manual entry, permission rationale and recovery states. A successful scan returns the code to POS and honors the barcode's configured unit.
- **Purchasing:** PO list and detail with status, approval workflow and goods receipt. Mobile create/edit saves through `save_purchase_order` and optionally submits through `submit_purchase_order`; receiving captures batch/expiry/quantity/cost/invoice then calls `save_goods_receipt` and `post_goods_receipt`. A saved receipt ID is retained for a posting retry.
- Main navigation exposes Home, POS, Inventory, Orders and More. Sales history is reachable from More when permitted. Scan and Alerts remain available through in-context controls and the persistent alerts shortcut. Authentication, secure session storage, branch access and app update UI are preserved.

## Verification

The mobile test suite covers the POS FEFO/sellability and barcode/SKU helpers, scan guard, secure storage and update feed.

## Remaining limitations

- An Android device or emulator was not available here, so camera hardware, TalkBack, font scaling, safe-area behavior, live server workflows and physical printer output still need a device session.
- Printing uses Android's native print dialog. Raw ESC/POS thermal printing and cash-drawer pulses require a printer integration and target hardware validation.
- When a goods receipt save succeeds remotely but its response is lost before the app receives the draft ID, staff should inspect existing receipts before creating another, as the receipt RPC does not expose a client idempotency key.

## Test status

`pnpm --filter @pharmaxis/mobile typecheck` passes. `pnpm --filter @pharmaxis/mobile test` passes all 15 tests across 4 files. `pnpm --filter @pharmaxis/mobile bundle:android` exports the Android Hermes bundle successfully. `git diff --check` passes.
