import { requirePermission, branchScope } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { dateRange, fmtDate, formatMoney, today } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { DateRangeFilter, FilterBar } from "@/components/ui/filters";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/states";
import { ExpenseButton, VoidExpense } from "./client";

export const metadata = { title: "Expenses" };

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const ctx = await requirePermission("finance.view");
  const sp = await searchParams;
  const { from, to } = dateRange(sp, ctx.org.timezone, 30);
  const supabase = await getServerSupabase();
  const [{ data }, { data: accounts }, { data: methods }] = await Promise.all([
    supabase.from("expenses").select("id, expense_number, expense_date, amount, description, payee, reference, status, branch_id, void_reason, accounts(code, name), payment_methods(name), creator:created_by(full_name)").eq("org_id", ctx.org.id).in("branch_id", branchScope(ctx)).gte("expense_date", from).lte("expense_date", to).order("expense_date", { ascending: false }),
    supabase.from("accounts").select("id, code, name").eq("org_id", ctx.org.id).eq("account_type", "expense").eq("is_expense_category", true).eq("status", "active").order("code"),
    supabase.from("payment_methods").select("id, name, kind").eq("org_id", ctx.org.id).eq("status", "active").neq("kind", "credit").order("sort_order"),
  ]);
  const cur = ctx.org.currency_code;
  const total = (data ?? []).filter((e) => e.status === "posted").reduce((s, e) => s + Number(e.amount), 0);
  const branches = ctx.branches.filter((b) => ctx.can("finance.manage_expenses", b.id));
  const bn = new Map(ctx.branches.map((b) => [b.id, b.name]));
  return (
    <>
      <PageHeader title="Expenses" description={`Posted expenses in period: ${formatMoney(total, cur)}`} actions={branches.length > 0 && <ExpenseButton branches={branches} defaultBranch={ctx.workingBranch?.id ?? branches[0]!.id} accounts={accounts ?? []} methods={methods ?? []} today={today(ctx.org.timezone)} />} />
      <Card>
        <FilterBar><DateRangeFilter from={from} to={to} /></FilterBar>
        <DataTable rows={data ?? []} rowKey={(e) => e.id} empty={<EmptyState title="No expenses in this period" />} columns={[
          { key: "n", header: "Number", cell: (e) => e.expense_number },
          { key: "d", header: "Date", cell: (e) => fmtDate(e.expense_date) },
          { key: "c", header: "Category", cell: (e) => (e.accounts as unknown as { name: string }).name },
          { key: "desc", header: "Description", cell: (e) => <span>{e.description}<span className="block text-xs text-muted">{[e.payee, e.reference].filter(Boolean).join(" · ")}{e.void_reason ? ` · Voided: ${e.void_reason}` : ""}</span></span> },
          { key: "b", header: "Branch", cell: (e) => bn.get(e.branch_id) },
          { key: "m", header: "Paid from", cell: (e) => (e.payment_methods as unknown as { name: string }).name },
          { key: "a", header: "Amount", align: "right", cell: (e) => <span className={e.status === "voided" ? "text-faint line-through" : "font-semibold"}>{formatMoney(e.amount, cur)}</span> },
          { key: "s", header: "Status", cell: (e) => (e.status === "posted" && ctx.can("finance.manage_expenses", e.branch_id) ? <VoidExpense id={e.id} /> : <StatusBadge status={e.status} />) },
        ]} />
      </Card>
    </>
  );
}
