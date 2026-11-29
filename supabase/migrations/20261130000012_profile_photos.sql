-- Staff profile photos, settable by the person themselves or by an administrator of a
-- pharmacy they belong to. Photos are personal data: stored in a private bucket and
-- served to colleagues through short-lived signed URLs.

alter table public.profiles add column if not exists avatar_path text;

-- Hardening: users could previously update every column of their own profile through
-- the Data API (including the email shown to colleagues). Only name and phone are
-- self-editable; everything else changes through RPCs.
revoke update on public.profiles from authenticated, anon;
grant update (full_name, phone) on public.profiles to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- True when the caller may manage the given user's photo: themselves, or a member with
-- staff.manage in a pharmacy the user belongs to (owners' photos only by owners).
create or replace function app.can_manage_profile(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_user = auth.uid() or exists (
    select 1 from public.memberships m
    where m.user_id = p_user
      and app.has_permission_any_branch(m.org_id, 'staff.manage')
      and (not m.is_owner or app.is_org_owner(m.org_id)));
$$;

-- True when the caller shares at least one pharmacy with the user (may see their photo).
create or replace function app.shares_org_with(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_user = auth.uid() or exists (
    select 1 from public.memberships m
    where m.user_id = p_user and m.status = 'active' and m.org_id in (select app.user_org_ids()));
$$;

-- Objects are stored as avatars/<user_id>/<file>.
create policy avatars_read on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and app.shares_org_with(((storage.foldername(name))[1])::uuid));
create policy avatars_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and app.can_manage_profile(((storage.foldername(name))[1])::uuid));
create policy avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and app.can_manage_profile(((storage.foldername(name))[1])::uuid));

create or replace function public.set_profile_photo(p_user uuid, p_path text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_old text;
begin
  if not app.can_manage_profile(p_user) then
    raise exception 'permission_denied: you cannot change this person''s photo' using errcode = '42501';
  end if;
  if p_path is not null and split_part(p_path, '/', 1) <> p_user::text then
    raise exception 'invalid_photo_path' using errcode = '22023';
  end if;
  select avatar_path into v_old from public.profiles where id = p_user;
  update public.profiles set avatar_path = p_path where id = p_user;
  insert into public.audit_events (org_id, actor_id, action, entity_type, entity_id, summary)
  select m.org_id, auth.uid(), case when p_path is null then 'profile.photo_removed' else 'profile.photo_changed' end, 'profiles', p_user::text, null
  from public.memberships m where m.user_id = p_user and m.org_id in (select app.user_org_ids());
end $$;

revoke execute on function app.can_manage_profile(uuid), app.shares_org_with(uuid), public.set_profile_photo(uuid, text) from anon, public;
grant execute on function app.can_manage_profile(uuid), app.shares_org_with(uuid), public.set_profile_photo(uuid, text) to authenticated, service_role;
