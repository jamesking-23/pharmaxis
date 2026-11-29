-- =============================================================================
-- PharmAxis — Migration 0006: Permission catalogue, role templates,
-- organisation onboarding, staff management, compliance records, storage.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Permission catalogue (mirrors packages/core/src/permissions.ts — a test
-- asserts they stay identical).
-- ---------------------------------------------------------------------------
insert into public.permissions (code, module, description, is_sensitive) values
  ('dashboard.view', 'dashboard', 'View dashboards', false),
  ('sales.view', 'sales', 'View sales and receipts', false),
  ('sales.create', 'sales', 'Create sales at the point of sale', false),
  ('sales.discount', 'sales', 'Apply discounts within the configured limit', true),
  ('sales.override_price', 'sales', 'Override list prices', true),
  ('sales.refund', 'sales', 'Issue refunds', true),
  ('sales.reverse', 'sales', 'Reverse (void) sales', true),
  ('sales.credit', 'sales', 'Sell on credit and record customer payments', true),
  ('cash.manage_session', 'sales', 'Open and close own cash sessions', false),
  ('cash.view_all_sessions', 'sales', 'View and close any cash session', true),
  ('inventory.view', 'inventory', 'View stock levels, batches and movements', false),
  ('inventory.view_costs', 'inventory', 'View purchase costs, valuation and margins', true),
  ('inventory.receive', 'inventory', 'Receive goods and post opening stock', true),
  ('inventory.adjust', 'inventory', 'Request stock adjustments', true),
  ('inventory.approve_adjustment', 'inventory', 'Approve stock adjustments', true),
  ('inventory.transfer', 'inventory', 'Create and dispatch stock transfers', true),
  ('inventory.stocktake', 'inventory', 'Perform stocktakes', false),
  ('inventory.approve_stocktake', 'inventory', 'Approve stocktake variances', true),
  ('inventory.manage_batches', 'inventory', 'Quarantine, recall and release batches', true),
  ('inventory.dispose', 'inventory', 'Dispose of stock', true),
  ('products.manage', 'catalogue', 'Create and edit products and prices', true),
  ('purchasing.view', 'purchasing', 'View purchasing records and suppliers', false),
  ('purchasing.create_po', 'purchasing', 'Create purchase orders', false),
  ('purchasing.approve_po', 'purchasing', 'Approve purchase orders', true),
  ('purchasing.pay_suppliers', 'purchasing', 'Record supplier payments', true),
  ('suppliers.manage', 'purchasing', 'Create and edit suppliers', false),
  ('customers.view', 'customers', 'View customers', false),
  ('customers.manage', 'customers', 'Create and edit customers', false),
  ('patients.view', 'customers', 'View prescriptions and patient clinical details', true),
  ('prescriptions.manage', 'customers', 'Record and close prescriptions', true),
  ('prescriptions.verify', 'customers', 'Verify prescriptions', true),
  ('dispensing.dispense', 'customers', 'Dispense against prescriptions', true),
  ('finance.view', 'finance', 'View financial records', true),
  ('finance.manage_expenses', 'finance', 'Record and void expenses', true),
  ('finance.manage_accounts', 'finance', 'Manage the chart of accounts', true),
  ('finance.export', 'finance', 'Export financial reports', true),
  ('reports.view', 'reports', 'View operational reports', false),
  ('reports.export', 'reports', 'Export reports', false),
  ('compliance.view', 'compliance', 'View compliance registers', true),
  ('compliance.manage', 'compliance', 'Manage inspection and regulatory records', true),
  ('staff.view', 'staff', 'View staff and their roles', false),
  ('staff.manage', 'staff', 'Invite, suspend and assign roles to staff', true),
  ('roles.manage', 'staff', 'Create and edit custom roles', true),
  ('branches.manage', 'branches', 'Create and edit branches', true),
  ('settings.manage', 'settings', 'Manage organisation settings and payment methods', true),
  ('devices.manage', 'settings', 'Register and revoke devices', true),
  ('audit.view', 'compliance', 'View the audit trail', true),
  ('sync.resolve_conflicts', 'inventory', 'Review and resolve offline sync conflicts', true);

