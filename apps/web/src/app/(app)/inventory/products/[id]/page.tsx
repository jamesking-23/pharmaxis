import { recordId } from "@/lib/query";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { expiryState } from "@pharmaxis/core";
import { requirePermission, branchScope } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDate, fmtDateTime, formatMoney, formatNumber, today } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, DescriptionList } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { Badge, StatusBadge, humanize } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { LinkTabs } from "@/components/ui/tabs";
import { StatCard } from "@/components/ui/stat-card";
import { ProductActions, UnitsAndBarcodes } from "./client";

export const metadata = { title: "Product" };

const MOVEMENT_LABEL: Record<string, string> = {
  opening_balance: "Opening balance", receipt: "Goods received", sale: "Sale", customer_return: "Customer return (quarantine)",
  adjustment_in: "Adjustment +", adjustment_out: "Adjustment −", transfer_out: "Transfer out", transfer_in: "Transfer in",
  stocktake_gain: "Stocktake gain", stocktake_loss: "Stocktake loss", disposal: "Disposal", purchase_return: "Return to supplier", sale_reversal: "Sale reversal",
};

export default async function ProductPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const id = await recordId(params);
  const { tab = "overview" } = await searchParams;
  const ctx = await requirePermission("inventory.view");
  const supabase = await getServerSupabase();
  const branches = branchScope(ctx);
  const cur = ctx.org.currency_code;
  const t = today(ctx.org.timezone);
  const canCost = ctx.canAnywhere("inventory.view_costs");

  const { data: p } = await supabase
    .from("products")
    .select("id, sku, name, generic_name, kind, active_ingredients, strength, dosage_form, base_unit, pack_size_description, prescription_class, requires_expiry, selling_price, reorder_level, reorder_quantity, initial_batch_number, initial_expiry_date, status, notes, created_at, product_categories(name), product_brands(name), tax_rates(name, rate_pct)")
    .eq("id", id)
    .maybeSingle();
  if (!p) notFound();

  const { data: batches } = await supabase
    .from("batches")
    .select("id, branch_id, batch_number, expiry_date, qty_on_hand, qty_received, status, received_at, source_type, supplier_id, suppliers(name)")
    .eq("product_id", id)
    .in("branch_id", branches)
    .order("expiry_date", { ascending: true, nullsFirst: false });
  const costs = canCost ? (await supabase.from("v_batch_costs").select("batch_id, unit_cost, stock_value").eq("product_id", id)).data ?? [] : [];
  const costBy = new Map(costs.map((c) => [c.batch_id, c]));
  const branchName = new Map(ctx.branches.map((b) => [b.id, b.name]));
  const live = (batches ?? []).filter((b) => b.qty_on_hand > 0);
  const sellable = live.filter((b) => b.status === "available" && (!b.expiry_date || b.expiry_date > t)).reduce((s, b) => s + b.qty_on_hand, 0);
  const restricted = live.filter((b) => b.status !== "available" || (b.expiry_date && b.expiry_date <= t)).reduce((s, b) => s + b.qty_on_hand, 0);
  const value = costs.reduce((s, c) => s + Number(c.stock_value), 0);

  const tabs = [
    { key: "overview", label: "Overview", href: `?tab=overview` },
    { key: "batches", label: "Batches", href: `?tab=batches`, count: live.length },
    { key: "movements", label: "Stock movements", href: `?tab=movements` },
    { key: "purchases", label: "Purchase history", href: `?tab=purchases` },
    { key: "sales", label: "Sales history", href: `?tab=sales` },
    { key: "pricing", label: "Pricing history", href: `?tab=pricing` },
  ];

  return (
    <>
      <PageHeader
        title={p.name}
        breadcrumbs={[{ label: "Inventory", href: "/inventory" }, { label: "Products", href: "/inventory/products" }, { label: p.sku }]}
        meta={
          <>
            <StatusBadge status={p.status} />
            <Badge>{humanize(p.kind)}</Badge>
            {p.prescription_class !== "none" && <Badge tone={p.prescription_class === "controlled" ? "danger" : "warning"}>{humanize(p.prescription_class)}</Badge>}
            <span className="font-mono text-xs text-muted">{p.sku}</span>
          </>
        }
        actions={
          ctx.canAnywhere("products.manage") && (
            <>
              <ProductActions productId={id} active={p.status === "active"} />
              <LinkButton href={`/inventory/products/${id}/edit`} icon={<Pencil className="size-4" />}>Edit</LinkButton>
            </>
          )
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Sellable stock" value={`${formatNumber(sellable)} ${p.base_unit}`} sub={ctx.branch?.name ?? "All branches"} tone={sellable === 0 ? "danger" : p.reorder_level && sellable <= p.reorder_level ? "warning" : "default"} />
        <StatCard label="Restricted / expired" value={formatNumber(restricted)} sub="Not available for sale" tone={restricted ? "warning" : "default"} />
        <StatCard label="Selling price" value={formatMoney(p.selling_price, cur)} sub={`per ${p.base_unit}`} />
        {canCost ? <StatCard label="Stock value (cost)" value={formatMoney(value, cur)} sub={`${live.length} batches with stock`} /> : <StatCard label="Reorder level" value={formatNumber(p.reorder_level)} />}
      </div>
      <LinkTabs tabs={tabs} active={tab} />

      {tab === "overview" && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader title="Product details" />
            <CardBody>
              <DescriptionList
                columns={3}
                items={[
                  { label: "Generic name", value: p.generic_name },
                  { label: "Active ingredients", value: p.active_ingredients },
                  { label: "Strength", value: p.strength },
                  { label: "Dosage form", value: p.dosage_form },
                  { label: "Base unit", value: p.base_unit },
                  { label: "Pack", value: p.pack_size_description },
                  { label: "Category", value: (p.product_categories as { name: string } | null)?.name },
                  { label: "Brand", value: (p.product_brands as { name: string } | null)?.name },
                  { label: "Tax", value: p.tax_rates ? `${(p.tax_rates as { name: string; rate_pct: number }).name} (${(p.tax_rates as { rate_pct: number }).rate_pct}%)` : "None" },
                  { label: "Reorder level / qty", value: `${formatNumber(p.reorder_level)} / ${formatNumber(p.reorder_quantity)}` },
                  { label: "Expiry required", value: p.requires_expiry ? "Yes" : "No" },
                  { label: "Batch number", value: p.initial_batch_number },
                  { label: "Expiry date", value: p.initial_expiry_date ? fmtDate(p.initial_expiry_date) : null },
                  { label: "Created", value: fmtDate(p.created_at, ctx.org.timezone) },
                ]}
              />
              {p.notes && <p className="mt-4 rounded-md bg-cloud p-3 text-sm text-ink-2">{p.notes}</p>}
            </CardBody>
          </Card>
          <UnitsAndBarcodesCard productId={id} baseUnit={p.base_unit} currency={cur} canManage={ctx.canAnywhere("products.manage")} />
        </div>
      )}

      {tab === "batches" && (
        <Card>
          <DataTable
            rows={batches ?? []}
            rowKey={(b) => b.id}
            rowHref={(b) => `/inventory/batches/${b.id}`}
            columns={[
              { key: "batch", header: "Batch", cell: (b) => <span className="font-mono">{b.batch_number}</span> },
              { key: "branch", header: "Branch", cell: (b) => branchName.get(b.branch_id) },
              { key: "expiry", header: "Expiry", cell: (b) => <ExpiryCell date={b.expiry_date} today={t} /> },
              { key: "status", header: "Status", cell: (b) => <StatusBadge status={b.expiry_date && b.expiry_date <= t && b.status === "available" ? "expired" : b.status} /> },
              { key: "source", header: "Source", cell: (b) => humanize(b.source_type) + ((b.suppliers as { name: string } | null)?.name ? ` · ${(b.suppliers as { name: string }).name}` : "") },
              { key: "received", header: "Received", cell: (b) => fmtDate(b.received_at, ctx.org.timezone) },
              { key: "qty", header: "On hand", align: "right", cell: (b) => <span className="font-semibold">{formatNumber(b.qty_on_hand)}</span> },
              ...(canCost ? [{ key: "cost", header: "Unit cost", align: "right" as const, cell: (b: { id: string }) => formatMoney(costBy.get(b.id)?.unit_cost, cur) }] : []),
            ]}
          />
        </Card>
      )}

      {tab === "movements" && <MovementsTab productId={id} branches={branches} tz={ctx.org.timezone} branchName={branchName} />}
      {tab === "purchases" && <PurchasesTab productId={id} tz={ctx.org.timezone} currency={cur} canCost={canCost} />}
      {tab === "sales" && <SalesTab productId={id} branches={branches} tz={ctx.org.timezone} currency={cur} />}
      {tab === "pricing" && <PricingTab productId={id} tz={ctx.org.timezone} currency={cur} />}
    </>
  );
}

