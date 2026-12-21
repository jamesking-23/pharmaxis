# CLAUDE.md — working on PharmAxis

Read `docs/ARCHITECTURE.md`, `docs/DATABASE-DESIGN.md` and `docs/BUSINESS-RULES.md` before changing a module.

## Non-negotiables
- The database is the authority. Every multi-table business operation is a `SECURITY DEFINER` RPC that checks permissions (`app.require_permission`) and runs in one transaction. Never move business logic or permission checks into the UI only.
- `stock_movements`, `journal_entries/lines`, `payments`, `refunds`, `audit_events`, `dispensing_records` are append-only. Batch `qty_on_hand` changes only via the ledger trigger. Completed sales are never edited — use refunds/reversals.
- Every sale/refund carries a client-generated UUID (`client_txn_id` / `client_refund_id`) for idempotency.
- Cost columns (`batches.unit_cost`, `stock_movements.unit_cost`, `products.default_purchase_price`) are hidden by column grants. Never `select("*")` on `batches`, `stock_movements` or `products` from the Data API — list columns explicitly; read costs through `v_batch_costs`, `v_product_costs`, `v_movement_costs`.
- User reference columns have parallel FKs to `profiles` (migration 0009) so embeds like `creator:created_by(full_name)` work. Keep that pattern for new tables (add both FKs).
- Do not invent regulatory requirements, tax rates, or provider confirmations.
- Never commit secrets. `.env*` files are git-ignored; only `.env.example` is committed.

## Workflow
- New schema change → new file in `supabase/migrations/` (never edit an applied migration in a deployed environment) → `pnpm db:reset` → `pnpm lint:sql` → `pnpm test:db` → `pnpm db:types`.
- Keep `packages/core/src/permissions.ts` identical to the `permissions` seed (a DB test enforces it).
- Web: Next.js 16 App Router **without** Cache Components (`next.config.ts`). Read `apps/web/node_modules/next/dist/docs/` before using Next APIs. Server actions live next to pages in `actions.ts` and call RPCs through `callRpc` (friendly error mapping).
- Mobile: Expo SDK 58 — use `npx expo install`; consult versioned Expo docs.
- Before finishing: `pnpm -r typecheck`, `pnpm --filter @pharmaxis/web lint`, unit + DB tests, and E2E for UI changes. Update `docs/IMPLEMENTATION-STATUS.md`.

# Universal AI Handoff & Session Log

Maintain `PROJECT_HANDOFF.md` in the root of this repository as a live, AI-agnostic source of truth for any AI assistant.

## When to update `PROJECT_HANDOFF.md`
1. Automatically after completing any feature, bug fix, schema/API change, or architectural decision.
2. Immediately whenever the user says **"checkpoint"**, **"sync"**, or **"log this"**.
3. Before ending a session or whenever the conversation gets long.

## How to update `PROJECT_HANDOFF.md`
- **Update Section 1 (`Current State`)** in place so it always reflects the latest architecture, working features, known issues, and next steps.
- **Append to Section 2 (`Chronological Session Log`)** with a new dated entry (`### YYYY-MM-DD - [Topic]`) covering Goal, Changes Made, and Decisions & Gotchas. Never overwrite past log entries.
- **Security & Density Rules:** Never write API keys, tokens, passwords, or `.env` secrets into `PROJECT_HANDOFF.md`. Keep entries concise, technical, and high-signal so any AI can read the entire file quickly without wasting context tokens.
