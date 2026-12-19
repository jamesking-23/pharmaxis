-- Keep public.profiles.email in step with the sign-in email.
-- Owners can now change their sign-in email from My account (Supabase Auth sends a confirmation
-- link; auth.users.email changes only once it is confirmed). profiles.email is used to match
-- invitations and is shown to colleagues, so it must follow the confirmed address.
create or replace function app.sync_profile_email()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is distinct from old.email and new.email is not null then
    update public.profiles set email = new.email where id = new.id;
  end if;
  return new;
end $$;

revoke all on function app.sync_profile_email() from public, anon, authenticated;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row execute function app.sync_profile_email();