function ExpiryCell({ date, today: t }: { date: string | null; today: string }) {
  if (!date) return <span className="text-faint">No expiry</span>;
  const st = expiryState(date, t);
  return <span className={st === "expired" ? "font-semibold text-danger-700" : st === "critical" ? "font-medium text-danger-700" : st === "approaching" ? "text-warning-700" : ""}>{fmtDate(date)}</span>;
}

async function UnitsAndBarcodesCard({ productId, baseUnit, currency, canManage }: { productId: string; baseUnit: string; currency: string; canManage: boolean }) {
  const supabase = await getServerSupabase();
  const [{ data: units }, { data: barcodes }] = await Promise.all([
    supabase.from("product_units").select("id, name, factor, selling_price, status").eq("product_id", productId).order("factor"),
    supabase.from("product_barcodes").select("id, barcode, unit_id").eq("product_id", productId),
  ]);
  return <UnitsAndBarcodes productId={productId} baseUnit={baseUnit} currency={currency} units={units ?? []} barcodes={barcodes ?? []} canManage={canManage} />;
}

async function MovementsTab({ productId, branches, tz, branchName }: { productId: string; branches: string[]; tz: string; branchName: Map<string, string> }) {
  const supabase = await getServerSupabase();
  const { data } = await supabase
    .from("stock_movements")
    .select("id, branch_id, batch_id, movement_type, qty_change, balance_after, reference_type, reason, occurred_at, batches(batch_number)")
    .eq("product_id", productId)
    .in("branch_id", branches)
    .order("id", { ascending: false })
    .limit(200);
  return (
    <Card>
      <CardHeader title="Stock ledger" description="Every change to this product's stock, newest first (last 200). Ledger entries cannot be edited or deleted." />
      <DataTable
        rows={data ?? []}
        rowKey={(m) => String(m.id)}
        columns={[
          { key: "when", header: "When", cell: (m) => fmtDateTime(m.occurred_at, tz) },
          { key: "type", header: "Movement", cell: (m) => MOVEMENT_LABEL[m.movement_type] ?? m.movement_type },
          { key: "batch", header: "Batch", cell: (m) => <a href={`/inventory/batches/${m.batch_id}`} className="font-mono text-brand-700 hover:underline">{(m.batches as { batch_number: string } | null)?.batch_number}</a> },
          { key: "branch", header: "Branch", cell: (m) => branchName.get(m.branch_id) },
          { key: "reason", header: "Reference", cell: (m) => <span className="text-xs text-muted">{m.reason ?? humanize(m.reference_type)}</span> },
          { key: "qty", header: "Change", align: "right", cell: (m) => <span className={m.qty_change > 0 ? "font-semibold text-success-700" : "font-semibold text-danger-700"}>{m.qty_change > 0 ? "+" : ""}{formatNumber(m.qty_change)}</span> },
          { key: "bal", header: "Batch balance", align: "right", cell: (m) => formatNumber(m.balance_after) },
        ]}
      />
    </Card>
  );
}

