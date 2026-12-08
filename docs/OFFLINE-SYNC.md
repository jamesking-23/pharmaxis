# Offline operation and synchronisation

## Goal
A pharmacy keeps selling through a full working day without internet (≥ 10 hours), across several cashiers and terminals, surviving restarts and power cuts, without losing or duplicating transactions, and without silently corrupting stock or financial records.

## Web/PWA design (implemented)
| Concern | Mechanism |
| --- | --- |
| App availability offline | Service worker caches `/pos` (on each successful online load) and hashed assets; navigations fall back to the cached POS shell |
| Data for selling | `get_pos_snapshot` → IndexedDB (products, units, barcodes, sellable batches, payment methods, settings); refreshed every 10 min when online and after confirmed syncs |
| Durable transactions | Sale written to the IndexedDB **outbox** and receipts store in one transaction **before** the UI reports success |
| Identity | Registered device (`register_device`) with a short code; receipts numbered `BRANCH-DEVICE-SEQ`, sequence persisted |
| Idempotency | `op_id` = `sales.client_txn_id`; retries and duplicates return `duplicate` |
| Push | `sync_push` in chunks of 25; each op in its own sub-transaction; Web Lock prevents concurrent pushes across tabs; exponential backoff; `online` event and 30 s timer |
| Crash / power loss | In-progress cart persisted on every change and restored; ops left "syncing" are retried; `navigator.storage.persist()` requested and its result shown |
| Visibility | Header shows online/offline, pending and failed counts; sync panel lists every op, errors and retry |
| Local stock | Snapshot − pending local sales, optionally limited to the device's **offline allocation %** so terminals in one branch cannot oversell each other; always labelled as an estimate |
| Cashier attribution | Offline ops carry the cashier's id; the server accepts it only for an active member allowed to sell at that branch, otherwise records a conflict |

## Conflict policy (by domain — no last-write-wins)
- **Stock:** server re-allocates FEFO as of the sale date, preferring the device's batch. Shortfalls are recorded as unallocated quantity + `oversold_offline` conflict; no negative stock.
- **Restricted batch** (recalled/quarantined/expired by sync time): not used; other batches allocated; `batch_restricted_at_sync` conflict.
- **Price/discount/Rx/credit rule breaches:** sale recorded, conflict raised for review.
- **Cash session closed** before sync: `synced_after_session_close` conflict.
- **Receipt number collision:** new number assigned, conflict logged.
- Conflicts are reviewed under Inventory → Sync conflicts (resolve/dismiss with notes, audited).

## Tested
- DB: offline sale synced twice (scenario 8); bad op does not block others; oversold offline; recall after offline; revoked device; **full-day outage: 2 devices × 3 cashiers × 160 sales over 10 h, overlapping chunks, lost responses and retries → exactly 160 sales, totals exact, stock never negative, shortfall surfaced as conflicts**.
- E2E (production build, real service worker): offline sale → **reload while offline** (scenario 15) → reconnect → synced once with `origin = offline`; interrupted cart recovery.

## Limitations (honest)
- Browser storage can be evicted when persistence is not granted, or cleared by the user. Install as an app and keep the persistent-storage indicator green; sync frequently.
- A device whose browser profile is wiped before syncing loses its unsynchronised sales. Mitigation: sync when online, UPS (below). If this risk is unacceptable for a customer, a Tauri desktop client with SQLite is the documented path (`ROADMAP.md`).
- Offline sign-in is not possible; the device must already be signed in. Prescription-only items cannot be dispensed offline. Refunds are online-only. Central stock is not real-time while devices are disconnected.
- First load on a new device requires connectivity to download data.

## Power resilience (operational guidance)
Software cannot run when devices lose power. Recommended: UPS for the POS terminal, receipt printer and router (≥ 30–60 min), laptops/tablets with healthy batteries, and closing/syncing before planned outages. PharmAxis persists each committed sale immediately, so an abrupt shutdown loses at most an unfinished cart (which is restored on restart).

## Android
Cached data is shown while offline. On a registered terminal the POS can also sell offline: each sale is saved to an on-device outbox (`apps/mobile/src/lib/pos-sync.ts`) with an offline receipt number (branch–device–sequence), stock is estimated from the last snapshot limited by the device's offline allocation, and queued sales are pushed with the same idempotent `client_txn_id` when the connection returns. Prescription-only items, refunds and back-office tasks need a connection.
