#!/usr/bin/env bash
# Logical backup of PharmAxis business data.
#   DATABASE_URL  postgres connection string (Supabase: Project Settings → Database → Session pooler)
#   OUT_DIR       output directory (default ./backup-out)
# Produces data.dump (business data), identity.dump (accounts, file metadata), manifest.json (row counts,
# migration list, timestamp). The schema is recreated from supabase/migrations.
set -euo pipefail
: "${DATABASE_URL:?DATABASE_URL is required}"
OUT_DIR="${OUT_DIR:-./backup-out}"
mkdir -p "$OUT_DIR"
# Two archives: pg_dump dumps ONLY the -t tables when -n and -t are combined, which
# would silently drop all business data.
pg_dump "$DATABASE_URL" --format=custom --data-only --no-owner --no-privileges -n public -n app -f "$OUT_DIR/data.dump"
pg_dump "$DATABASE_URL" --format=custom --data-only --no-owner --no-privileges \
  -t auth.users -t auth.identities -t storage.buckets -t storage.objects -f "$OUT_DIR/identity.dump"
psql "$DATABASE_URL" -X -At -v ON_ERROR_STOP=1 -f "$(dirname "$0")/manifest.sql" > "$OUT_DIR/manifest.json"
echo "Backup written to $OUT_DIR: $(pg_restore -l "$OUT_DIR/data.dump" | grep -c "TABLE DATA") business tables, $(pg_restore -l "$OUT_DIR/identity.dump" | grep -c "TABLE DATA") identity tables"
