-- =============================================================================
-- PharmAxis — Migration 0001: Foundation
-- Tenancy (organisations, branches), identity (profiles, memberships),
-- authorisation (permissions, roles, user_roles), devices, audit, settings,
-- document numbering and the permission helper functions used by RLS.
-- =============================================================================

create schema if not exists app;
comment on schema app is 'PharmAxis internal helpers. Not exposed through the Data API.';
grant usage on schema app to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.membership_status as enum ('active', 'suspended');
create type public.record_status as enum ('active', 'inactive');
create type public.device_status as enum ('active', 'revoked');
create type public.device_platform as enum ('web', 'pwa', 'android', 'windows');

-- ---------------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------------
create or replace function app.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create or replace function app.prevent_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'immutable_record: % rows cannot be %d', tg_table_name, lower(tg_op)
    using errcode = 'P0001';
end $$;

-- ---------------------------------------------------------------------------
-- Profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  phone text,
  default_org_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles
  for each row execute function app.touch_updated_at();

create or replace function app.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function app.handle_new_user();

-- ---------------------------------------------------------------------------
-- Organisations & branches
-- ---------------------------------------------------------------------------
create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 160),
  legal_name text,
  registration_number text,
  tax_identification_number text,
  country_code char(2) not null default 'UG',
  currency_code char(3) not null default 'UGX',
  timezone text not null default 'Africa/Kampala',
  phone text,
  email text,
  address text,
  logo_path text,
  -- Subscription / licensing hooks (billing not implemented yet)
  plan_code text not null default 'trial',
  plan_status text not null default 'active',
  onboarding_completed_at timestamptz,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger organisations_touch before update on public.organisations
  for each row execute function app.touch_updated_at();

alter table public.profiles
  add constraint profiles_default_org_fk foreign key (default_org_id)
  references public.organisations (id) on delete set null;

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete restrict,
  code text not null check (code ~ '^[A-Z0-9]{2,8}$'),
  name text not null check (length(trim(name)) between 2 and 160),
  phone text,
  email text,
  address text,
  license_number text,
  superintendent_name text,
  status public.record_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, code),
  unique (org_id, id)
);
create index branches_org_idx on public.branches (org_id);
create trigger branches_touch before update on public.branches
  for each row execute function app.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Memberships
-- ---------------------------------------------------------------------------
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status public.membership_status not null default 'active',
  is_owner boolean not null default false,
  job_title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id);
create trigger memberships_touch before update on public.memberships
  for each row execute function app.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Permissions & roles
-- ---------------------------------------------------------------------------
create table public.permissions (
  code text primary key check (code ~ '^[a-z_]+\.[a-z_]+$'),
  module text not null,
  description text not null,
  is_sensitive boolean not null default false
);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  template_code text,
  name text not null,
  description text,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, name)
);
create trigger roles_touch before update on public.roles
  for each row execute function app.touch_updated_at();

create table public.role_permissions (
  role_id uuid not null references public.roles (id) on delete cascade,
  permission_code text not null references public.permissions (code) on delete cascade,
  primary key (role_id, permission_code)
);

-- branch_id NULL = organisation-wide assignment.
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role_id uuid not null references public.roles (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete cascade,
  granted_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);
