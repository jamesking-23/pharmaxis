# PharmAxis

**Pharmacy operating system — Run smarter. Control better. Grow stronger.**

PharmAxis brings sales, batch inventory, purchasing, dispensing, finance, regulatory records, staff and business intelligence into one platform for retail pharmacies, starting in Uganda.

| Platform | Status |
| --- | --- |
| Web app (Next.js, installable PWA) with offline-first POS | Implemented, tested |
| Android companion (Expo / React Native) | Core and secondary workflows implemented; physical-device validation pending |
| Windows desktop (Tauri) | Deferred by decision — see `docs/ROADMAP.md` |

## Repository layout

```
apps/web          Next.js 16 web app + PWA (POS works offline)
apps/mobile       Expo SDK 58 Android app
packages/core     Shared business rules, validation (zod), money, FEFO, sync protocol, DB types
packages/db-tests Database integration tests (Vitest + pg) against local Supabase
supabase/         Config and version-controlled SQL migrations (schema, RLS, RPCs, reports)
scripts/          Demo seed (local only), PL/pgSQL linter
docs/             Product, architecture, database, security, offline, testing, deployment docs
```

## Quick start (local)

Requirements: Node 22+, pnpm 10, Docker.

```bash
pnpm install
```

```bash
pnpm db:start            # local Supabase (Postgres, Auth, Data API, Storage)
```

```bash
pnpm db:reset            # apply all migrations to the local database
```

```bash
pnpm seed:demo           # optional DEMO organisation, users and data (local only)
```

```bash
cp apps/web/.env.example apps/web/.env.local   # then fill in the local values printed by `supabase start`
```

```bash
pnpm dev                 # http://localhost:3000
```

Demo sign-in (local seed only): `owner@demo.pharmaxis.local` / `DemoPass2026!` (also `cashier@…`, `pharmacist@…`).

## Tests

```bash
pnpm --filter @pharmaxis/core test        # business-rule unit tests
```

```bash
pnpm test:db                              # 45 database integration tests (needs local Supabase)
```

```bash
pnpm --filter @pharmaxis/web build && pnpm test:e2e   # Playwright E2E against the production build
```

```bash
pnpm lint:sql                             # static analysis of every PL/pgSQL function
```

See `docs/TESTING-STRATEGY.md` and `docs/IMPLEMENTATION-STATUS.md` for coverage and results.

## Important notices

- PharmAxis is **not** certified or approved by any regulator. Legal requirements must be verified — see `docs/BUSINESS-RULES.md` and the in-app Requirements register.
- No payment provider is integrated. Mobile money and card payments are **recorded manually** and are never marked provider-verified.
- No tax rates are pre-configured and there is no EFRIS integration.
