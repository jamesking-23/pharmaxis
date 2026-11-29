-- =============================================================================
-- PharmAxis — Migration 0003: Finance subledger (double-entry)
-- Every financial event posts a balanced journal entry linked to its source.
-- =============================================================================

create type public.account_type as enum ('asset', 'liability', 'equity', 'revenue', 'expense');

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  code text not null check (code ~ '^[0-9]{3,6}$'),
  name text not null,
  account_type public.account_type not null,
  system_key text,                  -- stable key used by automatic postings
  is_expense_category boolean not null default false,
  status public.record_status not null default 'active',
  created_at timestamptz not null default now(),
  unique (org_id, code),
  unique (org_id, system_key)
);

create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  branch_id uuid references public.branches (id),
  entry_number text not null,
  entry_date date not null,
  source_type text not null,
  source_id uuid,
  memo text,
  reverses_entry_id uuid references public.journal_entries (id),
  posted_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  unique (org_id, entry_number)
);
create index journal_entries_source on public.journal_entries (source_type, source_id);
create index journal_entries_date on public.journal_entries (org_id, entry_date);

create table public.journal_lines (
  id bigint generated always as identity primary key,
  entry_id uuid not null references public.journal_entries (id) on delete restrict,
  org_id uuid not null,
  branch_id uuid references public.branches (id),
  account_id uuid not null references public.accounts (id),
  debit numeric(18,2) not null default 0 check (debit >= 0),
  credit numeric(18,2) not null default 0 check (credit >= 0),
  memo text,
  check ((debit > 0 and credit = 0) or (credit > 0 and debit = 0))
);
create index journal_lines_entry on public.journal_lines (entry_id);
create index journal_lines_account on public.journal_lines (account_id);
create index journal_lines_org_branch on public.journal_lines (org_id, branch_id);

create trigger journal_entries_immutable before update or delete on public.journal_entries
  for each row execute function app.prevent_mutation();
create trigger journal_lines_immutable before update or delete on public.journal_lines
  for each row execute function app.prevent_mutation();

-- Balanced-entry check at commit time.
-- SECURITY DEFINER: must see every line regardless of the caller's RLS visibility.
create or replace function app.check_journal_balanced()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_dr numeric; v_cr numeric; v_n int;
begin
  select coalesce(sum(debit), 0), coalesce(sum(credit), 0), count(*)
    into v_dr, v_cr, v_n
  from public.journal_lines where entry_id = new.entry_id;
  if v_n < 2 or v_dr <> v_cr then
    raise exception 'unbalanced_journal_entry: debit % credit % lines %', v_dr, v_cr, v_n using errcode = 'P0001';
  end if;
  return null;
end $$;
create constraint trigger journal_lines_balanced after insert on public.journal_lines
  deferrable initially deferred for each row execute function app.check_journal_balanced();

create or replace function app.account_id(p_org uuid, p_key text)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare v uuid;
begin
  select id into v from public.accounts where org_id = p_org and system_key = p_key;
  if v is null then raise exception 'account_not_configured: %', p_key using errcode = 'P0002'; end if;
  return v;
end $$;

