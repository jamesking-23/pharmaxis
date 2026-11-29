-- Row counts of every backed-up table plus integrity fingerprints; compared after restore.
select json_build_object(
  'taken_at', now(),
  'tables', (select json_object_agg(t, n) from (
     select format('%I.%I', schemaname, relname) as t,
            (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', schemaname, relname), false, true, '')))[1]::text::bigint as n
     from pg_stat_user_tables
     where schemaname in ('public', 'app') or (schemaname, relname) in (('auth', 'users'), ('auth', 'identities'), ('storage', 'buckets'), ('storage', 'objects'))
     order by 1) x),
  'stock_on_hand', (select coalesce(sum(qty_on_hand), 0) from public.batches),
  'journal_debits', (select coalesce(sum(debit), 0) from public.journal_lines),
  'sales_total', (select coalesce(sum(total), 0) from public.sales)
);
