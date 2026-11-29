#!/usr/bin/env bash
# Restores a backup produced by backup.sh into a database whose schema was created from
# supabase/migrations at the same revision (e.g. a fresh `supabase start` or a new project).
#   TARGET_URL  connection string of the EMPTY target database (superuser/postgres role)
#   IN_DIR      directory containing data.dump, identity.dump and manifest.json
# The target's business tables must be empty; refuses otherwise (never overwrites data).
set -euo pipefail
: "${TARGET_URL:?TARGET_URL is required}"
IN_DIR="${IN_DIR:-./backup-out}"
existing=$(psql "$TARGET_URL" -X -At -c "select count(*) from public.organisations")
if [ "$existing" != "0" ]; then
  echo "Refusing to restore: target already contains $existing organisation(s)." >&2
  exit 2
fi
# Default buckets/seed rows created by migrations would collide with restored rows.
psql "$TARGET_URL" -X -q -v ON_ERROR_STOP=1 <<'SQL'
set session_replication_role = replica;
truncate public.permissions, public.role_templates, public.role_template_permissions, public.adjustment_reasons cascade;
delete from storage.objects; delete from storage.buckets;
SQL
# Triggers (append-only guards, ledger maintenance) are suspended while loading so rows are
# restored exactly as they were (including qty_on_hand). Supabase's postgres role may SET
# session_replication_role inside a session (not as a startup option, and --disable-triggers
# needs table ownership), so the dump is replayed through psql in one transaction.
{
  echo "set session_replication_role = replica;"
  pg_restore --data-only --no-owner --no-privileges -f - "$IN_DIR/identity.dump"
  pg_restore --data-only --no-owner --no-privileges -f - "$IN_DIR/data.dump"
} | psql "$TARGET_URL" -X -q -v ON_ERROR_STOP=1 --single-transaction
echo "Restore complete"
