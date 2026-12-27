# Deployment

## Current status (2026-11-29)
- **Supabase:** dedicated project `pharmaxis` (ref `gcytiqxbvaotppacjtil`, region `eu-central-1`, free plan). API URL `https://gcytiqxbvaotppacjtil.supabase.co`. Migrations 0001–0013 applied (large files in parts; 0010 applied as an equivalent in-database rewrite). After 0013 the remote schema, policies and grants were re-verified fingerprint-identical to a local reset (118 functions, 781 columns, 97 policies, 470 constraints). The existing "strucal" project was not touched.
  - Verified by fingerprinting the remote schema against a local `supabase db reset` of the same migration files: functions (102), columns (761), RLS policies (92), triggers (43), constraints (460), table/column grants and function `EXECUTE` grants are identical; RLS is enabled on every public table.
  - Advisors: security findings are by design (SECURITY DEFINER RPCs callable by `authenticated` — every one checks `app.require_permission`; the three cost views are owner-privileged with `security_barrier` and explicit permission filters so they can expose columns hidden by column grants; `document_counters` is only reachable through definer functions; `app.batch_is_sellable` is an object-free immutable expression). Performance findings (unindexed FKs, unused indexes on an empty DB, overlapping permissive SELECT policies) are tuning items for later.
  - **No data** has been created in the cloud project (no demo seed). The first user signs up and creates their organisation through onboarding.
- **Vercel:** project `pharmaxis` in team `kkingg`, linked to `jamesking-23/pharmaxis`, root `apps/web`, Vercel Authentication on all deployments. Env vars `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are set for **Preview and Development only** — deliberately not Production, so nothing can go live by accident. `SUPABASE_SECRET_KEY` is not set (staff invitations then show "ask them to sign up" instead of sending email).
  - Because the GitHub repository's default branch is currently the development branch, Vercel treats it as the production branch: Git pushes to it create production-targeted deployments, which **fail at build time** (no production env vars), so nothing is published to production. To get automatic previews from this branch, change the production branch in Vercel → Project → Settings → Environments → Production → Branch Tracking (e.g. to `main`).
  - Current preview (commit 1c0f174, deployed by SHA): `https://pharmaxis-nej23x8yn-kkingg.vercel.app`. Stable link following `main`: `https://pharmaxis-git-main-kkingg.vercel.app`. Requires a Vercel login with access to team `kkingg`, or a share link from the Vercel dashboard.
- **Android:** APK and AAB are built by GitHub Actions and published on the repository's Releases page (see "Android release builds" below). First build: https://github.com/jamesking-23/pharmaxis/releases/tag/android-v0.1.0-build1 (debug-signed — for installation/testing only; not uploaded to any store).

## Target topology
- **Supabase** (new, dedicated project, region close to Uganda — e.g. `eu-central-1` or `af-south-1` if available on your plan): Postgres, Auth, Data API, Storage.
- **Vercel**: `apps/web` (Next.js), root directory `apps/web`, framework Next.js, Node 22+, install `pnpm install` at the repo root.