insert into public.role_templates (code, name, description, sort_order) values
  ('owner', 'Owner', 'Full control of the organisation.', 1),
  ('administrator', 'Administrator', 'Manages configuration, staff and all operations.', 2),
  ('branch_manager', 'Branch manager', 'Runs a branch: approvals, stock, sales and staff oversight.', 3),
  ('pharmacist', 'Pharmacist / authorised dispenser', 'Verifies prescriptions, dispenses and sells.', 4),
  ('cashier', 'Cashier', 'Sells at the point of sale and manages own cash session.', 5),
  ('inventory_officer', 'Inventory officer', 'Receives, counts, adjusts and transfers stock.', 6),
  ('accountant', 'Accountant', 'Finance, expenses, payables and reporting.', 7);

-- owner & administrator: everything
insert into public.role_template_permissions (template_code, permission_code)
select t.code, p.code from public.role_templates t cross join public.permissions p where t.code in ('owner', 'administrator');

insert into public.role_template_permissions (template_code, permission_code)
select 'branch_manager', code from public.permissions where code in (
  'dashboard.view', 'sales.view', 'sales.create', 'sales.discount', 'sales.override_price', 'sales.refund', 'sales.reverse', 'sales.credit',
  'cash.manage_session', 'cash.view_all_sessions', 'inventory.view', 'inventory.view_costs', 'inventory.receive', 'inventory.adjust',
  'inventory.approve_adjustment', 'inventory.transfer', 'inventory.stocktake', 'inventory.approve_stocktake', 'inventory.manage_batches',
  'inventory.dispose', 'products.manage', 'purchasing.view', 'purchasing.create_po', 'purchasing.approve_po', 'suppliers.manage',
  'customers.view', 'customers.manage', 'patients.view', 'prescriptions.manage', 'reports.view', 'reports.export',
  'compliance.view', 'staff.view', 'devices.manage', 'audit.view', 'sync.resolve_conflicts', 'finance.view', 'finance.manage_expenses');

insert into public.role_template_permissions (template_code, permission_code)
select 'pharmacist', code from public.permissions where code in (
  'dashboard.view', 'sales.view', 'sales.create', 'sales.discount', 'sales.refund', 'cash.manage_session', 'inventory.view',
  'inventory.stocktake', 'customers.view', 'customers.manage', 'patients.view', 'prescriptions.manage', 'prescriptions.verify',
  'dispensing.dispense', 'compliance.view', 'reports.view', 'purchasing.view');

insert into public.role_template_permissions (template_code, permission_code)
select 'cashier', code from public.permissions where code in (
  'dashboard.view', 'sales.view', 'sales.create', 'cash.manage_session', 'inventory.view', 'customers.view', 'customers.manage');

insert into public.role_template_permissions (template_code, permission_code)
select 'inventory_officer', code from public.permissions where code in (
  'dashboard.view', 'inventory.view', 'inventory.view_costs', 'inventory.receive', 'inventory.adjust', 'inventory.transfer',
  'inventory.stocktake', 'inventory.manage_batches', 'products.manage', 'purchasing.view', 'purchasing.create_po',
  'suppliers.manage', 'reports.view');

insert into public.role_template_permissions (template_code, permission_code)
select 'accountant', code from public.permissions where code in (
  'dashboard.view', 'sales.view', 'cash.view_all_sessions', 'inventory.view', 'inventory.view_costs', 'purchasing.view',
  'purchasing.pay_suppliers', 'finance.view', 'finance.manage_expenses', 'finance.manage_accounts', 'finance.export',
  'reports.view', 'reports.export', 'audit.view', 'customers.view', 'sales.credit');