async function PurchasesTab({ productId, tz, currency, canCost }: { productId: string; tz: string; currency: string; canCost: boolean }) {
  const supabase = await getServerSupabase();
  const { data } = await supabase
    .from("goods_receipt_lines")
    .select("id, batch_number, expiry_date, qty_received, qty_free, unit_cost, goods_receipts!inner(id, grn_number, received_date, status, suppliers(name))")
    .eq("product_id", productId)
    .order("id", { ascending: false })
    .limit(100);
  return (
    <Card>
      <DataTable
        rows={data ?? []}
        rowKey={(r) => r.id}
        rowHref={(r) => `/purchasing/receipts/${(r.goods_receipts as unknown as { id: string }).id}`}
        empty={<CardBody className="text-sm text-muted">No goods received for this product yet.</CardBody>}
        columns={[
          { key: "grn", header: "Receipt", cell: (r) => (r.goods_receipts as unknown as { grn_number: string }).grn_number },
          { key: "date", header: "Date", cell: (r) => fmtDate((r.goods_receipts as unknown as { received_date: string }).received_date, tz) },
          { key: "supplier", header: "Supplier", cell: (r) => (r.goods_receipts as unknown as { suppliers: { name: string } | null }).suppliers?.name },
          { key: "batch", header: "Batch", cell: (r) => <span className="font-mono">{r.batch_number}</span> },
          { key: "expiry", header: "Expiry", cell: (r) => fmtDate(r.expiry_date) },
          { key: "status", header: "Status", cell: (r) => <StatusBadge status={(r.goods_receipts as unknown as { status: string }).status} /> },
          { key: "qty", header: "Qty (+free)", align: "right", cell: (r) => `${formatNumber(r.qty_received)}${r.qty_free ? ` +${r.qty_free}` : ""}` },
          ...(canCost ? [{ key: "cost", header: "Unit cost", align: "right" as const, cell: (r: { unit_cost: number }) => formatMoney(r.unit_cost, currency) }] : []),
        ]}
      />
    </Card>
  );
}

