import { recordId } from "@/lib/query";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Printer } from "lucide-react";
import { requireContext } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDate, fmtDateTime, formatMoney, formatNumber, today } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, DescriptionList } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/badge";
import { PrintButton } from "@/components/print-button";
import { ReceiptForm, type ReceiptLineState } from "../receipt-form";
import { ReceiptActions } from "./receipt-actions";

export const metadata = { title: "Goods receipt" };

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const id = await recordId(params);
  const ctx = await requireContext();
  const supabase = await getServerSupabase();
  const { data: g } = await supabase
    .from("goods_receipts")
    .select("*, suppliers(name), branches(name), purchase_orders(po_number), creator:created_by(full_name), poster:posted_by(full_name), goods_receipt_lines(id, po_line_id, product_id, batch_number, expiry_date, manufacture_date, qty_received, qty_free, unit_cost, discrepancy_note, batch_id, products(name, sku, base_unit, requires_expiry))")
    .eq("id", id)
    .maybeSingle();
  if (!g) notFound();
  type L = { id: string; po_line_id: string | null; product_id: string; batch_number: string; expiry_date: string | null; manufacture_date: string | null; qty_received: number; qty_free: number; unit_cost: number; discrepancy_note: string | null; batch_id: string | null; products: { name: string; sku: string; base_unit: string; requires_expiry: boolean } };
  const lines = g.goods_receipt_lines as unknown as L[];
  const n = (x: unknown) => (x as { full_name?: string } | null)?.full_name ?? "—";
  const cur = ctx.org.currency_code;
  if (g.status === "draft" && ctx.can("inventory.receive", g.branch_id)) {
    const { data: suppliers } = await supabase.from("suppliers").select("id, name").eq("org_id", ctx.org.id).order("name");
    return (
      <div className="max-w-6xl">
        <PageHeader title={`Draft receipt ${g.grn_number}`} breadcrumbs={[{ label: "Goods received", href: "/purchasing/receipts" }, { label: g.grn_number }]} meta={<StatusBadge status="draft" />} actions={<ReceiptActions id={id} />} />
        <ReceiptForm orgId={ctx.org.id} currency={cur} branches={ctx.branches} suppliers={suppliers ?? []} today={today(ctx.org.timezone)} poLabel={(g.purchase_orders as unknown as { po_number: string } | null)?.po_number}
          initial={{ id, branch_id: g.branch_id, supplier_id: g.supplier_id, po_id: g.po_id, invoice_number: g.supplier_invoice_number ?? "", invoice_date: g.supplier_invoice_date ?? "", received_date: g.received_date, notes: g.notes ?? "",
            lines: lines.map((l): ReceiptLineState => ({ key: l.id, po_line_id: l.po_line_id, product_id: l.product_id, name: l.products.name, sku: l.products.sku, unit: l.products.base_unit, requires_expiry: l.products.requires_expiry, batch_number: l.batch_number, expiry_date: l.expiry_date, manufacture_date: l.manufacture_date, qty_received: l.qty_received, qty_free: l.qty_free, unit_cost: Number(l.unit_cost), discrepancy_note: l.discrepancy_note })) }} />
      </div>
    );
  }
  return (
    <>
      <PageHeader title={`Goods receipt ${g.grn_number}`} breadcrumbs={[{ label: "Goods received", href: "/purchasing/receipts" }, { label: g.grn_number }]} meta={<StatusBadge status={g.status} />} actions={<PrintButton icon={<Printer className="size-4" />} />} />
      <Card className="mb-4">
        <CardBody>
          <DescriptionList columns={4} items={[
            { label: "Supplier", value: <Link href={`/purchasing/suppliers/${g.supplier_id}`} className="text-brand-700 hover:underline">{(g.suppliers as unknown as { name: string }).name}</Link> },
            { label: "Branch", value: (g.branches as unknown as { name: string }).name },
            { label: "Purchase order", value: g.po_id ? <Link href={`/purchasing/orders/${g.po_id}`} className="text-brand-700 hover:underline">{(g.purchase_orders as unknown as { po_number: string }).po_number}</Link> : "Direct" },
            { label: "Supplier invoice", value: [g.supplier_invoice_number, g.supplier_invoice_date && fmtDate(g.supplier_invoice_date)].filter(Boolean).join(" · ") || "—" },
            { label: "Received", value: fmtDate(g.received_date) },
            { label: "Recorded by", value: n(g.creator) },
            { label: "Posted", value: g.posted_at ? `${n(g.poster)} · ${fmtDateTime(g.posted_at, ctx.org.timezone)}` : "—" },
            { label: "Total value", value: formatMoney(g.total_cost, cur) },
          ]} />
          {g.notes && <p className="mt-4 rounded-md bg-cloud p-3 text-sm">{g.notes}</p>}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Lines" />
        <DataTable rows={lines} rowKey={(l) => l.id} columns={[
          { key: "p", header: "Product", cell: (l) => <Link href={`/inventory/products/${l.product_id}`} className="font-medium hover:text-brand-700">{l.products.name}</Link> },
          { key: "b", header: "Batch", cell: (l) => (l.batch_id ? <Link href={`/inventory/batches/${l.batch_id}`} className="font-mono text-brand-700 hover:underline">{l.batch_number}</Link> : <span className="font-mono">{l.batch_number}</span>) },
          { key: "e", header: "Expiry", cell: (l) => fmtDate(l.expiry_date) },
          { key: "q", header: "Qty (+free)", align: "right", cell: (l) => `${formatNumber(l.qty_received)}${l.qty_free ? ` +${l.qty_free}` : ""} ${l.products.base_unit}` },
          { key: "c", header: "Unit cost", align: "right", cell: (l) => formatMoney(l.unit_cost, cur) },
          { key: "v", header: "Value", align: "right", cell: (l) => formatMoney(l.qty_received * Number(l.unit_cost), cur) },
          { key: "d", header: "Note", cell: (l) => <span className="text-xs text-muted">{l.discrepancy_note}</span> },
        ]} />
      </Card>
    </>
  );
}