-- ---------------------------------------------------------------------------
-- Organisation bootstrap: roles, chart of accounts, payment methods, settings.
-- ---------------------------------------------------------------------------
create or replace function app.bootstrap_organisation(p_org uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r record; v_role uuid;
begin
  for r in select * from public.role_templates order by sort_order loop
    insert into public.roles (org_id, template_code, name, description, is_system)
    values (p_org, r.code, r.name, r.description, r.code in ('owner'))
    returning id into v_role;
    insert into public.role_permissions (role_id, permission_code)
    select v_role, permission_code from public.role_template_permissions where template_code = r.code;
  end loop;

  insert into public.accounts (org_id, code, name, account_type, system_key, is_expense_category) values
    (p_org, '1000', 'Cash on hand', 'asset', 'cash', false),
    (p_org, '1010', 'Mobile money', 'asset', 'mobile_money', false),
    (p_org, '1020', 'Bank', 'asset', 'bank', false),
    (p_org, '1030', 'Card clearing', 'asset', 'card_clearing', false),
    (p_org, '1100', 'Accounts receivable', 'asset', 'accounts_receivable', false),
    (p_org, '1200', 'Inventory', 'asset', 'inventory', false),
    (p_org, '1210', 'Inventory in transit', 'asset', 'inventory_in_transit', false),
    (p_org, '2000', 'Accounts payable', 'liability', 'accounts_payable', false),
    (p_org, '2100', 'Tax payable', 'liability', 'tax_payable', false),
    (p_org, '3000', 'Owner''s equity', 'equity', 'owner_equity', false),
    (p_org, '3100', 'Opening balance equity', 'equity', 'opening_balance_equity', false),
    (p_org, '4000', 'Sales revenue', 'revenue', 'sales_revenue', false),
    (p_org, '4100', 'Sales returns and refunds', 'revenue', 'sales_returns', false),
    (p_org, '5000', 'Cost of goods sold', 'expense', 'cost_of_goods_sold', false),
    (p_org, '5100', 'Inventory adjustments and shrinkage', 'expense', 'inventory_adjustments', false),
    (p_org, '5200', 'Inventory write-offs and disposals', 'expense', 'inventory_writeoffs', false),
    (p_org, '5300', 'Cash over / short', 'expense', 'cash_over_short', false),
    (p_org, '6000', 'Rent', 'expense', null, true),
    (p_org, '6010', 'Salaries and wages', 'expense', null, true),
    (p_org, '6020', 'Utilities (power, water)', 'expense', null, true),
    (p_org, '6030', 'Internet and telephone', 'expense', null, true),
    (p_org, '6040', 'Transport and delivery', 'expense', null, true),
    (p_org, '6050', 'Licences and professional fees', 'expense', null, true),
    (p_org, '6060', 'Repairs and maintenance', 'expense', null, true),
    (p_org, '6070', 'Bank and mobile money charges', 'expense', null, true),
    (p_org, '6080', 'Marketing', 'expense', null, true),
    (p_org, '6090', 'Office and cleaning supplies', 'expense', null, true),
    (p_org, '6990', 'Other operating expenses', 'expense', null, true);

  insert into public.payment_methods (org_id, code, name, kind, account_id, requires_reference, sort_order, status) values
    (p_org, 'cash', 'Cash', 'cash', app.account_id(p_org, 'cash'), false, 1, 'active'),
    (p_org, 'mtn_momo', 'MTN Mobile Money', 'mobile_money', app.account_id(p_org, 'mobile_money'), true, 2, 'active'),
    (p_org, 'airtel_money', 'Airtel Money', 'mobile_money', app.account_id(p_org, 'mobile_money'), true, 3, 'active'),
    (p_org, 'bank_transfer', 'Bank transfer', 'bank_transfer', app.account_id(p_org, 'bank'), true, 4, 'active'),
    (p_org, 'card', 'Card', 'card', app.account_id(p_org, 'card_clearing'), true, 5, 'active'),
    (p_org, 'credit', 'Customer credit', 'credit', app.account_id(p_org, 'accounts_receivable'), false, 6, 'inactive');

  insert into public.organisation_settings (org_id) values (p_org);

  insert into public.dosage_forms (org_id, name)
  select p_org, x from unnest(array['Tablet', 'Capsule', 'Syrup', 'Suspension', 'Injection', 'Cream', 'Ointment', 'Drops',
                                    'Inhaler', 'Suppository', 'Powder', 'Gel', 'Lotion', 'Device', 'Other']) x;
end $$;

-- Any signed-in user may create an organisation and becomes its owner.
create or replace function public.create_organisation(
  p_name text, p_branch_name text, p_branch_code text,
  p_country_code text default 'UG', p_currency_code text default 'UGX', p_timezone text default 'Africa/Kampala',
  p_phone text default null, p_email text default null, p_address text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_branch uuid; v_owner_role uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if (select count(*) from public.memberships where user_id = auth.uid() and is_owner) >= 5 then
    raise exception 'organisation_limit_reached' using errcode = 'P0001';
  end if;
  insert into public.organisations (name, country_code, currency_code, timezone, phone, email, address, created_by)
  values (trim(p_name), upper(p_country_code), upper(p_currency_code), p_timezone, p_phone, p_email, p_address, auth.uid())
  returning id into v_org;
  perform app.bootstrap_organisation(v_org);
  insert into public.branches (org_id, code, name, phone, email, address)
  values (v_org, upper(trim(p_branch_code)), trim(p_branch_name), p_phone, p_email, p_address)
  returning id into v_branch;
  insert into public.memberships (org_id, user_id, is_owner, job_title) values (v_org, auth.uid(), true, 'Owner');
  select id into v_owner_role from public.roles where org_id = v_org and template_code = 'owner';
  insert into public.user_roles (org_id, user_id, role_id, granted_by) values (v_org, auth.uid(), v_owner_role, auth.uid());
  update public.profiles set default_org_id = coalesce(default_org_id, v_org) where id = auth.uid();
  perform app.audit(v_org, v_branch, 'organisation.created', 'organisations', v_org::text, trim(p_name));
  return v_org;
end $$;

create or replace function public.complete_onboarding(p_org uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_permission(p_org, 'settings.manage');
  update public.organisations set onboarding_completed_at = coalesce(onboarding_completed_at, now()) where id = p_org;
end $$;

-- ---------------------------------------------------------------------------
-- Staff management
-- ---------------------------------------------------------------------------
create or replace function app.assert_roles_in_org(p_org uuid, p_roles uuid[])
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select 1 from unnest(p_roles) r where not exists (select 1 from public.roles x where x.id = r and x.org_id = p_org)) then
    raise exception 'invalid_role' using errcode = '22023';
  end if;
  -- Only owners may grant the owner role.
  if exists (select 1 from public.roles x where x.id = any(p_roles) and x.template_code = 'owner') and not app.is_org_owner(p_org) then
    raise exception 'permission_denied: only owners can grant ownership' using errcode = '42501';
  end if;
end $$;

create or replace function public.create_staff_invitation(p_org uuid, p_email text, p_full_name text, p_role_ids uuid[], p_branch uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform app.require_permission(p_org, 'staff.manage');
  perform app.assert_roles_in_org(p_org, p_role_ids);
  if p_branch is not null then perform app.assert_branch_in_org(p_branch, p_org); end if;
  if coalesce(array_length(p_role_ids, 1), 0) = 0 then raise exception 'role_required' using errcode = '22023'; end if;
  if exists (select 1 from public.memberships m join public.profiles pr on pr.id = m.user_id
             where m.org_id = p_org and lower(pr.email) = lower(trim(p_email))) then
    raise exception 'already_a_member' using errcode = 'P0001';
  end if;
  update public.staff_invitations set status = 'revoked' where org_id = p_org and lower(email) = lower(trim(p_email)) and status = 'pending';
  insert into public.staff_invitations (org_id, email, full_name, role_ids, branch_id, invited_by)
  values (p_org, lower(trim(p_email)), coalesce(p_full_name, ''), p_role_ids, p_branch, auth.uid())
  returning id into v_id;
  perform app.audit(p_org, p_branch, 'staff.invited', 'staff_invitations', v_id::text, lower(trim(p_email)));
  return v_id;
end $$;

create or replace function public.revoke_staff_invitation(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.staff_invitations%rowtype;
begin
  select * into v from public.staff_invitations where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v.org_id, 'staff.manage');
  update public.staff_invitations set status = 'revoked' where id = p_id and status = 'pending';
end $$;

-- Called after sign-in: accepts pending invitations addressed to the user's verified email.
create or replace function public.accept_pending_invitations()
returns int language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
  v_confirmed timestamptz;
  inv record;
  r uuid;
  v_n int := 0;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select lower(email), email_confirmed_at into v_email, v_confirmed from auth.users where id = auth.uid();
  if v_confirmed is null then return 0; end if;
  for inv in select * from public.staff_invitations where lower(email) = v_email and status = 'pending' and expires_at > now() for update loop
    insert into public.memberships (org_id, user_id) values (inv.org_id, auth.uid()) on conflict (org_id, user_id) do nothing;
    foreach r in array inv.role_ids loop
      insert into public.user_roles (org_id, user_id, role_id, branch_id, granted_by)
      values (inv.org_id, auth.uid(), r, inv.branch_id, inv.invited_by) on conflict do nothing;
    end loop;
    update public.staff_invitations set status = 'accepted', accepted_by = auth.uid(), accepted_at = now() where id = inv.id;
    update public.profiles set full_name = case when full_name = '' then inv.full_name else full_name end,
           default_org_id = coalesce(default_org_id, inv.org_id) where id = auth.uid();
    insert into public.audit_events (org_id, branch_id, actor_id, action, entity_type, entity_id, summary)
    values (inv.org_id, inv.branch_id, auth.uid(), 'staff.joined', 'memberships', auth.uid()::text, v_email);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- Replace a member's role assignments. p_assignments: [{"role_id", "branch_id"|null}]
create or replace function public.set_member_roles(p_org uuid, p_user uuid, p_assignments jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare a jsonb; v_roles uuid[]; v_before jsonb;
begin
  perform app.require_permission(p_org, 'staff.manage');
  if not exists (select 1 from public.memberships where org_id = p_org and user_id = p_user) then
    raise exception 'not_a_member' using errcode = 'P0002';
  end if;
  if p_user = auth.uid() and not app.is_org_owner(p_org) then
    raise exception 'cannot_change_own_roles' using errcode = '42501';
  end if;
  if exists (select 1 from public.memberships where org_id = p_org and user_id = p_user and is_owner) and not app.is_org_owner(p_org) then
    raise exception 'permission_denied: only owners can change an owner' using errcode = '42501';
  end if;
  select array_agg((x ->> 'role_id')::uuid) into v_roles from jsonb_array_elements(p_assignments) x;
  perform app.assert_roles_in_org(p_org, coalesce(v_roles, '{}'));
  select jsonb_agg(jsonb_build_object('role_id', role_id, 'branch_id', branch_id)) into v_before from public.user_roles where org_id = p_org and user_id = p_user;
  delete from public.user_roles where org_id = p_org and user_id = p_user;
  for a in select * from jsonb_array_elements(p_assignments) loop
    if nullif(a ->> 'branch_id', '') is not null then perform app.assert_branch_in_org((a ->> 'branch_id')::uuid, p_org); end if;
    insert into public.user_roles (org_id, user_id, role_id, branch_id, granted_by)
    values (p_org, p_user, (a ->> 'role_id')::uuid, nullif(a ->> 'branch_id', '')::uuid, auth.uid()) on conflict do nothing;
  end loop;
  perform app.audit(p_org, null, 'staff.roles_changed', 'user_roles', p_user::text, null, v_before, p_assignments);
end $$;

create or replace function public.set_member_status(p_org uuid, p_user uuid, p_status public.membership_status)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.memberships%rowtype;
begin
  perform app.require_permission(p_org, 'staff.manage');
  select * into v from public.memberships where org_id = p_org and user_id = p_user for update;
  if not found then raise exception 'not_a_member' using errcode = 'P0002'; end if;
  if p_user = auth.uid() then raise exception 'cannot_change_own_status' using errcode = '42501'; end if;
  if v.is_owner and not app.is_org_owner(p_org) then raise exception 'permission_denied' using errcode = '42501'; end if;
  update public.memberships set status = p_status where id = v.id;
  perform app.audit(p_org, null, 'staff.status_changed', 'memberships', p_user::text, p_status::text);
end $$;

-- Directory of members with emails and roles (for staff screens).
create or replace function public.list_staff(p_org uuid)
returns table (user_id uuid, full_name text, email text, status public.membership_status, is_owner boolean,
               job_title text, joined_at timestamptz, roles jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.has_permission_any_branch(p_org, 'staff.view') then
    raise exception 'permission_denied: staff.view required' using errcode = '42501';
  end if;
  return query
  select m.user_id, pr.full_name, pr.email, m.status, m.is_owner, m.job_title, m.created_at,
         coalesce((select jsonb_agg(jsonb_build_object('role_id', r.id, 'role_name', r.name, 'branch_id', ur.branch_id, 'branch_name', b.name))
                   from public.user_roles ur join public.roles r on r.id = ur.role_id left join public.branches b on b.id = ur.branch_id
                   where ur.org_id = m.org_id and ur.user_id = m.user_id), '[]'::jsonb)
  from public.memberships m join public.profiles pr on pr.id = m.user_id
  where m.org_id = p_org
  order by pr.full_name;
end $$;

-- The current user's effective permissions (for permission-aware UI; server still enforces).
create or replace function public.my_permissions(p_org uuid)
returns table (permission_code text, branch_id uuid)
language sql stable security definer set search_path = '' as $$
  select p.code, null::uuid from public.permissions p
   where exists (select 1 from public.memberships m where m.org_id = p_org and m.user_id = auth.uid() and m.status = 'active' and m.is_owner)
  union
  select distinct rp.permission_code, ur.branch_id
  from public.user_roles ur
  join public.role_permissions rp on rp.role_id = ur.role_id
  join public.memberships m on m.org_id = ur.org_id and m.user_id = ur.user_id and m.status = 'active'
  where ur.org_id = p_org and ur.user_id = auth.uid();
$$;

-- ---------------------------------------------------------------------------
-- Compliance: inspections and the regulatory requirements register.
-- ---------------------------------------------------------------------------
create table public.inspection_records (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  branch_id uuid not null references public.branches (id),
  inspection_date date not null,
  authority text not null,
  inspector_names text,
  inspection_type text not null default 'routine',
  outcome text not null check (outcome in ('compliant', 'minor_findings', 'major_findings', 'pending')),
  findings text,
  corrective_actions text,
  follow_up_date date,
  attachment_path text,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

-- Requirements are tracked with explicit verification status. Nothing is
-- seeded as "confirmed_legal": legal requirements must be verified from
-- authoritative Ugandan sources before being marked as such.
create table public.regulatory_requirements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  code text not null,
  title text not null,
  description text not null,
  classification text not null check (classification in ('confirmed_legal', 'business_policy', 'recommended_practice', 'awaiting_verification')),
  source_reference text,
  verified_by uuid references auth.users (id),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, code)
);

alter table public.inspection_records enable row level security;
alter table public.regulatory_requirements enable row level security;
create policy inspection_records_select on public.inspection_records for select to authenticated
  using (app.has_permission(org_id, 'compliance.view', branch_id));
create policy inspection_records_insert on public.inspection_records for insert to authenticated
  with check (app.has_permission(org_id, 'compliance.manage', branch_id) and created_by = (select auth.uid()));
create policy regulatory_requirements_select on public.regulatory_requirements for select to authenticated
  using (app.has_permission_any_branch(org_id, 'compliance.view'));
create policy regulatory_requirements_write on public.regulatory_requirements for all to authenticated
  using (app.has_permission(org_id, 'compliance.manage')) with check (app.has_permission(org_id, 'compliance.manage'));
create trigger audit_inspections after insert or update on public.inspection_records for each row execute function app.audit_row_change();
create trigger audit_regulatory after insert or update or delete on public.regulatory_requirements for each row execute function app.audit_row_change();
create trigger regulatory_touch before update on public.regulatory_requirements for each row execute function app.touch_updated_at();

-- Default register entries (all awaiting verification / recommended practice).
create or replace function app.seed_regulatory_register(p_org uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.regulatory_requirements (org_id, code, title, description, classification) values
    (p_org, 'RX-RECORDS', 'Prescription record keeping',
     'Retention period and required fields for prescription records. Verify with the National Drug Authority (NDA) and the Pharmaceutical Society of Uganda before relying on this.', 'awaiting_verification'),
    (p_org, 'CONTROLLED-REGISTER', 'Controlled / narcotic medicines register',
     'Whether and how a separate register for controlled medicines must be maintained, and which products are classified as controlled. Classification must be verified against current NDA schedules.', 'awaiting_verification'),
    (p_org, 'DISPOSAL', 'Disposal of expired and damaged medicines',
     'Approved disposal methods, witnesses and documentation. Verify current NDA guidance.', 'awaiting_verification'),
    (p_org, 'PREMISES-LICENCE', 'Premises licence and superintendent',
     'Licence numbers and responsible pharmacist details are recorded per branch. Renewal requirements to be verified.', 'awaiting_verification'),
    (p_org, 'FEFO', 'First-expiry-first-out dispensing',
     'PharmAxis allocates stock FEFO and blocks expired, recalled and quarantined stock from sale.', 'recommended_practice'),
    (p_org, 'RETURNS-QUARANTINE', 'Customer returns quarantined',
     'Returned items are quarantined pending inspection and are never automatically resold.', 'business_policy'),
    (p_org, 'TAX', 'Tax treatment of medicines',
     'No tax rates are pre-configured. VAT/EFRIS treatment of pharmaceutical products must be confirmed with the Uganda Revenue Authority or a tax adviser.', 'awaiting_verification')
  on conflict (org_id, code) do nothing;
end $$;

create or replace function app.after_org_created()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform app.seed_regulatory_register(new.id);
  return null;
end $$;
create trigger organisations_seed_register after insert on public.organisations
  for each row execute function app.after_org_created();

-- ---------------------------------------------------------------------------
-- Storage: private attachments bucket, paths prefixed with the organisation id.
-- e.g. {org_id}/prescriptions/{uuid}.pdf
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy attachments_read on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] in (select o::text from app.user_org_ids() o));
create policy attachments_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] in (select o::text from app.user_org_ids() o));
