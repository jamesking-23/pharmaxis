# Deployment

## Current status
- **Not yet deployed.** The only existing Supabase project in the connected account ("strucal") belongs to a different, live product with its own `organisations`/`memberships` tables and users. PharmAxis was **not** installed there to avoid colliding with or endangering that data.
- No Vercel project exists for PharmAxis yet. Nothing has been deployed to production.

## Target topology
- **Supabase** (new, dedicated project, region close to Uganda — e.g. `eu-central-1` or `af-south-1` if available on your plan): Postgres, Auth, Data API, Storage.
- **Vercel**: `apps/web` (Next.js), root directory `apps/web`, framework Next.js, Node 22+, install `pnpm install` at the repo root.

## Steps (require owner approval)
1. Create a new Supabase project "pharmaxis" (free tier allows two active projects; this would be the second).
2. Link and push migrations: `npx supabase link --project-ref <ref>` then `npx supabase db push` (applies `supabase/migrations/*` in order; review the plan first).
3. Auth settings: Site URL = production URL; redirect URLs `https://<domain>/auth/callback`, `https://<domain>/auth/confirm`; enable email confirmations; configure SMTP (Supabase's built-in email is rate-limited and for testing only).
4. Vercel project → import the GitHub repo, root `apps/web`, env vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL`, and (server-only, encrypted) `SUPABASE_SECRET_KEY` for invitation emails.
5. Deploy a **preview** first; run smoke tests; then promote to production only with your approval.
6. Android: set `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, then `npx eas-cli@latest build --platform android --profile preview` (requires an Expo account).

## Free-tier considerations
- Supabase free projects pause after a period of inactivity and have limited storage, egress and backup retention (daily backups are a paid feature). For a commercial pharmacy, a paid plan with point-in-time recovery is strongly recommended before go-live.
- The design avoids polling-heavy workloads: no realtime subscriptions, POS syncs every 30 s only when it has pending ops plus a 10-minute snapshot refresh, no background workers or cron jobs.
- Vercel Hobby is for non-commercial use; a commercial deployment needs a Pro plan.

## Backup and recovery
- Before go-live: enable PITR or scheduled `pg_dump` exports to external storage; test a restore.
- Organisation data can be exported anytime (Settings → Data export).
- Migrations are forward-only; never reset production.

## Local development keys
The keys in `.env.local`, CI and `scripts/seed-demo.mjs` are the Supabase CLI's public local-development defaults, not secrets. Never use them outside localhost.
