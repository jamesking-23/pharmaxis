import Link from "next/link";
import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { dateRange, formatMoney } from "@/lib/format";
import { simpleProfitAndLossRows } from "@pharmaxis/core";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DateRangeFilter } from "@/components/ui/filters";
import { StatCard } from "@/components/ui/stat-card";
import { ErrorState } from "@/components/ui/states";

export const metadata = { title: "Finance" };

export default async function FinancePage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const ctx = await requirePermission("finance.view");
  const sp = await searchParams;
  const { from, to } = dateRange(sp, ctx.org.timezone, 30);
  const supabase = await getServerSupabase();
  const branch = (ctx.branch?.id ?? null) as string;
  const [{ data: pl, error }, { data: dash }] = await Promise.all([
    supabase.rpc("report_profit_and_loss", { p_org: ctx.org.id, p_branch: branch, p_from: from, p_to: to }),
    supabase.rpc("dashboard_summary", { p_org: ctx.org.id, p_branch: branch, p_from: from, p_to: to }),
  ]);
  if (error) return <ErrorState message={error.message} />;
  const cur = ctx.org.currency_code;
  const sum = (section: string) => (pl ?? []).filter((r) => r.section === section).reduce((s, r) => s + Number(r.amount), 0);
  const revenue = sum("1_revenue");
  const cogs = sum("2_cost_of_sales");
  const expenses = sum("3_expenses");
  const gp = revenue - cogs;
  const net = gp - expenses;
  const d = (dash ?? {}) as Record<string, number>;
  return (
    <>
      <PageHeader title="Finance" description={`${ctx.branch?.name ?? "All branches"} · ${from} to ${to} · ${cur} · figures from the double-entry journal`} actions={<DateRangeFilter from={from} to={to} />} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Net revenue" value={formatMoney(revenue, cur)} sub="Sales less returns (excl. tax)" href={`/reports/profit?from=${from}&to=${to}`} />
        <StatCard label="Gross profit" value={formatMoney(gp, cur)} sub={revenue ? `${((gp / revenue) * 100).toFixed(1)}% margin` : undefined} href={`/reports/profit?from=${from}&to=${to}`} />
        <StatCard label="Operating expenses" value={formatMoney(expenses - (pl ?? []).filter((r) => r.section === "3_expenses" && ["5100", "5200", "5300"].includes(r.account_code)).reduce((s, r) => s + Number(r.amount), 0), cur)} href="/finance/expenses" />
        <StatCard label="Net profit (operating)" value={formatMoney(net, cur)} tone={net < 0 ? "danger" : "success"} />
        <StatCard label="Supplier payables" value={formatMoney(d.payables_due, cur)} href="/purchasing/payables" />
        <StatCard label="Customer receivables" value={formatMoney(d.receivables, cur)} href="/finance/receivables" />
        <StatCard label="Inventory at cost" value={formatMoney(d.inventory_value, cur)} href="/reports/valuation" />
        <StatCard label="Refunds in period" value={formatMoney(d.refunds, cur)} href={`/sales?status=refunded&from=${from}&to=${to}`} />
      </div>
      <Card className="mt-5">
        <CardHeader title="Profit and loss" description="What was sold, any losses, and the profit for the period" actions={<Link href={`/reports/profit?from=${from}&to=${to}`} className="text-xs font-medium text-brand-700 hover:underline">Full report</Link>} />
        <CardBody>
          <table className="w-full text-sm">
            <tbody>
              {simpleProfitAndLossRows(pl ?? []).map((r, i, all) => {
                const last = i === all.length - 1;
                return (
                  <tr key={r.item} className={last ? "border-t-2 border-ink" : "border-b border-line/60"}>
                    <td className={`py-2 ${last ? "font-semibold" : ""}`}>{r.item}</td>
                    <td className={`py-2 text-right tabular ${last ? "font-semibold" : ""} ${r.item === "Overall loss" || r.item.startsWith("Loss") ? "text-danger-700" : ""}`}>{formatMoney(r.amount, cur)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-muted">Profit is what was sold less what those goods cost (the actual cost of the batches sold), less any losses and expenses.</p>
        </CardBody>
      </Card>
    </>
  );
}

