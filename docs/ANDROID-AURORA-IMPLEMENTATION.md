# Android Aurora implementation — Phase 1

## Scope

This phase establishes the Aurora visual foundation, global tab shell and a refreshed Home dashboard. It does not implement the later screen redesign phase or expand the Android product into a POS client.

## Mobile source inventory

| Area | Current source | Existing responsibilities and data |
|---|---|---|
| Root navigation | `apps/mobile/src/app/_layout.tsx` | Safe-area provider, session and update providers, login and product stack routes |
| Main navigation | `apps/mobile/src/app/(tabs)/_layout.tsx` | Auth-gated Expo Router tabs for Home, Inventory, Scan, Alerts and More; Aurora header and bottom navigation |
| Home | `apps/mobile/src/app/(tabs)/index.tsx` | `dashboard_summary` RPC via `fetchCached`; sales, gross profit, inventory value, payables, refunds, top products, branch comparison, alert counts |
| Inventory | `apps/mobile/src/app/(tabs)/inventory.tsx` | `v_stock_levels` scoped by permitted branches and search; SQLite read-cache fallback; product detail navigation |
| Scan | `apps/mobile/src/app/(tabs)/scan.tsx` | `expo-camera`, barcode/SKU lookup, scan guard, haptics, torch, zoom, manual entry and product detail navigation |
| Alerts | `apps/mobile/src/app/(tabs)/alerts.tsx` | `report_expiry` and `report_low_stock` RPCs, read-cache fallback |
| More | `apps/mobile/src/app/(tabs)/more.tsx` | Profile, pharmacy and branch selection, permission-gated PO/adjustment approvals, updates, sign-out |
| Product detail | `apps/mobile/src/app/product/[id].tsx` | Product and batch detail, sellable/restricted stock and permission-gated stock actions |
| Login | `apps/mobile/src/app/login.tsx` | Supabase password sign-in, error mapping, session refresh |
| Session and data | `apps/mobile/src/lib/session.tsx`, `cache.ts`, `supabase.ts`, `secure-storage.ts` | JWT session, accessible org/branch/grants, SQLite read cache, Supabase client, Keystore-backed token storage |
| Shared UI and theme | `apps/mobile/src/components/ui.tsx`, `apps/mobile/src/lib/theme.ts` | Reusable Aurora tokens, surfaces, buttons, banners, metrics and status chips |
| Updates and scan utilities | `apps/mobile/src/components/update-ui.tsx`, `apps/mobile/src/lib/updates.tsx`, `update-feed.ts`, `scan-guard.ts` | In-app update UI/provider/feed and duplicate barcode protection |

### Existing functionality retained

- Authentication remains protected by the existing Supabase session and Android secure storage.
- Organisation, branch and permission scopes remain sourced from `my_permissions` and RLS-enforced queries/RPCs.
- Dashboard, inventory, alerts and product detail keep their existing production data sources and read-only cache behavior.
- Scanning remains camera-backed and performs a real barcode/SKU lookup.
- Adjustment and purchase-order approvals remain online-only and are validated by backend RPCs.
- No mobile POS, offline sale queue, cash collection, simulated figures or fabricated workflows were added.

### Existing mobile tests

`apps/mobile/test/secure-storage.test.ts`, `scan-guard.test.ts` and `update-feed.test.ts` cover secure session storage, duplicate barcode handling and update-feed parsing. The app currently has no screen-level or visual regression tests, and there are no Android device/emulator tests.

## Aurora foundation delivered

- Dark emerald and near-black palette with a single mint action accent, amber warnings and red errors.
- Shared spacing, radii, cards, typography, status pills, banners, inputs and buttons.
- Persistent header with current organisation, branch control, connectivity status and alerts shortcut.
- Floating five-destination tab bar preserving all current routes.
- Home summary using only values returned by the existing dashboard RPC. Revenue, gross profit, inventory at cost, payables and refunds are presented as distinct values. Stock alerts and best sellers are live backend results.
- Existing offline cached-data banners are preserved.

The current summary RPC does not return a seven-day trend, yesterday comparison, cash-versus-mobile-money totals or an all-products stock-health denominator. Those prototype elements are intentionally absent until a production query supports them.

## Verification and remaining work

- Mobile typecheck and unit tests were attempted with `pnpm --filter @pharmaxis/mobile typecheck` and `pnpm --filter @pharmaxis/mobile test`.
- pnpm stopped in workspace setup with `EPERM` while creating its store project symlink; neither typecheck nor tests ran. Repository Git inspection also required the explicit per-command `safe.directory` override due to the sandbox user/owner mismatch.
- Physical Android UI, navigation, TalkBack, font scaling and connectivity transitions still require device/emulator review.
- Remaining work includes redesigning every non-Home route, richer connected/queued sync status if a supported sync queue is later introduced, meaningful per-route loading/error/empty polish, automated screen coverage, and device testing.
- This is Phase 1 only; no POS/offline transaction implementation is implied.

## Delivery status

Changes are present in the working tree. Commit and push were not completed in this environment: the local Git ownership guard prevents standard Git commands, no Git mutation was performed through the remote connector, and the pasted request's token was not used.
