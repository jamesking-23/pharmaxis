import { requirePermission, branchScope } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { ilikeAny } from "@/lib/query";
import { dateRange, dayRange, fmtDateTime, formatMoney } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable, Pagination } from "@/components/ui/table";
import { DateRangeFilter, FilterBar, SearchFilter, SelectFilter } from "@/components/ui/filters";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";

export const metadata = { title: "Sales history" };
const PAGE = 50;

export default async function SalesPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; q?: string; status?: string; origin?: string; page?: string }> }) {
  const ctx = await requirePermission("sales.view");
  const sp = await searchParams;
  const { from, to } = dateRange(sp, ctx.org.timezone, 7);
  const [start, end] = dayRange(from, to, ctx.org.timezone);
  const page = Math.max(1, Number(sp.page) || 1);
  const supabase = await getServerSupabase();
  let q = supabase
    .from("sales")
    .select("id, sale_number, sold_at, total, refunded_total, status, origin, has_sync_conflict, branch_id, customers(full_name), sale_items(line_no, product_name, quantity), payments(method_kind)", { count: "exact" })
    .eq("org_id", ctx.org.id)
    .in("branch_id", branchScope(ctx))
    .gte("sold_at", start)
    .lt("sold_at", end)
    .order("sold_at", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1);
  const s = ilikeAny(["sale_number"], sp.q);
  if (s) q = q.or(s);
  if (sp.status) q = q.eq("status", sp.status as "completed");
  if (sp.origin) q = q.eq("origin", sp.origin);
  const { data, count } = await q;
  const bn = new Map(ctx.branches.map((b) => [b.id, b.name]));
  const cur = ctx.org.currency_code;
  return (
    <>
      <PageHeader title="Sales history" description="Completed sales cannot be edited. Use a refund or reversal to correct a sale." actions={ctx.canAnywhere("sales.create") && <LinkButton href="/pos" variant="primary">Open POS</LinkButton>} />
      <Card>
        <FilterBar>
          <DateRangeFilter from={from} to={to} />
          <SearchFilter placeholder="Receipt number…" className="sm:w-48" />
          <SelectFilter param="status" label="Status" allLabel="All statuses" options={[{ value: "completed", label: "Completed" }, { value: "partially_refunded", label: "Partially refunded" }, { value: "refunded", label: "Refunded" }]} />
          <SelectFilter param="origin" label="Origin" allLabel="Online & offline" options={[{ value: "online", label: "Online" }, { value: "offline", label: "Offline (synced)" }]} />
        </FilterBar>
        <DataTable
          rows={data ?? []}
          rowKey={(r) => r.id}
          rowHref={(r) => `/sales/${r.id}`}
          empty={<EmptyState title="No sales in this period" />}
          columns={[
            { key: "no", header: "Receipt", cell: (r) => <span className="font-mono">{r.sale_number}</span> },
            { key: "when", header: "Date", cell: (r) => fmtDateTime(r.sold_at, ctx.org.timezone) },
            { key: "branch", header: "Branch", cell: (r) => bn.get(r.branch_id) },
            { key: "items", header: "Drugs sold", cell: (r) => <span className="block max-w-xs whitespace-normal">{(r.sale_items as unknown as { line_no: number; product_name: string; quantity: number }[]).sort((x, y) => x.line_no - y.line_no).map((i) => `${i.product_name} × ${Number(i.quantity)}`).join(", ")}</span> },
            { key: "customer", header: "Customer", cell: (r) => (r.customers as unknown as { full_name: string } | null)?.full_name ?? <span className="text-faint">Walk-in</span> },
            { key: "pay", header: "Paid by", cell: (r) => [...new Set((r.payments as { method_kind: string }[]).map((p) => p.method_kind.replace("_", " ")))].join(", ") },
            { key: "flags", header: "", cell: (r) => <span className="flex gap-1">{r.origin === "offline" && <Badge tone="warning">Offline</Badge>}{r.has_sync_conflict && <Badge tone="danger">Conflict</Badge>}</span> },
            { key: "total", header: "Total", align: "right", cell: (r) => <span className="font-semibold">{formatMoney(r.total, cur)}{Number(r.refunded_total) > 0 && <span className="block text-xs font-normal text-warning-700">−{formatMoney(r.refunded_total, cur)}</span>}</span> },
            { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
        {(count ?? 0) > PAGE && <Pagination page={page} pageSize={PAGE} total={count ?? 0} baseHref="/sales" params={{ from, to, q: sp.q, status: sp.status, origin: sp.origin }} />}
      </Card>
    </>
  );
}
