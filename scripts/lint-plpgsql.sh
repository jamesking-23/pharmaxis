#!/usr/bin/env bash
# Static analysis of every PL/pgSQL function with plpgsql_check (local database only).
set -euo pipefail
DB_URL="${DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
psql "$DB_URL" -q -X -v ON_ERROR_STOP=1 <<'SQL'
create extension if not exists plpgsql_check schema extensions;
\pset footer off
select p.oid::regprocedure as function, c.lineno, c.message
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
cross join lateral extensions.plpgsql_check_function_tb(p.oid, fatal_errors := false) c
where n.nspname in ('public', 'app')
  and p.prolang = (select oid from pg_language where lanname = 'plpgsql')
  and p.prorettype <> 'trigger'::regtype
  and c.level = 'error';
drop extension plpgsql_check;
SQL
