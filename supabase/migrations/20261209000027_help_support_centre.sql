-- Help & Support Centre.
--
--   * platform_staff        — PharmAxis support team members (granted by the operator with SQL; no API write path).
--   * help_articles         — official help content maintained by platform editors. A row whose slug matches a
--                             built-in article (shipped with the app in @pharmaxis/core) overrides it; other rows add
--                             new articles. Ordinary pharmacy users can only read published content.
--   * help_article_revisions— append-only history of every editor save.
--   * help_feedback         — "Was this helpful?" votes and "suggest a missing topic" requests.
--   * support_tickets       — structured problem reports / support requests, one reference number each.
--   * support_ticket_messages — append-only conversation between the reporter (and pharmacy owners) and support.
--   * support_attachments   — screenshots/files attached to a ticket, stored in the private support-attachments bucket.
--
-- Visibility: a ticket is visible to the person who raised it, the owners of that pharmacy and platform support
-- staff. Nothing here is visible across pharmacies to ordinary users.

-- ───────────────────────────────────────────── platform staff
create table public.platform_staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('support', 'editor', 'admin')),
  note text,
  created_at timestamptz not null default now()
);
alter table public.platform_staff add constraint platform_staff_user_profile_fkey foreign key (user_id) references public.profiles (id) on delete cascade;
alter table public.platform_staff enable row level security;
revoke all on public.platform_staff from anon, authenticated;
grant select on public.platform_staff to authenticated;
create policy platform_staff_self on public.platform_staff for select to authenticated using (user_id = (select auth.uid()));

-- True when the caller is PharmAxis platform staff with the given role ('admin' holds every role).
create or replace function app.is_platform_staff(p_role text default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.platform_staff s
    where s.user_id = (select auth.uid()) and (p_role is null or s.role = p_role or s.role = 'admin'));
$$;