-- Post a journal entry. p_lines: [{"account_id"|"account_key", "debit", "credit", "memo"}]
-- Zero-value lines are skipped; if nothing remains, no entry is created.
create or replace function app.post_journal(
  p_org uuid, p_branch uuid, p_date date, p_source_type text, p_source_id uuid, p_memo text, p_lines jsonb,
  p_reverses uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_entry uuid;
  v_line jsonb;
  v_acc uuid;
  v_dr numeric(18,2);
  v_cr numeric(18,2);
  v_count int := 0;
begin
  for v_line in select * from jsonb_array_elements(p_lines) loop
    if coalesce((v_line ->> 'debit')::numeric, 0) <> 0 or coalesce((v_line ->> 'credit')::numeric, 0) <> 0 then
      v_count := v_count + 1;
    end if;
  end loop;
  if v_count = 0 then return null; end if;

  insert into public.journal_entries (org_id, branch_id, entry_number, entry_date, source_type, source_id, memo, posted_by, reverses_entry_id)
  values (p_org, p_branch, app.next_document_number(p_org, 'org', 'journal', 'JE'), p_date, p_source_type, p_source_id, p_memo, auth.uid(), p_reverses)
  returning id into v_entry;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    v_dr := round(coalesce((v_line ->> 'debit')::numeric, 0), 2);
    v_cr := round(coalesce((v_line ->> 'credit')::numeric, 0), 2);
    -- Normalise negative amounts onto the opposite side.
    if v_dr < 0 then v_cr := v_cr - v_dr; v_dr := 0; end if;
    if v_cr < 0 then v_dr := v_dr - v_cr; v_cr := 0; end if;
    if v_dr = v_cr then continue; end if;
    if v_dr > 0 and v_cr > 0 then
      if v_dr > v_cr then v_dr := v_dr - v_cr; v_cr := 0; else v_cr := v_cr - v_dr; v_dr := 0; end if;
    end if;
    v_acc := coalesce((v_line ->> 'account_id')::uuid, app.account_id(p_org, v_line ->> 'account_key'));
    insert into public.journal_lines (entry_id, org_id, branch_id, account_id, debit, credit, memo)
    values (v_entry, p_org, coalesce((v_line ->> 'branch_id')::uuid, p_branch), v_acc, v_dr, v_cr, v_line ->> 'memo');
  end loop;
  return v_entry;
end $$;

-- Reverse every journal entry of a source (used for voids).
create or replace function app.reverse_journal_for_source(p_source_type text, p_source_id uuid, p_memo text)
returns void language plpgsql security definer set search_path = '' as $$
declare e record; v_lines jsonb;
begin
  for e in select * from public.journal_entries where source_type = p_source_type and source_id = p_source_id and reverses_entry_id is null loop
    select jsonb_agg(jsonb_build_object('account_id', l.account_id, 'debit', l.credit, 'credit', l.debit, 'branch_id', l.branch_id, 'memo', l.memo))
      into v_lines from public.journal_lines l where l.entry_id = e.id;
    perform app.post_journal(e.org_id, e.branch_id, current_date, p_source_type || '_void', p_source_id, p_memo, v_lines, e.id);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Payment methods (configurable per organisation)
-- ---------------------------------------------------------------------------
create type public.payment_kind as enum ('cash', 'mobile_money', 'bank_transfer', 'card', 'credit', 'other');

create table public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  code text not null check (code ~ '^[a-z0-9_]{2,30}$'),
  name text not null,
  kind public.payment_kind not null,
  account_id uuid not null references public.accounts (id),
  requires_reference boolean not null default false,
  provider_integration text,  -- NULL = manual recording only. No provider is integrated yet.
  status public.record_status not null default 'active',
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (org_id, code)
);

-- ---------------------------------------------------------------------------
-- Expenses
-- ---------------------------------------------------------------------------
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  branch_id uuid not null references public.branches (id),
  expense_number text not null,
  expense_date date not null,
  account_id uuid not null references public.accounts (id),
  amount numeric(18,2) not null check (amount > 0),
  payment_method_id uuid not null references public.payment_methods (id),
  payee text,
  reference text,
  description text not null,
  attachment_path text,
  status text not null default 'posted' check (status in ('posted', 'voided')),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  voided_by uuid references auth.users (id),
  voided_at timestamptz,
  void_reason text,
  unique (org_id, expense_number)
);
create index expenses_org_date on public.expenses (org_id, expense_date);