create unique index user_roles_unique on public.user_roles
  (user_id, role_id, coalesce(branch_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index user_roles_lookup on public.user_roles (user_id, org_id);

-- Role templates are global reference data copied into each organisation.
create table public.role_templates (
  code text primary key,
  name text not null,
  description text not null,
  sort_order int not null default 0
);
create table public.role_template_permissions (
  template_code text not null references public.role_templates (code) on delete cascade,
  permission_code text not null references public.permissions (code) on delete cascade,
  primary key (template_code, permission_code)
);

-- ---------------------------------------------------------------------------
-- Staff invitations
-- ---------------------------------------------------------------------------
create table public.staff_invitations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  full_name text not null default '',
  role_ids uuid[] not null default '{}',
  branch_id uuid references public.branches (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  invited_by uuid references auth.users (id),
  accepted_by uuid references auth.users (id),
  expires_at timestamptz not null default now() + interval '14 days',
  created_at timestamptz not null default now(),
  accepted_at timestamptz
);
create unique index staff_invitations_pending_unique on public.staff_invitations (org_id, lower(email))
  where status = 'pending';

-- ---------------------------------------------------------------------------
-- Devices (registered POS terminals / phones; identity for offline sync)
-- ---------------------------------------------------------------------------
create table public.devices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  code text not null check (code ~ '^[A-Z0-9]{2,6}$'),
  name text not null,
  platform public.device_platform not null default 'pwa',
  status public.device_status not null default 'active',
  offline_allocation_pct numeric(5,2) not null default 100 check (offline_allocation_pct between 0 and 100),
  registered_by uuid references auth.users (id),
  last_seen_at timestamptz,
  last_sync_at timestamptz,
  user_agent text,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique (org_id, code)
);
create index devices_branch_idx on public.devices (branch_id);

-- ---------------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------------
create table public.organisation_settings (
  org_id uuid primary key references public.organisations (id) on delete cascade,
  expiry_alert_days int not null default 90 check (expiry_alert_days between 0 and 730),
  expiry_critical_days int not null default 30 check (expiry_critical_days between 0 and 365),
  min_days_to_expiry_for_sale int not null default 0 check (min_days_to_expiry_for_sale between 0 and 365),
  max_discount_pct numeric(5,2) not null default 10 check (max_discount_pct between 0 and 100),
  enforce_prescription_link boolean not null default true,
  require_adjustment_approval boolean not null default true,
  allow_self_approval boolean not null default false,
  allow_credit_sales boolean not null default false,
  receipt_header text,
  receipt_footer text not null default 'Thank you for your purchase.',
  receipt_show_tax boolean not null default false,
  low_stock_alerts boolean not null default true,
  updated_at timestamptz not null default now()
);
create trigger organisation_settings_touch before update on public.organisation_settings
  for each row execute function app.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Document numbering (row-locked counters; gap-free per org/branch/type)
-- ---------------------------------------------------------------------------
create table public.document_counters (
  org_id uuid not null references public.organisations (id) on delete cascade,
  scope_key text not null,
  doc_type text not null,
  last_value bigint not null default 0,
  primary key (org_id, scope_key, doc_type)
);

create or replace function app.next_document_number(p_org uuid, p_scope text, p_type text, p_prefix text)
returns text language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  insert into public.document_counters (org_id, scope_key, doc_type, last_value)
  values (p_org, p_scope, p_type, 1)
  on conflict (org_id, scope_key, doc_type)
  do update set last_value = public.document_counters.last_value + 1
  returning last_value into v;
  return p_prefix || '-' || lpad(v::text, 6, '0');
end $$;

-- ---------------------------------------------------------------------------
-- Audit log (append-only)
-- ---------------------------------------------------------------------------
create table public.audit_events (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organisations (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  summary text,
  before_data jsonb,
  after_data jsonb,
  device_id uuid references public.devices (id) on delete set null,
  created_at timestamptz not null default now()
);
create index audit_events_org_time on public.audit_events (org_id, created_at desc);
create index audit_events_entity on public.audit_events (entity_type, entity_id);
create trigger audit_events_immutable before update or delete on public.audit_events
  for each row execute function app.prevent_mutation();

create or replace function app.audit(
  p_org uuid, p_branch uuid, p_action text, p_entity_type text, p_entity_id text,
  p_summary text default null, p_before jsonb default null, p_after jsonb default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_events (org_id, branch_id, actor_id, action, entity_type, entity_id, summary, before_data, after_data)
  values (p_org, p_branch, auth.uid(), p_action, p_entity_type, p_entity_id, p_summary, p_before, p_after);
end $$;

-- Generic row-change audit trigger for master data tables.
create or replace function app.audit_row_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid;
  v_branch uuid;
  v_id text;
  v_row jsonb;
begin
  v_row := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_org := (v_row ->> 'org_id')::uuid;
  if v_org is null and tg_table_name = 'organisations' then v_org := (v_row ->> 'id')::uuid; end if;
  v_branch := nullif(v_row ->> 'branch_id', '')::uuid;
  v_id := v_row ->> 'id';
  if v_org is null then return null; end if;
  insert into public.audit_events (org_id, branch_id, actor_id, action, entity_type, entity_id, before_data, after_data)
  values (
    v_org, v_branch, auth.uid(), lower(tg_op), tg_table_name, coalesce(v_id, v_row ->> 'org_id'),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end);
  return null;
end $$;

-- ---------------------------------------------------------------------------
-- Authorisation helpers (SECURITY DEFINER so RLS policies do not recurse)
-- ---------------------------------------------------------------------------
create or replace function app.is_org_member(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.org_id = p_org and m.user_id = (select auth.uid()) and m.status = 'active');
$$;

create or replace function app.is_org_owner(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.org_id = p_org and m.user_id = (select auth.uid()) and m.status = 'active' and m.is_owner);
$$;

create or replace function app.user_org_ids()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select m.org_id from public.memberships m
  where m.user_id = (select auth.uid()) and m.status = 'active';
$$;

-- All branch ids the current user may access (owner => all branches of org;
-- org-wide role => all branches; branch-scoped role => that branch).
create or replace function app.accessible_branch_ids()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select b.id
  from public.branches b
  join public.memberships m on m.org_id = b.org_id and m.user_id = (select auth.uid()) and m.status = 'active'
  where m.is_owner
     or exists (
       select 1 from public.user_roles ur
       where ur.user_id = m.user_id and ur.org_id = b.org_id
         and (ur.branch_id is null or ur.branch_id = b.id));
$$;

create or replace function app.can_access_branch(p_branch uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_branch in (select app.accessible_branch_ids());
$$;

-- p_branch NULL => requires an organisation-wide grant.
create or replace function app.has_permission(p_org uuid, p_permission text, p_branch uuid default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.org_id = p_org and m.user_id = (select auth.uid()) and m.status = 'active'
      and (
        m.is_owner
        or exists (
          select 1
          from public.user_roles ur
          join public.role_permissions rp on rp.role_id = ur.role_id
          where ur.user_id = m.user_id and ur.org_id = p_org
            and rp.permission_code = p_permission
            and (ur.branch_id is null or (p_branch is not null and ur.branch_id = p_branch)))));
$$;

-- Permission held in at least one branch or organisation-wide.
create or replace function app.has_permission_any_branch(p_org uuid, p_permission text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.org_id = p_org and m.user_id = (select auth.uid()) and m.status = 'active'
      and (
        m.is_owner
        or exists (
          select 1 from public.user_roles ur
          join public.role_permissions rp on rp.role_id = ur.role_id
          where ur.user_id = m.user_id and ur.org_id = p_org and rp.permission_code = p_permission)));
$$;

create or replace function app.require_permission(p_org uuid, p_permission text, p_branch uuid default null)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not app.has_permission(p_org, p_permission, p_branch) then
    raise exception 'permission_denied: % required', p_permission using errcode = '42501';
  end if;
end $$;

create or replace function app.branch_org(p_branch uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select org_id from public.branches where id = p_branch;
$$;

grant execute on all functions in schema app to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.organisations enable row level security;
alter table public.branches enable row level security;
alter table public.memberships enable row level security;
alter table public.permissions enable row level security;
alter table public.roles enable row level security;
alter table public.role_permissions enable row level security;
alter table public.user_roles enable row level security;
alter table public.role_templates enable row level security;
alter table public.role_template_permissions enable row level security;
alter table public.staff_invitations enable row level security;
alter table public.devices enable row level security;
alter table public.organisation_settings enable row level security;
alter table public.document_counters enable row level security;
alter table public.audit_events enable row level security;

-- Profiles: self, and colleagues in shared organisations (names for display).
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or exists (
    select 1 from public.memberships m where m.user_id = profiles.id and m.org_id in (select app.user_org_ids())));
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy organisations_select on public.organisations for select to authenticated
  using (id in (select app.user_org_ids()));
create policy organisations_update on public.organisations for update to authenticated
  using (app.has_permission(id, 'settings.manage')) with check (app.has_permission(id, 'settings.manage'));

create policy branches_select on public.branches for select to authenticated
  using (id in (select app.accessible_branch_ids()) or app.has_permission(org_id, 'branches.manage'));
create policy branches_insert on public.branches for insert to authenticated
  with check (app.has_permission(org_id, 'branches.manage'));
create policy branches_update on public.branches for update to authenticated
  using (app.has_permission(org_id, 'branches.manage')) with check (app.has_permission(org_id, 'branches.manage'));

create policy memberships_select on public.memberships for select to authenticated
  using (user_id = (select auth.uid()) or app.has_permission_any_branch(org_id, 'staff.view'));
-- membership writes go through RPCs only.

create policy permissions_select on public.permissions for select to authenticated using (true);
create policy role_templates_select on public.role_templates for select to authenticated using (true);
create policy role_template_permissions_select on public.role_template_permissions for select to authenticated using (true);

create policy roles_select on public.roles for select to authenticated
  using (app.is_org_member(org_id));
create policy roles_write on public.roles for all to authenticated
  using (app.has_permission(org_id, 'roles.manage') and not is_system)
  with check (app.has_permission(org_id, 'roles.manage') and not is_system);

create policy role_permissions_select on public.role_permissions for select to authenticated
  using (exists (select 1 from public.roles r where r.id = role_id and app.is_org_member(r.org_id)));
create policy role_permissions_write on public.role_permissions for all to authenticated
  using (exists (select 1 from public.roles r where r.id = role_id and not r.is_system and app.has_permission(r.org_id, 'roles.manage')))
  with check (exists (select 1 from public.roles r where r.id = role_id and not r.is_system and app.has_permission(r.org_id, 'roles.manage')));

create policy user_roles_select on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or app.has_permission_any_branch(org_id, 'staff.view'));
-- user_roles writes go through RPCs only.

create policy staff_invitations_select on public.staff_invitations for select to authenticated
  using (app.has_permission(org_id, 'staff.manage'));

create policy devices_select on public.devices for select to authenticated
  using (app.can_access_branch(branch_id));

create policy organisation_settings_select on public.organisation_settings for select to authenticated
  using (app.is_org_member(org_id));
create policy organisation_settings_update on public.organisation_settings for update to authenticated
  using (app.has_permission(org_id, 'settings.manage')) with check (app.has_permission(org_id, 'settings.manage'));

create policy audit_events_select on public.audit_events for select to authenticated
  using (app.has_permission(org_id, 'audit.view')
         or (branch_id is not null and app.has_permission(org_id, 'audit.view', branch_id)));

-- Audit triggers on core admin tables
create trigger audit_organisations after update on public.organisations
  for each row execute function app.audit_row_change();
create trigger audit_branches after insert or update on public.branches
  for each row execute function app.audit_row_change();
create trigger audit_roles after insert or update or delete on public.roles
  for each row execute function app.audit_row_change();
create trigger audit_settings after update on public.organisation_settings
  for each row execute function app.audit_row_change();
