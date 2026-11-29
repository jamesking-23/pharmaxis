# Backup and recovery

_Last verified: 2026-11-30 (local end-to-end test, see "Verification evidence")._

## What protects PharmAxis data

| Layer | What it covers | Status |
| --- | --- | --- |
| Transactional integrity | Every multi-table operation is one database transaction; append-only ledgers (stock movements, journal, payments, refunds, dispensing, audit); balance and ledger triggers | ✅ in production schema |
| Offline durability | POS sales are written to IndexedDB before the receipt is shown; replayed idempotently (`client_txn_id`) | ✅ tested (E2E + DB) |
| **Nightly independent backup** | `.github/workflows/db-backup.yml`: business data (`public`, `app`), accounts (`auth.users`, `auth.identities`), file metadata and uploaded files; encrypted with AES-256; kept 30 days as a GitHub Actions artifact | ⚠️ code ready and tested locally; **needs repository secrets to run** |
| **Restore test on every backup** | Each backup is restored into a fresh database built from `supabase/migrations` and checked (row counts, stock ledger, journal balance, sale payments, foreign keys) before it is stored | ✅ in the workflow; verified locally |
| Supabase platform backups | Free plan: no downloadable backups or point-in-time recovery (PITR). Pro plan: daily backups (7 days); PITR is a paid add-on | ❌ not available on the current free plan |
| Data portability | Organisation owners export products, stock, sales, customers, suppliers, finance (Settings → Data export) | ✅ |

**Honest limitation:** until the backup secrets are added, the only copy of the cloud data is inside the Supabase free project. Pause/deletion of that project, an accidental destructive query or compromised credentials could lose data. Adding the secrets below closes most of that gap at no cost. For a commercial go-live, the Supabase Pro plan with PITR (approx. minutes of data loss instead of up to 24 h) is recommended — that is a paid decision for the owner.

Recovery objectives with the nightly backup: **RPO ≤ 24 h** (data since the last backup can be lost; POS terminals that were offline still hold their unsynced sales locally), **RTO ≈ 1–2 h** following this runbook.

## Turning on nightly backups (owner action, free)

1. Supabase → Project `pharmaxis` → **Connect** → *Session pooler* → copy the URI and insert the database password.
2. Generate a passphrase (e.g. `openssl rand -base64 32`) and store it in your password manager. **Without it no backup can ever be decrypted.**
3. GitHub → `jamesking-23/pharmaxis` → Settings → Secrets and variables → Actions → add:
   - `SUPABASE_DB_URL` — the URI from step 1
   - `BACKUP_PASSPHRASE` — the passphrase from step 2
   - optional, for uploaded files: `SUPABASE_URL` (`https://gcytiqxbvaotppacjtil.supabase.co`) and `SUPABASE_SERVICE_ROLE_KEY` (Project Settings → API keys → secret key)
4. Actions → **Database backup** → *Run workflow*. It should finish green with "Backup … verified and stored" in the summary.
5. Optional but recommended: once a month download one artifact and keep it offline (USB drive or a second cloud account) — GitHub artifacts expire after 30 days and share the GitHub account's fate.

The workflow runs every night at 02:41 Kampala time. A failed run (backup, restore test or integrity check) shows red in Actions and GitHub emails the repository owner.

## Restoring

Never restore into the live project over existing data — `restore.sh` refuses if the target already contains organisations.

### A. Full recovery into a new Supabase project (project lost, corrupted or compromised)

1. Create a new Supabase project (same region if possible).
2. Apply the schema at the same revision as the backup:
   `npx supabase link --project-ref <new-ref>` then `npx supabase db push` (applies `supabase/migrations/*` in order).
3. Download the backup artifact from Actions and decrypt it:
   ```bash
   gpg --decrypt pharmaxis-backup-<stamp>.tar.gz.gpg | tar -xz -C restore/
   ```
4. Restore the data (needs PostgreSQL 17 client tools):
   ```bash
   TARGET_URL='<new session pooler URI>' IN_DIR=restore scripts/backup/restore.sh
   TARGET_URL='<new session pooler URI>' IN_DIR=restore scripts/backup/verify.sh
   ```
5. Restore uploaded files (if the backup has a `files/` folder):
   ```bash
   SUPABASE_URL=https://<new-ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=<secret> node scripts/backup/storage.mjs restore restore/files
   ```
6. Point the apps at the new project: Vercel env vars `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; Android `apps/mobile/app.json` → `extra` (then release a new build — installed apps pick it up through in-app updates).
7. Re-apply Auth settings (Site URL, redirect URLs, SMTP) and, if used, Edge Function secrets and the daily-report schedule.
8. Users sign in with their existing passwords (password hashes are part of `auth.users`). Ask POS terminals to come online so any offline sales sync.

### B. Recovering accidentally deleted or changed records (project still healthy)

Business records are append-only and corrected through reversals, so true deletions are rare. If data was lost through a bad manual operation:

1. Restore the most recent backup into a **separate scratch project or local stack** (`npx supabase start`, then steps 3–4 above with `TARGET_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres`).
2. Query the scratch database for the missing rows and re-enter them through the application (or, for complex cases, a reviewed SQL script run by the owner) so that ledgers, journals and audit trails stay consistent. Do not copy raw rows into the live ledger tables.

### C. Interrupted operations

No manual action is needed: every RPC is one transaction (it either fully happens or not at all), POS operations are idempotent and retried from the device outbox, and daily-report sends are claimed once and retried on failure.

## Verification evidence (2026-11-30, local stack)

`backup.sh` against a database with 36 organisations, 404 sales and 90 users → `supabase db reset` (fresh schema from migrations) → `restore.sh` → `verify.sh`:
68 business tables + 4 identity tables restored; row counts, stock on hand (7,325 units), journal debits and sales totals identical; ledger, journal balance, sale payments and all foreign keys verified. Files: two objects backed up, deleted, restored byte-identical. Encryption round-trip succeeded and a wrong passphrase was rejected.

This test found and fixed a real defect: combining `pg_dump -n` and `-t` silently dumped only four tables. The restore check exists to catch exactly this kind of failure.

Not yet verified: a run of the workflow against the cloud project (blocked on the secrets above) and a full recovery drill into a second cloud project.