create or replace function public.record_expense(
  p_branch uuid, p_expense_date date, p_account uuid, p_amount numeric, p_payment_method uuid,
  p_description text, p_payee text default null, p_reference text default null, p_attachment_path text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid := app.branch_org(p_branch);
  v_id uuid;
  v_pm public.payment_methods%rowtype;
  v_acc public.accounts%rowtype;
begin
  perform app.require_permission(v_org, 'finance.manage_expenses', p_branch);
  if p_amount is null or p_amount <= 0 then raise exception 'invalid_amount' using errcode = '22023'; end if;
  if p_expense_date > current_date then raise exception 'expense_date_in_future' using errcode = '22023'; end if;
  select * into v_acc from public.accounts where id = p_account and org_id = v_org;
  if not found or v_acc.account_type <> 'expense' then raise exception 'invalid_expense_account' using errcode = '22023'; end if;
  select * into v_pm from public.payment_methods where id = p_payment_method and org_id = v_org and status = 'active';
  if not found or v_pm.kind = 'credit' then raise exception 'invalid_payment_method' using errcode = '22023'; end if;

  insert into public.expenses (org_id, branch_id, expense_number, expense_date, account_id, amount, payment_method_id,
                               payee, reference, description, attachment_path, created_by)
  values (v_org, p_branch, app.next_document_number(v_org, 'org', 'expense', 'EXP'), p_expense_date, p_account,
          round(p_amount, 2), p_payment_method, p_payee, p_reference, p_description, p_attachment_path, auth.uid())
  returning id into v_id;

  perform app.post_journal(v_org, p_branch, p_expense_date, 'expense', v_id, 'Expense: ' || p_description,
    jsonb_build_array(
      jsonb_build_object('account_id', p_account, 'debit', round(p_amount, 2)),
      jsonb_build_object('account_id', v_pm.account_id, 'credit', round(p_amount, 2))));
  perform app.audit(v_org, p_branch, 'expense.recorded', 'expenses', v_id::text, p_description);
  return v_id;
end $$;

create or replace function public.void_expense(p_expense uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.expenses%rowtype;
begin
  select * into v from public.expenses where id = p_expense for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform app.require_permission(v.org_id, 'finance.manage_expenses', v.branch_id);
  if v.status <> 'posted' then raise exception 'expense_not_posted' using errcode = 'P0001'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'reason_required' using errcode = '22023'; end if;
  update public.expenses set status = 'voided', voided_by = auth.uid(), voided_at = now(), void_reason = p_reason where id = p_expense;
  perform app.reverse_journal_for_source('expense', p_expense, 'Void expense: ' || p_reason);
  perform app.audit(v.org_id, v.branch_id, 'expense.voided', 'expenses', p_expense::text, p_reason);
end $$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.accounts enable row level security;
alter table public.journal_entries enable row level security;
alter table public.journal_lines enable row level security;
alter table public.payment_methods enable row level security;
alter table public.expenses enable row level security;

create policy accounts_select on public.accounts for select to authenticated using (app.is_org_member(org_id));
create policy accounts_write on public.accounts for insert to authenticated
  with check (app.has_permission(org_id, 'finance.manage_accounts') and system_key is null);
create policy accounts_update on public.accounts for update to authenticated
  using (app.has_permission(org_id, 'finance.manage_accounts'))
  with check (app.has_permission(org_id, 'finance.manage_accounts'));

create policy journal_entries_select on public.journal_entries for select to authenticated
  using (app.has_permission(org_id, 'finance.view') or (branch_id is not null and app.has_permission(org_id, 'finance.view', branch_id)));
create policy journal_lines_select on public.journal_lines for select to authenticated
  using (app.has_permission(org_id, 'finance.view') or (branch_id is not null and app.has_permission(org_id, 'finance.view', branch_id)));

create policy payment_methods_select on public.payment_methods for select to authenticated using (app.is_org_member(org_id));
create policy payment_methods_update on public.payment_methods for update to authenticated
  using (app.has_permission(org_id, 'settings.manage')) with check (app.has_permission(org_id, 'settings.manage'));
create policy payment_methods_insert on public.payment_methods for insert to authenticated
  with check (app.has_permission(org_id, 'settings.manage'));

create policy expenses_select on public.expenses for select to authenticated
  using (app.has_permission(org_id, 'finance.view', branch_id));

create trigger audit_payment_methods after insert or update on public.payment_methods
  for each row execute function app.audit_row_change();
create trigger audit_accounts after insert or update on public.accounts
  for each row execute function app.audit_row_change();