## Steps (require owner approval)
1. Create a new Supabase project "pharmaxis" (free tier allows two active projects; this would be the second).
2. Link and push migrations: `npx supabase link --project-ref <ref>` then `npx supabase db push` (applies `supabase/migrations/*` in order; review the plan first).
3. Auth settings: Site URL = production URL; redirect URLs `https://<domain>/auth/callback`, `https://<domain>/auth/confirm`; enable email confirmations; configure SMTP (Supabase's built-in email is rate-limited and for testing only).
4. Vercel project → import the GitHub repo, root `apps/web`, env vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL`, and (server-only, encrypted) `SUPABASE_SECRET_KEY` for invitation emails.
   Optional, for **Help & Support → Contact support**: `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_SUPPORT_WHATSAPP` (international number, digits only) and `NEXT_PUBLIC_SUPPORT_HOURS` (free text). A channel is shown only when its variable is set; with none set, people use in-app problem reports only.
   The Android app shows the same channels from `EXPO_PUBLIC_SUPPORT_EMAIL`, `EXPO_PUBLIC_SUPPORT_WHATSAPP` and `EXPO_PUBLIC_SUPPORT_HOURS`, read at build time (add them to the `env:` of the build step in `.github/workflows/android-release.yml`).
   PharmAxis support staff are granted with SQL by an operator (there is no API for it): `insert into public.platform_staff(user_id, role) values ('<auth user id>', 'support' | 'editor' | 'admin');` — `support` answers requests, `editor` manages help content, `admin` does both.
   Support email notifications: deploy the Edge Function `support-notify` (JWT verification on) and set its secrets `RESEND_API_KEY`, optionally `SUPPORT_NOTIFY_EMAIL` (comma-separated; default: emails of support/admin `platform_staff`), `SUPPORT_FROM_EMAIL` (verified sender) and `APP_URL`.
5. Deploy a **preview** first; run smoke tests; then promote to production only with your approval.
6. Android: see below.

## Applying migrations to the cloud project
Preferred: `npx supabase link --project-ref gcytiqxbvaotppacjtil` then `npx supabase db push` (needs a Supabase access token and the DB password). The initial install was applied through the Supabase MCP `apply_migration` tool instead, with whole-line comments stripped and large files split at statement boundaries; because of that the remote migration history names (`purchasing_inventory_ops_a`, `_b`, …) do not match the local file versions. Before using `db push` for the first time, run `npx supabase migration repair` to mark the nine local versions as applied (review with `npx supabase migration list` first) so it does not try to re-run them.

## Android release builds
- `apps/mobile/app.json` `extra` points the app at the cloud project (public URL + publishable key only; RLS protects data). For local development set `EXPO_PUBLIC_SUPABASE_URL=http://10.0.2.2:54321` and the local publishable key in `apps/mobile/.env.local`; env vars take precedence over `extra`.
- Release signing uses `apps/mobile/plugins/with-release-signing.js`, which reads `PHARMAXIS_UPLOAD_STORE_FILE`, `PHARMAXIS_UPLOAD_KEY_ALIAS`, `PHARMAXIS_UPLOAD_STORE_PASSWORD`, `PHARMAXIS_UPLOAD_KEY_PASSWORD` from Gradle properties or the environment. The keystore and passwords are **never** committed. Keep the upload keystore safe (password manager + offline backup); with Google Play App Signing a lost upload key can be reset through Play Console support, but it is slow.
- Local build (no Expo account needed): Android SDK cmdline-tools + JDK 21, then
  ```bash
  cd apps/mobile && npx expo prebuild --platform android --no-install && git checkout package.json
  cd android && ./gradlew assembleRelease bundleRelease
  ```
  Outputs: `android/app/build/outputs/apk/release/app-release.apk` and `android/app/build/outputs/bundle/release/app-release.aab`.
- **GitHub Actions (`.github/workflows/android-release.yml`)**: on pushes touching `apps/mobile`, `packages/core` or the lockfile (or manual "Run workflow"), builds the APK and AAB and publishes them as a pre-release on the repository's Releases page (`android-v<version>-build<run>`), plus a workflow artifact. Without the `ANDROID_UPLOAD_*` repository secrets the artifacts are **debug-signed** (install/test only; not accepted by Google Play). To sign with your upload key, add secrets `ANDROID_UPLOAD_KEYSTORE_BASE64` (`base64 -w0 upload.jks`), `ANDROID_UPLOAD_KEY_ALIAS`, `ANDROID_UPLOAD_STORE_PASSWORD`, `ANDROID_UPLOAD_KEY_PASSWORD` under Settings → Secrets and variables → Actions.
- Alternative: `npx eas-cli@latest build --platform android` with an Expo account (EAS manages the keystore).
- Bump `expo.version` and `expo.android.versionCode` in `app.json` for every store upload.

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

## Daily email reports (live since 2026-12-03)
- Edge Function `daily-reports` (verify_jwt off; authenticates the scheduler itself).
- Scheduler: pg_cron job `pharmaxis-daily-reports` every 15 minutes → `net.http_post` to the function with the
  Vault token `daily_reports_cron_token` (migration 0017; generated in the database, never typed or committed).
- Secret **RESEND_API_KEY** (Supabase → Edge Functions → Secrets). Without it runs are recorded as
  "skipped (no provider)" and remain viewable in the app.
- Sender: `REPORT_FROM_EMAIL` (default `PharmAxis Reports <onboarding@resend.dev>`). Resend's test sender only
  delivers to the Resend account owner's address; verify your domain in Resend and set REPORT_FROM_EMAIL to send to
  anyone.
- Turn reports on per pharmacy in the web app: Settings → Hours & daily report (recipients, business hours).

## SMS (step 1 deployed 2026-12-22; provider EgoSMS since 2026-12-23; waiting for credentials)
- Migrations 0042 (outbox `sms_messages`, opt-out log `sms_opt_outs`, `app.queue_sms`, sender RPCs, Vault tokens
  `sms_cron_token` and `sms_webhook_token`) and 0043 (provider EgoSMS, provider-neutral delivery statuses).
- Edge Functions `sms-send` (empties the outbox) and `sms-callback` (delivery reports); both verify_jwt off and check
  their own token. Provider adapter: `supabase/functions/_shared/sms-provider.ts` (EgoSMS / Pahappa Comms; docs at
  developers.pahappa.com). Africa's Talking was dropped before any message was sent (its account would not issue a key).
- Secrets (Supabase → Edge Functions → Secrets): **EGOSMS_USERNAME** and **EGOSMS_PASSWORD** (the API username and
  password from the Comms platform, Settings > API Settings; without them messages stay queued and expire after 2 days),
  **EGOSMS_LIVE** = `true` only when using the live platform (default: sandbox comms-test.pahappa.net), optional
  **EGOSMS_SENDER_ID** once a sender name is set up in the account (≤ 11 characters).
- Scheduler (per environment, SQL editor). It only calls the function when something is due:
  ```sql
  select cron.schedule('pharmaxis-sms-send', '*/5 * * * *', $$
    select net.http_post(
      url := 'https://<project-ref>.supabase.co/functions/v1/sms-send',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sms_cron_token')),
      body := '{}'::jsonb)
    where exists (select 1 from public.sms_messages where status = 'queued' and not_before <= now())
  $$);
  ```
- Delivery-report webhook to set in the Comms platform (Settings > API Settings):
  `https://<project-ref>.supabase.co/functions/v1/sms-callback/<token>`, token from
  `select decrypted_secret from vault.decrypted_secrets where name = 'sms_webhook_token'` (`?token=<token>` also works).
- Daily report SMS (migration 0044): sent with the scheduled report to up to 2 numbers per pharmacy, billed to PharmAxis for now.
- EgoSMS documents no STOP / inbound replies; customer messages (step 4) need an opt-out answer first.
- Test message (platform admin, SQL or later the console): `select public.platform_send_test_sms('07xx xxxxxx');`
