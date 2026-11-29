#!/usr/bin/env bash
# Verifies a restored database against the backup manifest and business invariants.
set -euo pipefail
: "${TARGET_URL:?TARGET_URL is required}"
IN_DIR="${IN_DIR:-./backup-out}"
psql "$TARGET_URL" -X -At -v ON_ERROR_STOP=1 -f "$(dirname "$0")/manifest.sql" > "$IN_DIR/restored-manifest.json"
node - "$IN_DIR/manifest.json" "$IN_DIR/restored-manifest.json" <<'JS'
const [a, b] = process.argv.slice(2).map((f) => JSON.parse(require("fs").readFileSync(f, "utf8")));
const problems = [];
for (const [t, n] of Object.entries(a.tables)) if (String(b.tables[t]) !== String(n)) problems.push(`${t}: backup ${n}, restored ${b.tables[t]}`);
for (const k of ["stock_on_hand", "journal_debits", "sales_total"]) if (String(a[k]) !== String(b[k])) problems.push(`${k}: ${a[k]} vs ${b[k]}`);
if (problems.length) { console.error("Manifest mismatch:\n" + problems.join("\n")); process.exit(1); }
console.log(`Manifest matches: ${Object.keys(a.tables).length} tables, stock ${a.stock_on_hand}, sales ${a.sales_total}`);
JS
psql "$TARGET_URL" -X -At -v ON_ERROR_STOP=1 <<'SQL'
do $$
declare n int;
begin
  -- Every batch's quantity equals the sum of its ledger movements.
  select count(*) into n from public.batches b
   where b.qty_on_hand <> coalesce((select sum(m.qty_change) from public.stock_movements m where m.batch_id = b.id), 0);
  if n > 0 then raise exception 'ledger mismatch on % batch(es)', n; end if;
  -- Every journal entry balances.
  select count(*) into n from (select entry_id from public.journal_lines group by entry_id having sum(debit) <> sum(credit)) x;
  if n > 0 then raise exception '% unbalanced journal entr(ies)', n; end if;
  -- Every sale's payments equal its total.
  select count(*) into n from public.sales s where s.total <> (select coalesce(sum(p.amount), 0) from public.payments p where p.sale_id = s.id);
  if n > 0 then raise exception '% sale(s) whose payments do not match', n; end if;
  -- Foreign keys are enforced while triggers were disabled; re-validate them explicitly.
  perform 1;
end $$;
SQL
# pg_restore with triggers disabled does not enforce foreign keys: look for orphans explicitly.
psql "$TARGET_URL" -X -At -v ON_ERROR_STOP=1 <<'SQL'
do $$
declare c record; v_cols text; v_ref text; v_join text; n bigint; bad int := 0;
begin
  for c in
    select con.conrelid::regclass as child, con.confrelid::regclass as parent, con.conname,
           array(select attname from unnest(con.conkey) with ordinality k(n, o) join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.n order by o) as cols,
           array(select attname from unnest(con.confkey) with ordinality k(n, o) join pg_attribute a on a.attrelid = con.confrelid and a.attnum = k.n order by o) as refcols
    from pg_constraint con where con.contype = 'f' and con.connamespace = 'public'::regnamespace
  loop
    select string_agg(format('c.%I is not null', x), ' and ') into v_cols from unnest(c.cols) x;
    select string_agg(format('p.%I = c.%I', r, x), ' and ') into v_join from unnest(c.refcols, c.cols) as t(r, x);
    execute format('select count(*) from %s c where %s and not exists (select 1 from %s p where %s)', c.child, v_cols, c.parent, v_join) into n;
    if n > 0 then raise warning 'orphaned rows: % (% rows)', c.conname, n; bad := bad + 1; end if;
  end loop;
  if bad > 0 then raise exception '% foreign key(s) have orphaned rows', bad; end if;
end $$;
SQL
echo "Integrity checks passed: ledger, journal, payments, foreign keys"
