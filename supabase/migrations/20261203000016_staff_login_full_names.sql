-- Migration 0016: staff logins use the full name on the pharmaxis.shop domain
-- (Ivan Kayanja → ivankayanja@pharmaxis.shop). Logins are unique across all of PharmAxis, so when a
-- name is taken the next free one is suggested automatically: ivankayanja2, ivankayanja3, …

create extension if not exists unaccent with schema extensions;

create or replace function app.staff_email_domain()
returns text language sql immutable set search_path = '' as $$ select 'pharmaxis.shop'::text $$;

-- 2–40 characters (full names), starting with a letter.
create or replace function app.staff_login_email(p_local text)
returns text language plpgsql immutable set search_path = '' as $$
declare v text := lower(trim(coalesce(p_local, '')));
begin
  if v !~ '^[a-z][a-z0-9._-]{1,39}$' or v ~ '[._-]{2}' or v ~ '[._-]$' then
    raise exception 'invalid_login_name: use 2-40 letters or digits, starting with a letter' using errcode = '22023';
  end if;
  return v || '@' || app.staff_email_domain();
end $$;

-- First free login for a full name: "Ivan Kayanja" → ivankayanja, else ivankayanja2, ivankayanja3, …
-- Requires staff.manage in p_org. Returns the name part only (the domain is fixed).
create or replace function public.suggest_staff_login(p_org uuid, p_full_name text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  v_base text := left(regexp_replace(lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(p_full_name, ''))), '[^a-z0-9]', '', 'g'), 36);
  v_try text;
  n int := 1;
begin
  perform app.require_permission(p_org, 'staff.manage');
  v_base := regexp_replace(v_base, '^[0-9]+', '');
  if length(v_base) < 2 then return null; end if;
  v_try := v_base;
  while exists (select 1 from auth.users where lower(email) = v_try || '@' || app.staff_email_domain()) loop
    n := n + 1;
    if n > 999 then return null; end if;
    v_try := v_base || n::text;
  end loop;
  return v_try;
end $$;

revoke all on function public.suggest_staff_login(uuid, text) from public, anon;
grant execute on function public.suggest_staff_login(uuid, text) to authenticated;
revoke all on function app.staff_email_domain() from public, anon, authenticated;
revoke all on function app.staff_login_email(text) from public, anon, authenticated;
