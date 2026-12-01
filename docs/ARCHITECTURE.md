# Architecture

## Overview
```
 Browser / PWA (Next.js 16)          Android (Expo SDK 58)
   │  Server Components + Actions      │  supabase-js (user JWT)
   │  POS: IndexedDB + Service Worker  │  SQLite cache + POS outbox
   ▼                                   ▼
 Supabase: Postgres 17 (RLS, SECURITY DEFINER RPCs, triggers), Auth, Data API, Storage
```
Shared TypeScript in `packages/core`: permissions, money, cart arithmetic (mirrors `complete_sale`), FEFO allocation, expiry rules, offline sync protocol, zod schemas, CSV, generated DB types.

## Principles
- **The database enforces the rules.** All multi-step operations (sale, refund, goods receipt, adjustment approval, transfer, stocktake approval, expense…) are PL/pgSQL functions that check permissions and run atomically. RLS isolates tenants and branches for every read. Clients cannot write ledger tables.
- **Thin server layer.** The web app uses the user's JWT for every query (RLS applies). The only privileged key use is sending staff invitation emails (`getAdminAuthClient`), after the invitation itself was authorised by an RPC.
- **Idempotency** on every transaction submitted by a client (UUIDs generated on the device).

## Web app
- App Router, no Cache Components (fully dynamic per request; every page reads the session). `src/proxy.ts` refreshes the Supabase session and redirects signed-out users (optimistic only).
- `src/lib/session.ts` resolves user, organisations, active org/branch (cookies), accessible branches and permission grants (`my_permissions`). UI hides controls by permission; the DB re-checks.
- Server Actions in each route's `actions.ts`, calling RPCs via `callRpc` with friendly error mapping (`parseDbError`).
- Failed Data API calls are logged server-side as `[pharmaxis:db-error]` (no tokens/bodies).
- Security headers in `next.config.ts`.

### POS (offline-first)
- Route `/pos` is outside the app shell so it can boot from the service-worker cache.
- `src/pos/db.ts` (Dexie/IndexedDB, one DB per org+branch): products, units, barcodes, batches, payment methods, **outbox**, receipts, held sales, meta (current cart, device, receipt sequence).
- `src/pos/engine.ts`: snapshot download (`get_pos_snapshot`), outbox push (`sync_push`, chunks of 25, Web Lock across tabs, exponential backoff), persistent storage request.
- Sale path: online → `complete_sale` (server validation); on network failure → same `client_txn_id` written to the outbox as an offline sale (so a request that actually reached the server resolves as a duplicate).
- `public/sw.js`: network-first navigations with cached `/pos` fallback, cache-first hashed assets, never caches API calls.

## Android app
Expo Router tabs (Home, POS, Inventory, Orders, More). Session tokens in Android Keystore via `expo-secure-store` (chunked). SQLite caches authorized snapshots and persists POS transactions, terminal metadata and sequence state. Registered terminals submit offline sales through the same `sync_push` protocol and allocation rules as web POS. Approval and purchasing operations require a connection; RLS and RPC permission checks remain authoritative.

## Rendering model decision
Next 16 enables Cache Components by default. PharmAxis is per-user operational data, so it runs without them (documented in `next.config.ts`) to avoid Suspense wrapping every session read. Revisit for marketing pages only.

## Deployment
Vercel (web) + Supabase (DB/Auth/Storage). See `DEPLOYMENT.md`.
