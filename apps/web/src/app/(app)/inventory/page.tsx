import Link from "next/link";
import { Download, Percent, Plus, Upload } from "lucide-react";
import { expiryState } from "@pharmaxis/core";
import { requirePermission, branchScope } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { ilikeAny } from "@/lib/query";
import { fmtDate, formatMoney, formatNumber, today } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable, Pagination } from "@/components/ui/table";
import { FilterBar, SearchFilter, SelectFilter } from "@/components/ui/filters";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { LinkTabs } from "@/components/ui/tabs";

export const metadata = { title: "Inventory" };
const PAGE = 50;

interface Level {
  product_id: string;
  sku: string;
  name: string;
  generic_name: string | null;
  base_unit: string;
  reorder_level: number;
  qty_sellable: number;
  qty_expired: number;
  qty_restricted: number;
  qty_total: number;
  next_expiry: string | null;
  branch_id: string;
}

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ q?: string; view?: string; category?: string; page?: string }> }) {
  const ctx = await requirePermission("inventory.view");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const supabase = await getServerSupabase();
  const branches = branchScope(ctx);
  const t = today(ctx.org.timezone);
  const canCost = ctx.canAnywhere("inventory.view_costs");

  // Aggregate the per-branch view to one row per product across the branch scope.
  let q = supabase.from("v_stock_levels").select("*").eq("org_id", ctx.org.id).in("branch_id", branches);
  const search = ilikeAny(["name", "sku", "generic_name"], sp.q);
  if (search) q = q.or(search);
  if (sp.category) q = q.eq("category_id", sp.category);
  const [{ data: levelRows }, { data: categories }, { data: costRows }, { data: allProducts }] = await Promise.all([
    q.limit(10000),
    supabase.from("product_categories").select("id, name").eq("org_id", ctx.org.id).order("name"),
    canCost ? supabase.from("v_batch_costs").select("product_id, stock_value").eq("org_id", ctx.org.id).in("branch_id", branches).limit(20000) : Promise.resolve({ data: [] as { product_id: string; stock_value: number }[] }),
    sp.view === "out"
      ? supabase.from("products").select("id, sku, name, generic_name, base_unit, reorder_level").eq("org_id", ctx.org.id).eq("status", "active").limit(5000)
      : Promise.resolve({ data: null }),
  ]);

  const byProduct = new Map<string, Level>();
  for (const r of (levelRows ?? []) as Level[]) {
    const cur = byProduct.get(r.product_id);
    if (!cur) byProduct.set(r.product_id, { ...r });
    else {
      cur.qty_sellable += r.qty_sellable;
      cur.qty_expired += r.qty_expired;
      cur.qty_restricted += r.qty_restricted;
      cur.qty_total += r.qty_total;
      if (r.next_expiry && (!cur.next_expiry || r.next_expiry < cur.next_expiry)) cur.next_expiry = r.next_expiry;
    }
  }
  const value = new Map<string, number>();
  for (const c of costRows ?? []) value.set(c.product_id, (value.get(c.product_id) ?? 0) + Number(c.stock_value));

  let rows = [...byProduct.values()];
  if (sp.view === "out" && allProducts) {
    rows = allProducts.filter((p) => (byProduct.get(p.id)?.qty_sellable ?? 0) === 0).map((p) => byProduct.get(p.id) ?? ({ product_id: p.id, sku: p.sku, name: p.name, generic_name: p.generic_name, base_unit: p.base_unit, reorder_level: p.reorder_level, qty_sellable: 0, qty_expired: 0, qty_restricted: 0, qty_total: 0, next_expiry: null, branch_id: "" }));
  }
  if (sp.view === "low") rows = rows.filter((r) => r.reorder_level > 0 && r.qty_sellable <= r.reorder_level);
  if (sp.view === "restricted") rows = rows.filter((r) => r.qty_restricted > 0 || r.qty_expired > 0);
  rows.sort((a, b) => a.name.localeCompare(b.name));
  const total = rows.length;
  const pageRows = rows.slice((page - 1) * PAGE, page * PAGE);
  const totalValue = [...value.values()].reduce((s, v) => s + v, 0);

  const scope = ctx.branch?.name ?? "All branches";
  const tabs = [
    { key: "all", label: "All stock", href: "/inventory" },
    { key: "low", label: "Low stock", href: "/inventory?view=low" },
    { key: "out", label: "Out of stock", href: "/inventory?view=out" },
    { key: "restricted", label: "Expired / restricted", href: "/inventory?view=restricted" },
  ];

  return (
    <>
      <PageHeader
        title="Stock overview"
        description={`${scope} · Sellable quantity excludes expired, quarantined, recalled and damaged batches.`}
        meta={canCost ? <Badge tone="brand">Stock value at cost: {formatMoney(totalValue, ctx.org.currency_code)}</Badge> : null}
        actions={
          <>
            <LinkButton href={`/inventory/export?${new URLSearchParams({ view: sp.view ?? "" })}`} icon={<Download className="size-4" />} prefetch={false}>
              Export CSV
            </LinkButton>
            {ctx.canAnywhere("inventory.receive") && (
              <LinkButton href="/inventory/import" icon={<Upload className="size-4" />}>
                Import
              </LinkButton>
            )}
            {ctx.canAnywhere("products.manage") && (
              <LinkButton href="/inventory/price-variations" icon={<Percent className="size-4" />}>
                Price variations
              </LinkButton>
            )}
            {ctx.canAnywhere("products.manage") && (
              <LinkButton href="/inventory/products/new" variant="primary" icon={<Plus className="size-4" />}>
                New product
              </LinkButton>
            )}
          </>
        }
      />
      <LinkTabs tabs={tabs} active={sp.view ?? "all"} />
      <Card>
        <FilterBar>
          <SearchFilter placeholder="Search name, generic or code…" />
          <SelectFilter param="category" label="Category" allLabel="All categories" options={(categories ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        </FilterBar>
        <DataTable
          rows={pageRows}
          rowKey={(r) => r.product_id}
          rowHref={(r) => `/inventory/products/${r.product_id}`}
          empty={
            <EmptyState
              title={sp.q || sp.view ? "No products match these filters" : "No stock recorded yet"}
              description={sp.q || sp.view ? undefined : "Receive goods from a supplier or import opening stock to get started."}
              action={!sp.q && !sp.view && ctx.canAnywhere("inventory.receive") ? <LinkButton href="/inventory/import?tab=stock" variant="primary">Import opening stock</LinkButton> : undefined}
            />
          }
          columns={[
            { key: "name", header: "Product", cell: (r) => <span>{r.name}<span className="block text-xs font-normal text-muted">{[r.sku, r.generic_name].filter(Boolean).join(" · ")}</span></span> },
            { key: "sellable", header: "Sellable", align: "right", cell: (r) => <span className={r.qty_sellable === 0 ? "font-semibold text-danger-700" : r.reorder_level > 0 && r.qty_sellable <= r.reorder_level ? "font-semibold text-warning-700" : "font-semibold"}>{formatNumber(r.qty_sellable)} <span className="text-xs font-normal text-muted">{r.base_unit}</span></span> },
            { key: "reorder", header: "Reorder at", align: "right", cell: (r) => (r.reorder_level ? formatNumber(r.reorder_level) : <span className="text-faint">—</span>) },
            { key: "restricted", header: "Restricted", align: "right", cell: (r) => (r.qty_restricted ? <Badge tone="warning">{formatNumber(r.qty_restricted)}</Badge> : <span className="text-faint">0</span>) },
            { key: "expired", header: "Expired", align: "right", cell: (r) => (r.qty_expired ? <Badge tone="danger">{formatNumber(r.qty_expired)}</Badge> : <span className="text-faint">0</span>) },
            {
              key: "expiry",
              header: "Next expiry",
              cell: (r) => {
                const st = expiryState(r.next_expiry, t);
                return r.next_expiry ? <span className={st === "critical" ? "font-medium text-danger-700" : st === "approaching" ? "text-warning-700" : ""}>{fmtDate(r.next_expiry)}</span> : <span className="text-faint">—</span>;
              },
            },
            ...(canCost ? [{ key: "value", header: "Value (cost)", align: "right" as const, cell: (r: Level) => formatMoney(value.get(r.product_id) ?? 0, ctx.org.currency_code) }] : []),
          ]}
        />
        {total > PAGE && <Pagination page={page} pageSize={PAGE} total={total} baseHref="/inventory" params={{ q: sp.q, view: sp.view, category: sp.category }} />}
      </Card>
      <p className="mt-3 text-xs text-muted">
        Quantities are central (synchronised) figures. Devices selling offline may hold unsynchronised sales — see <Link href="/settings/devices" className="underline">devices</Link>.
      </p>
    </>
  );
}