async function SalesTab({ productId, branches, tz, currency }: { productId: string; branches: string[]; tz: string; currency: string }) {
  const supabase = await getServerSupabase();
  const { data } = await supabase
    .from("sale_items")
    .select("id, quantity, unit_name, unit_price, discount_amount, line_total, qty_refunded, sales!inner(id, sale_number, sold_at, status)")
    .eq("product_id", productId)
    .in("branch_id", branches)
    .order("id", { ascending: false })
    .limit(100);
  return (
    <Card>
      <DataTable
        rows={data ?? []}
        rowKey={(r) => r.id}
        rowHref={(r) => `/sales/${(r.sales as unknown as { id: string }).id}`}
        empty={<CardBody className="text-sm text-muted">No sales of this product in scope.</CardBody>}
        columns={[
          { key: "sale", header: "Receipt", cell: (r) => (r.sales as unknown as { sale_number: string }).sale_number },
          { key: "when", header: "When", cell: (r) => fmtDateTime((r.sales as unknown as { sold_at: string }).sold_at, tz) },
          { key: "qty", header: "Qty", align: "right", cell: (r) => `${r.quantity} ${r.unit_name}` },
          { key: "price", header: "Price", align: "right", cell: (r) => formatMoney(r.unit_price, currency) },
          { key: "disc", header: "Discount", align: "right", cell: (r) => (r.discount_amount ? formatMoney(r.discount_amount, currency) : "—") },
          { key: "total", header: "Line total", align: "right", cell: (r) => formatMoney(r.line_total, currency) },
          { key: "refund", header: "Refunded", align: "right", cell: (r) => (r.qty_refunded ? <Badge tone="warning">{r.qty_refunded}</Badge> : "—") },
        ]}
      />
    </Card>
  );
}

async function PricingTab({ productId, tz, currency }: { productId: string; tz: string; currency: string }) {
  const supabase = await getServerSupabase();
  const { data } = await supabase.from("product_price_history").select("id, old_price, new_price, changed_at, profiles:changed_by(full_name)").eq("product_id", productId).order("changed_at", { ascending: false }).limit(100);
  return (
    <Card>
      <DataTable
        rows={data ?? []}
        rowKey={(r) => String(r.id)}
        columns={[
          { key: "when", header: "Changed", cell: (r) => fmtDateTime(r.changed_at, tz) },
          { key: "by", header: "By", cell: (r) => (r.profiles as unknown as { full_name: string } | null)?.full_name || "System" },
          { key: "old", header: "Previous price", align: "right", cell: (r) => (r.old_price == null ? "—" : formatMoney(r.old_price, currency)) },
          { key: "new", header: "New price", align: "right", cell: (r) => <span className="font-semibold">{formatMoney(r.new_price, currency)}</span> },
        ]}
      />
    </Card>
  );
}
