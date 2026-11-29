-- =============================================================================
-- PharmAxis — Migration 0009: profile relationships for the Data API
-- User reference columns (created_by, cashier_id, ...) point at auth.users, which
-- the Data API does not expose, so embeds such as `cashier:cashier_id(full_name)`
-- could not resolve. profiles.id is identical to auth.users.id, so we add a
-- parallel foreign key to public.profiles for every such column.
-- =============================================================================

-- Ensure every auth user has a profile (the trigger creates them for new users).
insert into public.profiles (id, email, full_name)
select u.id, coalesce(u.email, ''), coalesce(u.raw_user_meta_data ->> 'full_name', '')
from auth.users u
on conflict (id) do nothing;

do $$
declare r record; v_action text;
begin
  for r in
    select c.conrelid::regclass as tbl, a.attname as col, c.confdeltype, c.conname
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f'
      and c.confrelid = 'auth.users'::regclass
      and c.connamespace = 'public'::regnamespace
      and array_length(c.conkey, 1) = 1
      and c.conrelid <> 'public.profiles'::regclass
  loop
    v_action := case r.confdeltype when 'c' then 'cascade' when 'n' then 'set null' else 'no action' end;
    execute format('alter table %s add constraint %I foreign key (%I) references public.profiles (id) on delete %s',
                   r.tbl, left(r.conname || '_profile', 63), r.col, v_action);
  end loop;
end $$;

notify pgrst, 'reload schema';
