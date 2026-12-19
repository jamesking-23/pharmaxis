import Link from "next/link";
import { redirect } from "next/navigation";
import { PERMISSIONS, type Permission } from "@pharmaxis/core";
import { AlertTriangle, CalendarClock, PackageX, ShieldAlert, Clock } from "lucide-react";
import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { dateRange, fmtDateTime, formatMoney, formatNumber } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DateRangeFilter } from "@/components/ui/filters";
import { EmptyState, ErrorState, Notice } from "@/components/ui/states";
import { StatusBadge, Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { RankedBars, TimeBarChart } from "@/components/charts";
import { HolidayBanner } from "@/components/holiday";

export const metadata = { title: "Dashboard" };

interface Summary {
  sales_count: number;
  /** Products sold (sum of quantities in the unit sold), migration 0037. */
  items_sold?: number;
  gross_sales: number;
  refunds: number;
  discounts: number;
  average_sale: number;
  net_revenue: number | null;
  cogs: number | null;
  gross_profit: number | null;
  inventory_value: number | null;
  payables_due: number | null;
  payables_overdue: number | null;
  receivables: number | null;
  expiring_batches: number;
  expiring_critical: number;
  expired_batches: number;
  quarantined_batches: number;
  low_stock_products: number;
  open_sync_conflicts: number;
  pending_approvals: Record<string, number>;
  payment_mix: { name: string; amount: number; count: number }[];
  daily: { day: string; sales: number; transactions: number; items?: number; gross_profit: number | null }[];
  top_products: { product_id: string; product_name: string; qty: number; revenue: number }[];
  categories: { category: string; revenue: number }[];
  branches: { branch_id: string; name: string; code: string; sales: number; transactions: number; items?: number }[];
  recent_sales: { id: string; sale_number: string; total: number; sold_at: string; status: string; origin: string; cashier: string }[];
  can_view_costs: boolean;
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; denied?: string }> }) {
  const ctx = await requirePermission("dashboard.view");
  if (!ctx.org.onboarding_completed_at && ctx.isOwner) redirect("/onboarding");
  const sp = await searchParams;
  const { from, to } = dateRange(sp, ctx.org.timezone, 30);
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.rpc("dashboard_summary", { p_org: ctx.org.id, p_branch: (ctx.branch?.id ?? null) as string, p_from: from, p_to: to });
  const cur = ctx.org.currency_code;
  const m = (n: number | null | undefined) => formatMoney(n, cur);
  const scope = ctx.branch ? ctx.branch.name : "All branches";

  if (error || !data) {
    return (
      <>
        <PageHeader title="Dashboard" />
        <ErrorState message={error?.message ?? "Dashboard data could not be loaded."} />
      </>
    );
  }
  const s = data as unknown as Summary;
  const margin = s.gross_profit != null && s.net_revenue ? (s.gross_profit / s.net_revenue) * 100 : null;
  const pending = s.pending_approvals;
  const pendingTotal = Object.values(pending).reduce((a, b) => a + b, 0);

  return (
    <>
      <PageHeader
        eyebrow={<span data-festive-eyebrow>{greeting(ctx.org.timezone, ctx.user.fullName)}</span>}
        title="Dashboard"
        description={`${scope} · ${ctx.org.name}`}
        actions={
          <>
            <DateRangeFilter from={from} to={to} />
            {ctx.canAnywhere("sales.create") && (
              <LinkButton href="/pos" variant="primary">
                Open POS
              </LinkButton>
            )}
          </>
        }
      />
      <HolidayBanner firstName={ctx.user.fullName?.trim().split(/\s+/)[0]} />
      {sp.denied && (
        <div className="mb-4">
          <Notice tone="warning" title="Access restricted">
            Your role does not allow: {PERMISSIONS[sp.denied as Permission]?.label.toLowerCase() ?? sp.denied}. Ask the owner or an administrator if you need that page.
          </Notice>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Products sold" value={formatNumber(s.items_sold ?? s.sales_count)} sub={`worth ${m(s.gross_sales)}`} href={`/sales?from=${from}&to=${to}`} />
        {s.can_view_costs ? (
          <StatCard
            label="Gross profit"
            value={m(s.gross_profit)}
            sub={margin != null ? `${margin.toFixed(1)}% margin on ${m(s.net_revenue)} net revenue` : "Revenue net of refunds, less cost of goods"}
            href={`/reports/profit?from=${from}&to=${to}`}
            tone={(s.gross_profit ?? 0) < 0 ? "danger" : "default"}
          />
        ) : (
          <StatCard label="Refunds" value={m(s.refunds)} sub="In the selected period" href={`/sales?status=refunded&from=${from}&to=${to}`} />
        )}
        {s.inventory_value != null ? (
          <StatCard label="Inventory value (at cost)" value={m(s.inventory_value)} sub="Current, all batch statuses" href="/reports/valuation" />
        ) : (
          <StatCard label="Discounts given" value={m(s.discounts)} sub="In the selected period" />
        )}
        {s.payables_due != null ? (
          <StatCard
            label="Supplier payables"
            value={m(s.payables_due)}
            sub={s.payables_overdue ? `${m(s.payables_overdue)} overdue` : "Nothing overdue"}
            tone={s.payables_overdue ? "warning" : "default"}
            href="/purchasing/payables"
          />
        ) : (
          <StatCard label="Low stock products" value={formatNumber(s.low_stock_products)} href="/inventory?view=low" tone={s.low_stock_products ? "warning" : "default"} />
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <AlertTile icon={<PackageX className="size-4" />} label="Expired on hand" value={s.expired_batches} href="/inventory/expiry?view=expired" tone="danger" />
        <AlertTile icon={<CalendarClock className="size-4" />} label="Expiring ≤ 30 days" value={s.expiring_critical} href="/inventory/expiry" tone="warning" sub={`${s.expiring_batches} within alert window`} />
        <AlertTile icon={<AlertTriangle className="size-4" />} label="Low stock" value={s.low_stock_products} href="/inventory?view=low" tone="warning" />
        <AlertTile icon={<ShieldAlert className="size-4" />} label="Quarantined / recalled" value={s.quarantined_batches} href="/inventory?view=restricted" tone="warning" />
        <AlertTile icon={<Clock className="size-4" />} label="Awaiting approval" value={pendingTotal} href="/inventory/adjustments?status=pending_approval" tone="info" sub={pendingTotal ? `${pending.purchase_orders ?? 0} POs · ${pending.stock_adjustments ?? 0} adj. · ${pending.prescriptions ?? 0} Rx` : undefined} />
      </div>

      {s.open_sync_conflicts > 0 && (
        <div className="mt-3">
          <Notice tone="danger" title={`${s.open_sync_conflicts} offline sync conflict${s.open_sync_conflicts === 1 ? "" : "s"} need review`}>
            Sales recorded offline were accepted with exceptions (for example, stock that was sold on two devices).{" "}
            <Link href="/inventory/conflicts" className="font-semibold underline">
              Review conflicts
            </Link>
          </Notice>
        </div>
      )}

      <div className="mt-5 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Sales by day" description={`${scope} · ${cur} · ${from} to ${to}`} />
          <CardBody>{s.sales_count ? <TimeBarChart data={s.daily} dataKey="sales" currency={cur} valueLabel="Sales" /> : <EmptyState title="No sales in this period" />}</CardBody>
        </Card>
        <Card>
          <CardHeader title="Payment methods" description="Share of collected payments (manually recorded)" />
          <CardBody>
            {s.payment_mix.length ? (
              <RankedBars rows={s.payment_mix.map((p) => ({ label: p.name, value: Number(p.amount), sub: `${p.count}×` }))} currency={cur} />
            ) : (
              <EmptyState title="No payments yet" />
            )}
          </CardBody>
        </Card>
      </div>

      {s.can_view_costs && s.sales_count > 0 && (
        <Card className="mt-4">
          <CardHeader title="Gross profit by day" description="Net revenue less cost of goods sold (specific batch cost), from the journal" />
          <CardBody>
            <TimeBarChart data={s.daily} dataKey="gross_profit" currency={cur} valueLabel="Gross profit" height={180} />
          </CardBody>
        </Card>
      )}

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader title="Top products" description="By revenue in the period" />
          <CardBody>
            {s.top_products.length ? (
              <RankedBars rows={s.top_products.map((p) => ({ label: p.product_name, value: Number(p.revenue), sub: `${formatNumber(p.qty)} units` }))} currency={cur} />
            ) : (
              <EmptyState title="No product sales yet" />
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Category performance" />
          <CardBody>{s.categories.length ? <RankedBars rows={s.categories.map((c) => ({ label: c.category, value: Number(c.revenue) }))} currency={cur} /> : <EmptyState title="No category data yet" />}</CardBody>
        </Card>
        {s.branches.length > 1 ? (
          <Card>
            <CardHeader title="Branch performance" />
            <CardBody>
              <RankedBars rows={s.branches.map((b) => ({ label: `${b.name} (${b.code})`, value: Number(b.sales), sub: `${formatNumber(b.items ?? b.transactions)} products sold` }))} currency={cur} />
            </CardBody>
          </Card>
        ) : (
          <Card>
            <CardHeader title="Recent sales" actions={<Link href="/sales" className="text-xs font-medium text-brand-700 hover:underline">View all</Link>} />
            <RecentSales rows={s.recent_sales} currency={cur} tz={ctx.org.timezone} />
          </Card>
        )}
      </div>
      {s.branches.length > 1 && (
        <Card className="mt-4">
          <CardHeader title="Recent sales" actions={<Link href="/sales" className="text-xs font-medium text-brand-700 hover:underline">View all</Link>} />
          <RecentSales rows={s.recent_sales} currency={cur} tz={ctx.org.timezone} />
        </Card>
      )}
    </>
  );
}

function AlertTile({ icon, label, value, href, tone, sub }: { icon: React.ReactNode; label: string; value: number; href: string; tone: "danger" | "warning" | "info"; sub?: string }) {
  const active = value > 0;
  const chip = !active
    ? "bg-success-50 text-success-600 ring-success-600/15"
    : tone === "danger"
      ? "bg-danger-50 text-danger-600 ring-danger-600/20"
      : tone === "warning"
        ? "bg-warning-50 text-warning-700 ring-warning-600/25"
        : "bg-info-50 text-info-600 ring-info-600/20";
  return (
    <Link href={href} className="card group flex items-center gap-3 p-3.5 transition-[border-color,transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-brand-600/30 hover:shadow-pop">
      <span className={`flex size-9 shrink-0 items-center justify-center rounded-full ring-1 ring-inset ${chip}`}>{icon}</span>
      <span className="min-w-0">
        <span className="block truncate text-xs font-semibold text-muted">{label}</span>
        <span className="flex items-baseline gap-2">
          <span className={`text-lg font-bold tabular ${active ? "text-ink" : "text-faint"}`}>{value}</span>
          {active ? sub && <span className="truncate text-2xs text-muted">{sub}</span> : <span className="text-2xs font-semibold text-success-700">All clear</span>}
        </span>
      </span>
    </Link>
  );
}

function RecentSales({ rows, currency, tz }: { rows: Summary["recent_sales"]; currency: string; tz: string }) {
  if (!rows.length) return <EmptyState title="No sales yet" />;
  return (
    <ul className="divide-y divide-line">
      {rows.map((r) => (
        <li key={r.id}>
          <Link href={`/sales/${r.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-cloud/60">
            <span className="min-w-0">
              <span className="block text-sm font-medium">{r.sale_number}</span>
              <span className="block truncate text-xs text-muted">
                {fmtDateTime(r.sold_at, tz)} · {r.cashier}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              {r.origin === "offline" && <Badge tone="warning">Offline</Badge>}
              {r.status !== "completed" && <StatusBadge status={r.status} />}
              <span className="text-sm font-semibold tabular">{formatMoney(r.total, currency)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function greeting(tz: string, name: string) {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: tz }).format(new Date()));
  const part = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  const first = name?.trim().split(/\s+/)[0];
  return first ? `${part}, ${first}` : part;
}
