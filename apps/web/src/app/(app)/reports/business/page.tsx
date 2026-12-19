import { DateInput } from "@/components/ui/date-input";
import Link from "next/link";
import { formatMoney, productsSold, reportHighlights, type BusinessReport } from "@pharmaxis/core";
import { requireContext } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { shiftDate, today } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { AccessDenied, ErrorState } from "@/components/ui/states";
import { ReportExport } from "./export";
import { AutoInfo } from "@/components/ui/info-tip";

export const metadata = { title: "Business report" };

const PERIODS = [["today", "Today"], ["yesterday", "Yesterday"], ["7d", "Last 7 days"], ["30d", "Last 30 days"], ["month", "This month"]] as const;
function range(p: string, t: string): [string, string] {
  if (p === "yesterday") return [shiftDate(t, -1), shiftDate(t, -1)];
  if (p === "7d") return [shiftDate(t, -6), t];
  if (p === "30d") return [shiftDate(t, -29), t];
  if (p === "month") return [`${t.slice(0, 8)}01`, t];
  return [t, t];
}
const n = (v: unknown) => Number(v ?? 0);

function Rows({ head, rows, right = [] }: { head: string[]; rows: (string | number)[][]; right?: number[] }) {
  if (!rows.length) return <p className="px-4 py-3 text-sm text-muted">None</p>;
  return (
    <div className="overflow-x-auto"><table className="w-full text-sm">
      <thead><tr className="border-b border-line text-left text-2xs uppercase tracking-wide text-muted">{head.map((h, i) => <th key={h} className={`px-4 py-2 font-semibold ${right.includes(i) ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i} className="border-b border-line/70 last:border-0">{r.map((c, j) => <td key={j} className={`px-4 py-2 ${right.includes(j) ? "text-right tabular-nums whitespace-nowrap" : ""}`}>{c}</td>)}</tr>)}</tbody>
    </table></div>
  );
}

export default async function BusinessReportPage({ searchParams }: { searchParams: Promise<{ period?: string; from?: string; to?: string }> }) {
  const ctx = await requireContext();
  if (!ctx.canAnywhere("reports.view") && !ctx.canAnywhere("finance.view")) return <AccessDenied permission="reports.view" />;
  const sp = await searchParams;
  const period = sp.period ?? (sp.from ? "custom" : "today");
  const [from, to] = sp.from && sp.to ? [sp.from, sp.to] : range(period, today(ctx.org.timezone));
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.rpc("business_report", { p_org: ctx.org.id, p_branch: (ctx.branch?.id ?? null) as unknown as string, p_from: from, p_to: to });
  if (error) return <ErrorState message={error.message} />;
  const r = data as unknown as BusinessReport;
  const m = (v: unknown) => formatMoney(n(v), r.organisation.currency);
  const maxDay = Math.max(1, ...r.daily.map((d) => n(d.total)));
  return (
    <>
      <PageHeader eyebrow="Reports" title="Business report" description={`${ctx.branch?.name ?? "All branches"} · ${from === to ? from : `${from} to ${to}`}. Everything an owner needs to see when they can't be in the pharmacy.`}
        actions={<ReportExport report={r} />} />
      <div className="no-print mb-4 flex flex-wrap items-center gap-2">
        {PERIODS.map(([k, label]) => <Link key={k} href={`/reports/business?period=${k}`} className={`rounded-full px-3 py-1.5 text-sm font-medium ring-1 ring-inset ${period === k ? "bg-brand-700 text-white ring-brand-700" : "ring-line hover:bg-cloud"}`}>{label}</Link>)}
        <form className="flex items-center gap-1 text-sm" action="/reports/business">
          <DateInput name="from" defaultValue={from} className="w-40" aria-label="From" /><AutoInfo label="Filter: Period" />
          <span className="text-muted">to</span>
          <DateInput name="to" defaultValue={to} className="w-40" aria-label="To" />
          <button className="rounded-md border border-line px-2 py-1 font-medium hover:bg-cloud">Show</button>
        </form>
      </div>
      <Card className="mb-4 bg-ivory"><ul className="list-disc space-y-1 px-8 py-4 text-sm">{reportHighlights(r).map((h, i) => <li key={i}>{h}</li>)}</ul></Card>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Products sold" value={String(productsSold(r.sales))} sub={`worth ${m(r.sales.total)}`} />
        <StatCard label="Net after refunds" value={m(r.net_sales)} sub={`${n(r.refunds.count)} refunds · ${m(r.refunds.total)}`} />
        {r.profit ? <StatCard label="Gross profit" value={m(r.profit.gross_profit)} sub={`${n(r.profit.margin_pct)}% margin · cost ${m(r.profit.cost_of_sales)}`} /> : <StatCard label="Discounts" value={m(r.sales.discounts)} />}
        <StatCard label="Stock value" value={r.stock.value == null ? "—" : m(r.stock.value)} sub={`${n(r.stock.products_in_stock)} in stock · ${n(r.stock.out_of_stock)} out`} />
      </div>
      <Card className="mb-4"><CardHeader title="Products sold by day" description="Bar height is the value sold" />
        <div className="flex h-32 items-end gap-1 px-4 pb-4">{r.daily.map((d) => <div key={d.day} title={`${d.day}: ${productsSold(d)} products sold, ${m(d.total)}`} className="flex-1 rounded-t bg-brand-600/85" style={{ height: `${Math.max(2, (n(d.total) / maxDay) * 100)}%` }} />)}</div>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardHeader title="Top products" /><Rows head={["Product", "Qty", "Revenue", ...(r.includes_costs ? ["Profit"] : [])]} right={[1, 2, 3]} rows={r.top_products.map((p) => [p.name, `${n(p.qty)} ${p.unit}`, m(p.revenue), ...(r.includes_costs ? [m(p.profit)] : [])])} /></Card>
        <Card><CardHeader title="Payments" /><Rows head={["Method", "Count", "Amount"]} right={[1, 2]} rows={r.payments.map((p) => [p.name, n(p.count), m(p.amount)])} /></Card>
        <Card><CardHeader title="Staff" description="Products sold, discounts, price changes and refunds per person" /><Rows head={["Name", "Products sold", "Total", "Discounts", "Overrides", "Refunds"]} right={[1, 2, 3, 4, 5]} rows={r.staff.map((s) => [s.name ?? "—", productsSold(s), m(s.total), m(s.discounts), n(s.price_overrides), n(s.refunds)])} /></Card>
        <Card><CardHeader title="Busiest hours" /><Rows head={["Hour", "Products sold", "Total"]} right={[1, 2]} rows={[...r.hourly].sort((a, b) => n(b.total) - n(a.total)).slice(0, 8).map((h) => [`${String(h.hour).padStart(2, "0")}:00`, productsSold(h), m(h.total)])} /></Card>
        <Card><CardHeader title="Cash tills" description={`Variance ${m(r.cash.total_variance)} · ${n(r.cash.open_now)} open now`} /><Rows head={["Session", "Cashier", "Expected", "Counted", "Variance"]} right={[2, 3, 4]} rows={r.cash.sessions.map((c) => [c.session_number, c.cashier ?? "—", m(c.expected_cash), m(c.counted_cash), m(c.variance)])} /></Card>
        <Card><CardHeader title="In stock but not selling" /><Rows head={["Product", "On hand", ...(r.includes_costs ? ["Value"] : [])]} right={[1, 2]} rows={r.slow_movers.map((p) => [p.name, `${n(p.qty)} ${p.unit}`, ...(r.includes_costs ? [m(p.value)] : [])])} /></Card>
        <Card><CardHeader title="Low stock" actions={<Link href="/purchasing/orders/new?reorder=1" className="text-sm font-medium text-brand-700 hover:underline">Reorder</Link>} /><Rows head={["Product", "On hand", "Reorder at"]} right={[1, 2]} rows={r.stock.low.map((p) => [p.name, `${n(p.qty)} ${p.unit}`, n(p.reorder_level)])} /></Card>
        <Card><CardHeader title="Expiring within 60 days" /><Rows head={["Product", "Batch", "Expiry", "Qty"]} right={[3]} rows={r.stock.expiring.map((b) => [b.name, b.batch_number, b.expiry_date, n(b.qty)])} /></Card>
        {r.stock.expired.length ? <Card><CardHeader title="Expired stock still on the shelf" /><Rows head={["Product", "Batch", "Expired", "Qty"]} right={[3]} rows={r.stock.expired.map((b) => [b.name, b.batch_number, b.expiry_date, n(b.qty)])} /></Card> : null}
        <Card><CardHeader title="Losses & purchasing" /><Rows head={["Measure", "Value"]} right={[1]} rows={[
          ["Disposed units", n(r.shrinkage.disposals)], ["Adjusted out", n(r.shrinkage.adjustments_out)], ["Stocktake losses", n(r.shrinkage.stocktake_losses)],
          ...(r.shrinkage.value == null ? [] : [["Value lost", m(r.shrinkage.value)]]), ["Deliveries received", n(r.purchasing.receipts)], ["Open purchase orders", n(r.purchasing.open_orders)],
          ...(r.purchasing.payables == null ? [] : [["Owed to suppliers", m(r.purchasing.payables)], ["Overdue", m(r.purchasing.payables_overdue)]]), ...(r.expenses == null ? [] : [["Expenses", m(r.expenses)]]),
        ] as (string | number)[][]} /></Card>
      </div>
      <p className="mt-4 text-xs text-muted">Method: completed sales and refunds dated in {r.organisation.timezone} between {r.from} and {r.to}, in {r.organisation.currency}{r.branch ? ` for ${r.branch.name}` : " for all branches"}. {r.includes_costs ? "Gross profit = sales excluding tax, less refunds, less the batch cost of the stock sold (FEFO). " : ""}Stock figures are as of now; expiring = within 60 days.</p>
      <p className="mt-1 text-xs text-muted">Detailed reports: <Link href="/reports" className="underline">all reports</Link>. {r.includes_costs ? "" : "Costs and profit are hidden for your role."}</p>
    </>
  );
}
