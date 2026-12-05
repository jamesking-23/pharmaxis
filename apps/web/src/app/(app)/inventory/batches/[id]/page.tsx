import { recordId } from "@/lib/query";
import { notFound } from "next/navigation";
import Link from "next/link";
import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDate, fmtDateTime, formatMoney, formatNumber, today } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, DescriptionList } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { StatusBadge, humanize } from "@/components/ui/badge";
import { Notice } from "@/components/ui/states";
import { BatchActions } from "./batch-actions";

export const metadata = { title: "Batch" };

export default async function BatchPage({ params }: { params: Promise<{ id: string }> }) {
  const id = await recordId(params);
  const ctx = await requirePermission("inventory.view");
  const supabase = await getServerSupabase();
  const [{ data: b }, { data: cost }, { data: moves }] = await Promise.all([
    supabase.from("batches").select("id, org_id, branch_id, product_id, batch_number, expiry_date, manufacture_date, supplier_id, source_type, source_id, parent_batch_id, received_at, qty_received, qty_on_hand, status, status_reason, created_at, products(name, sku, base_unit), suppliers(name), branches(name)").eq("id", id).maybeSingle(),
    supabase.from("v_batch_costs").select("unit_cost, stock_value").eq("batch_id", id).maybeSingle(),
    supabase.from("stock_movements").select("id, movement_type, qty_change, balance_after, reference_type, reference_id, reason, occurred_at, profiles:created_by(full_name)").eq("batch_id", id).order("id", { ascending: false }).limit(500),
  ]);
  if (!b) notFound();
  const t = today(ctx.org.timezone);
  const product = b.products as unknown as { name: string; sku: string; base_unit: string };
  const expired = !!b.expiry_date && b.expiry_date <= t;
  const shownStatus = expired && b.status === "available" ? "expired" : b.status;
  const sourceHref = b.source_type === "goods_receipt" ? `/purchasing/receipts/${b.source_id}` : b.source_type === "transfer" ? `/inventory/transfers/${b.source_id}` : null;
  const refHref = (type: string, rid: string | null) =>
    !rid ? null : ({ sale: `/sales/${rid}`, refund: null, goods_receipt: `/purchasing/receipts/${rid}`, stock_adjustment: `/inventory/adjustments/${rid}`, stock_transfer: `/inventory/transfers/${rid}`, stocktake: `/inventory/stocktakes/${rid}` } as Record<string, string | null>)[type] ?? null;

  return (
    <>
      <PageHeader
        title={<>Batch <span className="font-mono">{b.batch_number}</span></>}
        breadcrumbs={[{ label: "Inventory", href: "/inventory" }, { label: product.name, href: `/inventory/products/${b.product_id}` }, { label: b.batch_number }]}
        meta={<><StatusBadge status={shownStatus} /><span className="text-xs text-muted">{(b.branches as unknown as { name: string }).name}</span></>}
        actions={
          <BatchActions
            batchId={id}
            productId={b.product_id}
            batchNumber={b.batch_number}
            status={b.status}
            qtyOnHand={b.qty_on_hand}
            canManage={ctx.can("inventory.manage_batches", b.branch_id)}
            canDispose={ctx.can("inventory.dispose", b.branch_id)}
            canRecallAll={ctx.can("inventory.manage_batches", null)}
          />
        }
      />
      {b.status === "quarantined" && b.source_type === "customer_return" && (
        <div className="mb-4"><Notice tone="warning" title="Customer return pending inspection">Inspect the goods, then release them for sale or dispose of them. Returned stock is never resold automatically.</Notice></div>
      )}
      {expired && b.qty_on_hand > 0 && (
        <div className="mb-4"><Notice tone="danger" title="This batch has expired">It is blocked from sale. Record a disposal once the stock is destroyed or returned.</Notice></div>
      )}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Batch details" />
          <CardBody>
            <DescriptionList
              columns={3}
              items={[
                { label: "Product", value: <Link className="text-brand-700 hover:underline" href={`/inventory/products/${b.product_id}`}>{product.name}</Link> },
                { label: "Expiry date", value: <span className={expired ? "font-semibold text-danger-700" : ""}>{b.expiry_date ? fmtDate(b.expiry_date) : "No expiry"}</span> },
                { label: "Manufacture date", value: fmtDate(b.manufacture_date) },
                { label: "Supplier", value: (b.suppliers as unknown as { name: string } | null)?.name },
                { label: "Source", value: sourceHref ? <Link className="text-brand-700 hover:underline" href={sourceHref}>{humanize(b.source_type)}</Link> : humanize(b.source_type) },
                { label: "Received", value: fmtDateTime(b.received_at, ctx.org.timezone) },
                { label: "Quantity received", value: `${formatNumber(b.qty_received)} ${product.base_unit}` },
                { label: "Quantity on hand", value: <span className="font-semibold">{formatNumber(b.qty_on_hand)} {product.base_unit}</span> },
                { label: "Status reason", value: b.status_reason },
                ...(cost ? [{ label: "Unit cost", value: formatMoney(cost.unit_cost, ctx.org.currency_code) }, { label: "Stock value", value: formatMoney(cost.stock_value, ctx.org.currency_code) }] : []),
                ...(b.parent_batch_id ? [{ label: "Derived from", value: <Link className="text-brand-700 hover:underline" href={`/inventory/batches/${b.parent_batch_id}`}>Original batch</Link> }] : []),
              ]}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Traceability" description="Where this batch's stock went" />
          <CardBody>
            <DescriptionList
              columns={1}
              items={["receipt", "sale", "customer_return", "transfer_out", "disposal"].map((type) => ({
                label: humanize(type),
                value: formatNumber(Math.abs((moves ?? []).filter((m) => m.movement_type === type || (type === "receipt" && ["opening_balance", "transfer_in"].includes(m.movement_type))).reduce((s, m) => s + m.qty_change, 0))),
              }))}
            />
          </CardBody>
        </Card>
      </div>
      <Card className="mt-4">
        <CardHeader title="Movement history" description="Append-only ledger for this batch" />
        <DataTable
          rows={moves ?? []}
          rowKey={(m) => String(m.id)}
          columns={[
            { key: "when", header: "When", cell: (m) => fmtDateTime(m.occurred_at, ctx.org.timezone) },
            { key: "type", header: "Movement", cell: (m) => humanize(m.movement_type) },
            { key: "by", header: "By", cell: (m) => (m.profiles as unknown as { full_name: string } | null)?.full_name ?? "—" },
            { key: "ref", header: "Reference", cell: (m) => { const h = refHref(m.reference_type, m.reference_id); return h ? <Link href={h} className="text-brand-700 hover:underline">{m.reason ?? humanize(m.reference_type)}</Link> : <span className="text-muted">{m.reason ?? humanize(m.reference_type)}</span>; } },
            { key: "qty", header: "Change", align: "right", cell: (m) => <span className={m.qty_change > 0 ? "font-semibold text-success-700" : "font-semibold text-danger-700"}>{m.qty_change > 0 ? "+" : ""}{m.qty_change}</span> },
            { key: "bal", header: "Balance", align: "right", cell: (m) => formatNumber(m.balance_after) },
          ]}
        />
      </Card>
    </>
  );
}