-- ───────────────────────────────────────────── managed help content
create table public.help_articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
  module text not null check (module ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  kind text not null default 'article' check (kind in ('article', 'faq', 'troubleshooting')),
  title text not null check (char_length(title) between 3 and 140),
  summary text not null default '' check (char_length(summary) <= 400),
  body text not null default '' check (char_length(body) <= 20000),
  steps text[] not null default '{}' check (cardinality(steps) <= 30),
  keywords text[] not null default '{}' check (cardinality(keywords) <= 30),
  status text not null default 'published' check (status in ('draft', 'published', 'outdated', 'hidden')),
  outdated_note text check (char_length(outdated_note) <= 400),
  created_by uuid not null references auth.users (id),
  updated_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.help_articles add constraint help_articles_created_by_profile_fkey foreign key (created_by) references public.profiles (id);
alter table public.help_articles add constraint help_articles_updated_by_profile_fkey foreign key (updated_by) references public.profiles (id);
alter table public.help_articles enable row level security;
revoke all on public.help_articles from anon, authenticated;
grant select on public.help_articles to authenticated;
-- Everyone signed in reads what is live (hidden rows are needed to hide built-in articles); editors also see drafts.
create policy help_articles_read on public.help_articles for select to authenticated
  using (status <> 'draft' or app.is_platform_staff('editor'));

create table public.help_article_revisions (
  id bigint generated always as identity primary key,
  article_id uuid not null references public.help_articles (id) on delete cascade,
  snapshot jsonb not null,
  saved_by uuid not null references auth.users (id),
  saved_at timestamptz not null default now()
);
alter table public.help_article_revisions add constraint help_article_revisions_saved_by_profile_fkey foreign key (saved_by) references public.profiles (id);
alter table public.help_article_revisions enable row level security;
revoke all on public.help_article_revisions from anon, authenticated;
grant select on public.help_article_revisions to authenticated;
create policy help_article_revisions_read on public.help_article_revisions for select to authenticated using (app.is_platform_staff('editor'));

-- ───────────────────────────────────────────── feedback and topic suggestions
create table public.help_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  org_id uuid references public.organisations (id) on delete set null,
  kind text not null check (kind in ('rating', 'suggestion')),
  article_slug text check (article_slug ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
  helpful boolean,
  comment text check (char_length(comment) <= 1000),
  platform text not null default 'web' check (platform in ('web', 'android')),
  app_version text check (char_length(app_version) <= 40),
  status text not null default 'new' check (status in ('new', 'reviewed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'rating' and article_slug is not null and helpful is not null) or (kind = 'suggestion' and char_length(coalesce(comment, '')) >= 3))
);
alter table public.help_feedback add constraint help_feedback_user_profile_fkey foreign key (user_id) references public.profiles (id) on delete cascade;
create unique index help_feedback_one_rating on public.help_feedback (user_id, article_slug) where kind = 'rating';
create index help_feedback_article on public.help_feedback (article_slug, helpful);
alter table public.help_feedback enable row level security;
revoke all on public.help_feedback from anon, authenticated;
grant select on public.help_feedback to authenticated;
create policy help_feedback_read on public.help_feedback for select to authenticated
  using (user_id = (select auth.uid()) or app.is_platform_staff('editor') or app.is_platform_staff('support'));

-- ───────────────────────────────────────────── support tickets
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  client_ticket_id uuid not null unique,
  org_id uuid not null references public.organisations (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  created_by uuid not null references auth.users (id),
  kind text not null check (kind in ('problem', 'question')),
  category text not null check (category in (
    'error_message', 'not_working', 'wrong_figures', 'cannot_find', 'slow', 'sign_in', 'sync_offline',
    'printing', 'android_app', 'how_to', 'account_billing', 'other')),
  module text check (module ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  subject text not null check (char_length(subject) between 3 and 140),
  description text not null check (char_length(description) between 10 and 4000),
  trying_to text check (char_length(trying_to) <= 1000),
  expected text check (char_length(expected) <= 1000),
  actual text check (char_length(actual) <= 1000),
  diagnostics jsonb not null default '{}'::jsonb check (pg_column_size(diagnostics) <= 8192),
  contact_preference text not null default 'in_app' check (contact_preference in ('in_app', 'email', 'whatsapp', 'phone')),
  status text not null default 'open' check (status in ('open', 'in_progress', 'waiting_on_customer', 'resolved', 'closed')),
  consented_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz
);
alter table public.support_tickets add constraint support_tickets_created_by_profile_fkey foreign key (created_by) references public.profiles (id);
create index support_tickets_org on public.support_tickets (org_id, created_at desc);
create index support_tickets_creator on public.support_tickets (created_by, created_at desc);
create index support_tickets_status on public.support_tickets (status, updated_at desc);
alter table public.support_tickets enable row level security;
revoke all on public.support_tickets from anon, authenticated;
grant select on public.support_tickets to authenticated;

create or replace function app.can_view_support_ticket(p_ticket uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.support_tickets t
    where t.id = p_ticket
      and (t.created_by = (select auth.uid()) or app.is_org_owner(t.org_id) or app.is_platform_staff('support')));
$$;

create policy support_tickets_read on public.support_tickets for select to authenticated
  using (created_by = (select auth.uid()) or app.is_org_owner(org_id) or app.is_platform_staff('support'));

create table public.support_ticket_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets (id) on delete cascade,
  author_id uuid not null references auth.users (id),
  from_support boolean not null default false,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
alter table public.support_ticket_messages add constraint support_ticket_messages_author_profile_fkey foreign key (author_id) references public.profiles (id);
create index support_ticket_messages_ticket on public.support_ticket_messages (ticket_id, created_at);
alter table public.support_ticket_messages enable row level security;
revoke all on public.support_ticket_messages from anon, authenticated;
grant select on public.support_ticket_messages to authenticated;
create policy support_ticket_messages_read on public.support_ticket_messages for select to authenticated
  using (app.can_view_support_ticket(ticket_id));

create table public.support_attachments (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets (id) on delete cascade,
  path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 120),
  content_type text not null,
  size_bytes integer not null check (size_bytes between 1 and 5242880),
  uploaded_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);
alter table public.support_attachments add constraint support_attachments_uploaded_by_profile_fkey foreign key (uploaded_by) references public.profiles (id);
alter table public.support_attachments enable row level security;
revoke all on public.support_attachments from anon, authenticated;
grant select on public.support_attachments to authenticated;
create policy support_attachments_read on public.support_attachments for select to authenticated
  using (app.can_view_support_ticket(ticket_id));

-- Append-only records.
create trigger support_ticket_messages_append_only before update or delete on public.support_ticket_messages
  for each row execute function app.prevent_mutation();
create trigger help_article_revisions_append_only before update or delete on public.help_article_revisions
  for each row execute function app.prevent_mutation();

-- ───────────────────────────────────────────── attachments bucket (private, 5 MB, images/PDF/text only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('support-attachments', 'support-attachments', false, 5242880, array['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'text/plain'])
on conflict (id) do nothing;

-- Objects are stored as <org_id>/<ticket_id>/<file>. Only the reporter uploads, at most 3 files per ticket,
-- while the ticket is not closed.
create or replace function app.can_attach_to_ticket(p_org text, p_ticket text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.support_tickets t
    where t.id::text = p_ticket and t.org_id::text = p_org and t.created_by = (select auth.uid()) and t.status <> 'closed')
  and (select count(*) from storage.objects o
       where o.bucket_id = 'support-attachments' and (storage.foldername(o.name))[2] = p_ticket) < 3;
$$;

create policy support_attachments_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'support-attachments' and app.can_attach_to_ticket((storage.foldername(name))[1], (storage.foldername(name))[2]));
create policy support_attachments_select on storage.objects for select to authenticated
  using (bucket_id = 'support-attachments' and app.can_view_support_ticket(nullif((storage.foldername(name))[2], '')::uuid));

-- ───────────────────────────────────────────── helpers
-- Keeps only the diagnostic fields the app is allowed to send, each trimmed. Anything else is dropped.
create or replace function app.clean_support_diagnostics(p jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(k, case
      when jsonb_typeof(v) = 'array' then (select coalesce(jsonb_agg(left(e #>> '{}', 300)), '[]'::jsonb) from (select e from jsonb_array_elements(v) e limit 8) x)
      when jsonb_typeof(v) in ('number', 'boolean') then v
      else to_jsonb(left(v #>> '{}', 300)) end), '{}'::jsonb)
  from jsonb_each(coalesce(p, '{}'::jsonb)) as t(k, v)
  where k in ('platform', 'app_version', 'build', 'route', 'module', 'page_title', 'user_agent', 'device', 'os',
              'viewport', 'language', 'timezone', 'online', 'client_time', 'recent_errors', 'role_names', 'branch_name')
    and jsonb_typeof(v) <> 'object';
$$;

create or replace function app.next_support_reference()
returns text language plpgsql volatile set search_path = '' as $$
declare v text;
begin
  loop
    v := 'PX-' || to_char(now() at time zone 'utc', 'YYMMDD') || '-' ||
         upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5));
    exit when char_length(v) = 15 and not exists (select 1 from public.support_tickets where reference = v);
  end loop;
  return v;
end $$;

-- ───────────────────────────────────────────── RPCs: tickets
create or replace function public.submit_support_ticket(
  p_client_id uuid, p_org uuid, p_branch uuid, p_kind text, p_category text, p_module text,
  p_subject text, p_description text, p_trying_to text, p_expected text, p_actual text,
  p_diagnostics jsonb, p_contact_preference text, p_consent boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_existing public.support_tickets;
  v_id uuid;
  v_ref text;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_client_id is null then raise exception 'client_id_required' using errcode = '22023'; end if;
  select * into v_existing from public.support_tickets where client_ticket_id = p_client_id;
  if found then
    if v_existing.created_by <> v_uid then raise exception 'permission_denied' using errcode = '42501'; end if;
    return jsonb_build_object('id', v_existing.id, 'reference', v_existing.reference, 'created', false);
  end if;
  if p_org is null or p_org not in (select app.user_org_ids()) then raise exception 'permission_denied: not a member of this pharmacy' using errcode = '42501'; end if;
  if p_branch is not null and not exists (select 1 from public.branches b where b.id = p_branch and b.org_id = p_org) then
    raise exception 'invalid_branch' using errcode = '22023';
  end if;
  if coalesce(p_consent, false) is not true then raise exception 'support_consent_required' using errcode = '22023'; end if;
  if char_length(trim(coalesce(p_subject, ''))) < 3 then raise exception 'support_subject_required' using errcode = '22023'; end if;
  if char_length(trim(coalesce(p_description, ''))) < 10 then raise exception 'support_description_too_short' using errcode = '22023'; end if;
  if (select count(*) from public.support_tickets t where t.created_by = v_uid and t.created_at > now() - interval '1 day') >= 20 then
    raise exception 'too_many_support_requests' using errcode = '54000';
  end if;

  v_ref := app.next_support_reference();
  insert into public.support_tickets (reference, client_ticket_id, org_id, branch_id, created_by, kind, category, module,
    subject, description, trying_to, expected, actual, diagnostics, contact_preference, consented_at)
  values (v_ref, p_client_id, p_org, p_branch, v_uid, coalesce(p_kind, 'problem'), p_category, nullif(trim(coalesce(p_module, '')), ''),
    trim(p_subject), trim(p_description), nullif(trim(coalesce(p_trying_to, '')), ''), nullif(trim(coalesce(p_expected, '')), ''),
    nullif(trim(coalesce(p_actual, '')), ''), app.clean_support_diagnostics(p_diagnostics), coalesce(p_contact_preference, 'in_app'), now())
  returning id into v_id;
  perform app.audit(p_org, p_branch, 'support.request_submitted', 'support_tickets', v_id::text, v_ref || ' · ' || left(trim(p_subject), 100));
  return jsonb_build_object('id', v_id, 'reference', v_ref, 'created', true);
end $$;

create or replace function public.add_support_attachment(p_ticket uuid, p_path text, p_file_name text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_t public.support_tickets;
  v_obj record;
  v_id uuid;
begin
  select * into v_t from public.support_tickets where id = p_ticket;
  if not found or v_t.created_by <> auth.uid() then raise exception 'permission_denied' using errcode = '42501'; end if;
  if split_part(p_path, '/', 1) <> v_t.org_id::text or split_part(p_path, '/', 2) <> v_t.id::text then
    raise exception 'invalid_attachment_path' using errcode = '22023';
  end if;
  select o.name, (o.metadata ->> 'size')::int as size, o.metadata ->> 'mimetype' as mime into v_obj
  from storage.objects o where o.bucket_id = 'support-attachments' and o.name = p_path;
  if not found then raise exception 'attachment_not_uploaded' using errcode = '22023'; end if;
  insert into public.support_attachments (ticket_id, path, file_name, content_type, size_bytes, uploaded_by)
  values (v_t.id, p_path, left(coalesce(nullif(trim(p_file_name), ''), 'attachment'), 120), coalesce(v_obj.mime, 'application/octet-stream'), greatest(coalesce(v_obj.size, 1), 1), auth.uid())
  on conflict (path) do nothing
  returning id into v_id;
  return jsonb_build_object('id', v_id);
end $$;

create or replace function public.reply_support_ticket(p_ticket uuid, p_body text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_t public.support_tickets;
  v_support boolean;
  v_id uuid;
begin
  select * into v_t from public.support_tickets where id = p_ticket for update;
  if not found or not app.can_view_support_ticket(p_ticket) then raise exception 'permission_denied' using errcode = '42501'; end if;
  if v_t.status = 'closed' then raise exception 'support_ticket_closed' using errcode = '55000'; end if;
  if char_length(trim(coalesce(p_body, ''))) = 0 then raise exception 'reason_required: write a message' using errcode = '22023'; end if;
  -- Staff who are also members of the reporting pharmacy reply as support only through the support console role.
  v_support := app.is_platform_staff('support');
  insert into public.support_ticket_messages (ticket_id, author_id, from_support, body)
  values (p_ticket, auth.uid(), v_support, left(trim(p_body), 4000)) returning id into v_id;
  update public.support_tickets set
    status = case when v_support then case when status = 'open' then 'in_progress' else status end
                  when status in ('waiting_on_customer', 'resolved') then 'open' else status end,
    resolved_at = case when not v_support and status = 'resolved' then null else resolved_at end,
    updated_at = now()
  where id = p_ticket;
  return jsonb_build_object('id', v_id, 'from_support', v_support);
end $$;

create or replace function public.set_support_ticket_status(p_ticket uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_t public.support_tickets;
begin
  select * into v_t from public.support_tickets where id = p_ticket for update;
  if not found or not app.can_view_support_ticket(p_ticket) then raise exception 'permission_denied' using errcode = '42501'; end if;
  if p_status not in ('open', 'in_progress', 'waiting_on_customer', 'resolved', 'closed') then raise exception 'invalid_status_transition' using errcode = '22023'; end if;
  -- The reporter and pharmacy owners may close their request or reopen a resolved/closed one; support may set any status.
  if not app.is_platform_staff('support') and not (p_status = 'closed' or (p_status = 'open' and v_t.status in ('resolved', 'closed'))) then
    raise exception 'permission_denied' using errcode = '42501';
  end if;
  update public.support_tickets set status = p_status, updated_at = now(),
    resolved_at = case when p_status in ('resolved', 'closed') then coalesce(resolved_at, now()) else null end
  where id = p_ticket;
  perform app.audit(v_t.org_id, v_t.branch_id, 'support.request_' || p_status, 'support_tickets', v_t.id::text, v_t.reference);
end $$;

-- Ticket list with pharmacy and reporter names. 'mine' = raised by me; 'org' = my pharmacy's (owners);
-- 'support' = every pharmacy's (platform support only).
create or replace function public.list_support_tickets(p_scope text default 'mine', p_org uuid default null, p_status text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_scope = 'support' and not app.is_platform_staff('support') then raise exception 'permission_denied' using errcode = '42501'; end if;
  if p_scope = 'org' and (p_org is null or not app.is_org_owner(p_org)) then raise exception 'permission_denied' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(row_to_json(x) order by x.updated_at desc), '[]'::jsonb) into v from (
    select t.id, t.reference, t.kind, t.category, t.module, t.subject, t.status, t.created_at, t.updated_at,
           o.name as org_name, p.full_name as reporter_name, b.name as branch_name,
           (select count(*) from public.support_ticket_messages m where m.ticket_id = t.id) as message_count,
           (select m.from_support from public.support_ticket_messages m where m.ticket_id = t.id order by m.created_at desc limit 1) as last_from_support
    from public.support_tickets t
    join public.organisations o on o.id = t.org_id
    left join public.profiles p on p.id = t.created_by
    left join public.branches b on b.id = t.branch_id
    where case p_scope when 'mine' then t.created_by = auth.uid()
                       when 'org' then t.org_id = p_org
                       else true end
      and (p_status is null or t.status = p_status or (p_status = 'active' and t.status not in ('resolved', 'closed')))
    order by t.updated_at desc limit 200) x;
  return v;
end $$;

create or replace function public.get_support_ticket(p_ticket uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  if not app.can_view_support_ticket(p_ticket) then raise exception 'permission_denied' using errcode = '42501'; end if;
  select jsonb_build_object(
    'ticket', to_jsonb(t) - 'client_ticket_id' || jsonb_build_object('org_name', o.name, 'reporter_name', p.full_name, 'branch_name', b.name),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'body', m.body, 'from_support', m.from_support, 'created_at', m.created_at,
                    'author_name', case when m.from_support then 'PharmAxis Support' else ap.full_name end) order by m.created_at)
                  from public.support_ticket_messages m left join public.profiles ap on ap.id = m.author_id where m.ticket_id = t.id), '[]'::jsonb),
    'attachments', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'path', a.path, 'file_name', a.file_name, 'content_type', a.content_type, 'size_bytes', a.size_bytes) order by a.created_at)
                  from public.support_attachments a where a.ticket_id = t.id), '[]'::jsonb),
    'can_support', app.is_platform_staff('support'),
    'is_reporter', t.created_by = auth.uid())
  into v
  from public.support_tickets t
  join public.organisations o on o.id = t.org_id
  left join public.profiles p on p.id = t.created_by
  left join public.branches b on b.id = t.branch_id
  where t.id = p_ticket;
  return v;
end $$;

-- ───────────────────────────────────────────── RPCs: feedback
create or replace function public.submit_help_feedback(p_kind text, p_article text, p_helpful boolean, p_comment text, p_org uuid, p_platform text, p_app_version text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_org uuid := case when p_org in (select app.user_org_ids()) then p_org end;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_kind = 'rating' then
    insert into public.help_feedback (user_id, org_id, kind, article_slug, helpful, comment, platform, app_version)
    values (auth.uid(), v_org, 'rating', p_article, p_helpful, nullif(left(trim(coalesce(p_comment, '')), 1000), ''), coalesce(p_platform, 'web'), left(p_app_version, 40))
    on conflict (user_id, article_slug) where kind = 'rating'
    do update set helpful = excluded.helpful, comment = coalesce(excluded.comment, public.help_feedback.comment), status = 'new', updated_at = now();
  elsif p_kind = 'suggestion' then
    if (select count(*) from public.help_feedback f where f.user_id = auth.uid() and f.kind = 'suggestion' and f.created_at > now() - interval '1 day') >= 20 then
      raise exception 'too_many_support_requests' using errcode = '54000';
    end if;
    insert into public.help_feedback (user_id, org_id, kind, article_slug, comment, platform, app_version)
    values (auth.uid(), v_org, 'suggestion', p_article, left(trim(coalesce(p_comment, '')), 1000), coalesce(p_platform, 'web'), left(p_app_version, 40));
  else
    raise exception 'invalid_feedback' using errcode = '22023';
  end if;
end $$;

create or replace function public.mark_help_feedback_reviewed(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (app.is_platform_staff('editor') or app.is_platform_staff('support')) then raise exception 'permission_denied' using errcode = '42501'; end if;
  update public.help_feedback set status = 'reviewed', updated_at = now() where id = p_id;
end $$;

-- Per-article helpful/not-helpful totals for editors.
create or replace function public.help_feedback_summary()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not (app.is_platform_staff('editor') or app.is_platform_staff('support')) then raise exception 'permission_denied' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(row_to_json(x) order by x.not_helpful desc, x.helpful desc), '[]'::jsonb) from (
    select article_slug, count(*) filter (where helpful) as helpful, count(*) filter (where not helpful) as not_helpful,
           max(updated_at) as last_at
    from public.help_feedback where kind = 'rating' group by article_slug) x);
end $$;

-- ───────────────────────────────────────────── RPCs: managed articles (platform editors only)
create or replace function public.save_help_article(p_slug text, p_module text, p_kind text, p_title text, p_summary text, p_body text,
  p_steps text[], p_keywords text[], p_status text, p_outdated_note text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not app.is_platform_staff('editor') then raise exception 'permission_denied: only PharmAxis help editors can change official help' using errcode = '42501'; end if;
  insert into public.help_articles (slug, module, kind, title, summary, body, steps, keywords, status, outdated_note, created_by, updated_by)
  values (lower(trim(p_slug)), lower(trim(p_module)), coalesce(p_kind, 'article'), trim(p_title), coalesce(trim(p_summary), ''), coalesce(p_body, ''),
          coalesce(p_steps, '{}'), coalesce(p_keywords, '{}'), coalesce(p_status, 'published'), nullif(trim(coalesce(p_outdated_note, '')), ''), auth.uid(), auth.uid())
  on conflict (slug) do update set module = excluded.module, kind = excluded.kind, title = excluded.title, summary = excluded.summary,
    body = excluded.body, steps = excluded.steps, keywords = excluded.keywords, status = excluded.status,
    outdated_note = excluded.outdated_note, updated_by = auth.uid(), updated_at = now()
  returning id into v_id;
  insert into public.help_article_revisions (article_id, snapshot, saved_by)
  select a.id, to_jsonb(a) - 'id', auth.uid() from public.help_articles a where a.id = v_id;
  return v_id;
end $$;

create or replace function public.set_help_article_status(p_slug text, p_status text, p_outdated_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_platform_staff('editor') then raise exception 'permission_denied' using errcode = '42501'; end if;
  if p_status not in ('draft', 'published', 'outdated', 'hidden') then raise exception 'invalid_status_transition' using errcode = '22023'; end if;
  update public.help_articles set status = p_status, outdated_note = case when p_status = 'outdated' then nullif(trim(coalesce(p_outdated_note, '')), '') else outdated_note end,
    updated_by = auth.uid(), updated_at = now() where slug = p_slug;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  insert into public.help_article_revisions (article_id, snapshot, saved_by)
  select a.id, to_jsonb(a) - 'id', auth.uid() from public.help_articles a where a.slug = p_slug;
end $$;

-- Grants: signed-in users only.
revoke all on function public.submit_support_ticket(uuid, uuid, uuid, text, text, text, text, text, text, text, text, jsonb, text, boolean) from public, anon;
revoke all on function public.add_support_attachment(uuid, text, text) from public, anon;
revoke all on function public.reply_support_ticket(uuid, text) from public, anon;
revoke all on function public.set_support_ticket_status(uuid, text) from public, anon;
revoke all on function public.list_support_tickets(text, uuid, text) from public, anon;
revoke all on function public.get_support_ticket(uuid) from public, anon;
revoke all on function public.submit_help_feedback(text, text, boolean, text, uuid, text, text) from public, anon;
revoke all on function public.mark_help_feedback_reviewed(uuid) from public, anon;
revoke all on function public.help_feedback_summary() from public, anon;
revoke all on function public.save_help_article(text, text, text, text, text, text, text[], text[], text, text) from public, anon;
revoke all on function public.set_help_article_status(text, text, text) from public, anon;
grant execute on function public.submit_support_ticket(uuid, uuid, uuid, text, text, text, text, text, text, text, text, jsonb, text, boolean) to authenticated;
grant execute on function public.add_support_attachment(uuid, text, text) to authenticated;
grant execute on function public.reply_support_ticket(uuid, text) to authenticated;
grant execute on function public.set_support_ticket_status(uuid, text) to authenticated;
grant execute on function public.list_support_tickets(text, uuid, text) to authenticated;
grant execute on function public.get_support_ticket(uuid) to authenticated;
grant execute on function public.submit_help_feedback(text, text, boolean, text, uuid, text, text) to authenticated;
grant execute on function public.mark_help_feedback_reviewed(uuid) to authenticated;
grant execute on function public.help_feedback_summary() to authenticated;
grant execute on function public.save_help_article(text, text, text, text, text, text, text[], text[], text, text) to authenticated;
grant execute on function public.set_help_article_status(text, text, text) to authenticated;

-- Helpers: the ones used by row-level and storage policies are callable by signed-in users only;
-- the others run only inside the functions above.
revoke all on function app.is_platform_staff(text), app.can_view_support_ticket(uuid), app.can_attach_to_ticket(text, text) from public, anon;
grant execute on function app.is_platform_staff(text), app.can_view_support_ticket(uuid), app.can_attach_to_ticket(text, text) to authenticated, service_role;
revoke all on function app.clean_support_diagnostics(jsonb), app.next_support_reference() from public, anon, authenticated;
