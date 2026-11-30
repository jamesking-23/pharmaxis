import Link from "next/link";
import { requirePermission, branchScope } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { dateRange, dayRange, fmtDateTime, formatNumber } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable, Pagination } from "@/components/ui/table";
import { DateRangeFilter, FilterBar, SelectFilter } from "@/components/ui/filters";
import { humanize } from "@/components/ui/badge";

export const metadata = { title: "Stock movements" };
const PAGE = 100;
const TYPES = ["opening_balance", "receipt", "sale", "customer_return", "sale_reversal", "adjustment_in", "adjustment_out", "transfer_out", "transfer_in", "stocktake_gain", "stocktake_loss", "disposal", "purchase_return"];

export default async function MovementsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; type?: string; page?: string }> }) {
  const ctx = await requirePermission("inventory.view");
  const sp = await searchParams;
  const { from, to } = dateRange(sp, ctx.org.timezone, 7);
  const page = Math.max(1, Number(sp.page) || 1);
  const supabase = await getServerSupabase();
  let q = supabase
    .from("stock_movements")
    .select("id, branch_id, batch_id, product_id, movement_type, qty_change, balance_after, reason, reference_type, occurred_at, products(name), batches(batch_number), profiles:created_by(full_name)", { count: "exact" })
    .eq("org_id", ctx.org.id)
    .in("branch_id", branchScope(ctx))
    .gte("occurred_at", dayRange(from, to, ctx.org.timezone)[0])
    .lt("occurred_at", dayRange(from, to, ctx.org.timezone)[1])
    .order("id", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1);
  if (sp.type) q = q.eq("movement_type", sp.type as "sale");
  const { data, count } = await q;
  const branchName = new Map(ctx.branches.map((b) => [b.id, b.name]));
  return (
    <>
      <PageHeader title="Stock movement ledger" description="The authoritative, append-only record of every inventory change." />
      <Card>
        <FilterBar>
          <DateRangeFilter from={from} to={to} />
          <SelectFilter param="type" label="Movement type" allLabel="All movement types" options={TYPES.map((t) => ({ value: t, label: humanize(t) }))} />
        </FilterBar>
        <DataTable
          rows={data ?? []}
          rowKey={(m) => String(m.id)}
          columns={[
            { key: "when", header: "When", cell: (m) => fmtDateTime(m.occurred_at, ctx.org.timezone) },
            { key: "product", header: "Product", cell: (m) => <Link href={`/inventory/products/${m.product_id}`} className="font-medium hover:text-brand-700">{(m.products as unknown as { name: string }).name}</Link> },
            { key: "batch", header: "Batch", cell: (m) => <Link href={`/inventory/batches/${m.batch_id}`} className="font-mono text-brand-700 hover:underline">{(m.batches as unknown as { batch_number: string }).batch_number}</Link> },
            { key: "type", header: "Movement", cell: (m) => humanize(m.movement_type) },
            { key: "branch", header: "Branch", cell: (m) => branchName.get(m.branch_id) },
            { key: "by", header: "By", cell: (m) => (m.profiles as unknown as { full_name: string } | null)?.full_name ?? "—" },
            { key: "reason", header: "Note", cell: (m) => <span className="text-xs text-muted">{m.reason}</span> },
            { key: "qty", header: "Change", align: "right", cell: (m) => <span className={m.qty_change > 0 ? "font-semibold text-success-700" : "font-semibold text-danger-700"}>{m.qty_change > 0 ? "+" : ""}{formatNumber(m.qty_change)}</span> },
            { key: "bal", header: "Balance", align: "right", cell: (m) => formatNumber(m.balance_after) },
          ]}
        />
        {(count ?? 0) > PAGE && <Pagination page={page} pageSize={PAGE} total={count ?? 0} baseHref="/inventory/movements" params={{ from, to, type: sp.type }} />}
      </Card>
    </>
  );
}
