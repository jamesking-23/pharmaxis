# Testing strategy

| Layer | Tool | Location | Count | Command |
| --- | --- | --- | --- | --- |
| Business rules | Vitest | `packages/core/test` | 18 | `pnpm --filter @pharmaxis/core test` |
| Database integration (real Postgres + RLS) | Vitest + pg | `packages/db-tests/test` | 45 | `pnpm test:db` |
| PL/pgSQL static analysis | plpgsql_check | `scripts/lint-plpgsql.sh` | all functions | `pnpm lint:sql` |
| End-to-end (production build, service worker) | Playwright | `apps/web/e2e` | 10 | `pnpm test:e2e` |
| Mobile unit | Vitest | `apps/mobile/test` | 2 | `pnpm --filter @pharmaxis/mobile test` |
| Static | tsc, ESLint | all packages | — | `pnpm -r typecheck`, `pnpm --filter @pharmaxis/web lint` |

DB tests run as real `authenticated` users (JWT claims set per transaction) so RLS and permission checks are exercised exactly as in production. They refuse to run against non-local databases.

## Required scenarios → tests
| # | Scenario | Test |
| --- | --- | --- |
| 1 | Sell last unit | `pos-inventory › sells the last available unit` |
| 2 | Two cashiers race for last unit | `pos-inventory › two cashiers racing…` + 20-way stress |
| 3 | Expired batch | `pos-inventory › never sells expired stock` |
| 4 | Recalled batch | `pos-inventory › never sells recalled or quarantined stock` |
| 5 | Short delivery | `purchasing-finance › partial receipt`; E2E purchasing lifecycle |
| 6 | Sale interrupted during payment | `pos-inventory › failure midway rolls back`; E2E cart recovery |
| 7 | Payment retried | `pos-inventory › retrying the same client transaction id` |
| 8 | Offline sale synced twice | `offline-sync › synced twice is recorded once` |
| 9 | Refund | `pos-inventory › refund returns stock to quarantine` |
| 10 | Unauthorised adjustment | `purchasing-finance › unauthorised users cannot adjust` |
| 11 | Cross-organisation access | `security › Tenant isolation` |
| 12 | Restricted branch | `security › Branch isolation` |
| 13 | Stocktake variance | `purchasing-finance › Stocktake` |
| 14 | Transaction fails midway | `pos-inventory › a failure midway rolls back everything` |
| 15 | Crash before sync | E2E `pos-offline › terminal restart while offline, then sync` |
| — | 10-hour outage, multi-device | `offline-sync › full-day outage` |
| — | Financial reconciliation | `purchasing-finance › Financial reconciliation` (GP, trial balance, GL inventory = batch valuation) |

## Invariants asserted after every DB test file
Every batch quantity equals the sum of its movements; every journal entry balances.

## Gaps
Load testing at production volumes; Android device/emulator tests; visual regression; accessibility audit tooling; payment provider tests (no provider).
