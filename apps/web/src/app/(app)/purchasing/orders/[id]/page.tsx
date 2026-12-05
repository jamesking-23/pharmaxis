import { recordId } from "@/lib/query";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Pencil, PackageCheck, Printer } from "lucide-react";
import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDate, fmtDateTime, formatMoney, formatNumber } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, DescriptionList } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { PrintButton } from "@/components/print-button";
import { PoActions } from "./po-actions";

export const metadata = { title: "Purchase order" };

export default async function PoPage({ params }: { params: Promise<{ id: string }> }) {
  const id = await recordId(params);
  const ctx = await requirePermission("purchasing.view");
  const supabase = await getServerSupabase();
  const [{ data: po }, { data: grns }] = await Promise.all([
    supabase.from("purchase_orders").select("*, suppliers(name, phone, email, address), branches(name, address), creator:created_by(full_name), approver:approved_by(full_name), purchase_order_lines(id, product_id, qty_ordered, qty_received, unit_cost_estimate, products(name, sku, base_unit))").eq("id", id).maybeSingle(),
    supabase.from("goods_receipts").select("id, grn_number, received_date, status, total_cost").eq("po_id", id).order("created_at"),
  ]);
  if (!po) notFound();
  type L = { id: string; product_id: string; qty_ordered: number; qty_received: number; unit_cost_estimate: number; products: { name: string; sku: string; base_unit: string } };
  const lines = po.purchase_order_lines as unknown as L[];
  const sup = po.suppliers as unknown as { name: string; phone: string | null; email: string | null; address: string | null };
  const n = (x: unknown) => (x as { full_name?: string } | null)?.full_name ?? "—";
  const total = lines.reduce((s, l) => s + l.qty_ordered * Number(l.unit_cost_estimate), 0);
  const canReceive = ["approved", "partially_received"].includes(po.status) && ctx.can("inventory.receive", po.branch_id);
  return (
    <>
      <PageHeader
        title={`Purchase order ${po.po_number}`}
        breadcrumbs={[{ label: "Purchase orders", href: "/purchasing/orders" }, { label: po.po_number }]}
        meta={<StatusBadge status={po.status} />}
        actions={
          <>
            <PrintButton icon={<Printer className="size-4" />} />
            {po.status === "draft" && ctx.can("purchasing.create_po", po.branch_id) && <LinkButton href={`/purchasing/orders/${id}/edit`} icon={<Pencil className="size-4" />}>Edit</LinkButton>}
            <PoActions id={id} status={po.status} canEdit={ctx.can("purchasing.create_po", po.branch_id)} canApprove={ctx.can("purchasing.approve_po", po.branch_id) && (po.created_by !== ctx.user.id || ctx.isOwner)} />
            {canReceive && <LinkButton href={`/purchasing/receipts/new?po=${id}`} variant="primary" icon={<PackageCheck className="size-4" />}>Receive goods</LinkButton>}
          </>
        }
      />
      <Card className="mb-4">
        <CardBody>
          <DescriptionList columns={4} items={[
            { label: "Supplier", value: <Link href={`/purchasing/suppliers/${po.supplier_id}`} className="text-brand-700 hover:underline">{sup.name}</Link> },
            { label: "Deliver to", value: (po.branches as unknown as { name: string }).name },
            { label: "Order date", value: fmtDate(po.order_date) },
            { label: "Expected", value: fmtDate(po.expected_date) },
            { label: "Created by", value: `${n(po.creator)} · ${fmtDateTime(po.created_at, ctx.org.timezone)}` },
            { label: "Approved by", value: po.approved_at ? `${n(po.approver)} · ${fmtDateTime(po.approved_at, ctx.org.timezone)}` : "—" },
            { label: "Decision notes", value: po.decision_notes },
            { label: "Notes", value: po.notes ?? po.cancelled_reason },
          ]} />
        </CardBody>
      </Card>
      <Card className="mb-4">
        <CardHeader title="Lines" />
        <DataTable rows={lines} rowKey={(l) => l.id} columns={[
          { key: "p", header: "Product", cell: (l) => <span><span className="font-medium">{l.products.name}</span><span className="block text-xs text-muted">{l.products.sku}</span></span> },
          { key: "o", header: "Ordered", align: "right", cell: (l) => `${formatNumber(l.qty_ordered)} ${l.products.base_unit}` },
          { key: "r", header: "Received", align: "right", cell: (l) => <span className={l.qty_received < l.qty_ordered && po.status !== "draft" ? "text-warning-700" : "text-success-700"}>{formatNumber(l.qty_received)}</span> },
          { key: "c", header: "Est. cost", align: "right", cell: (l) => formatMoney(l.unit_cost_estimate, ctx.org.currency_code) },
          { key: "t", header: "Line", align: "right", cell: (l) => formatMoney(l.qty_ordered * Number(l.unit_cost_estimate), ctx.org.currency_code) },
        ]} footer={<tr><td colSpan={4} className="text-right font-semibold">Estimated total</td><td className="text-right font-semibold tabular">{formatMoney(total, ctx.org.currency_code)}</td></tr>} />
      </Card>
      {(grns ?? []).length > 0 && (
        <Card>
          <CardHeader title="Goods received against this order" />
          <DataTable rows={grns ?? []} rowKey={(g) => g.id} rowHref={(g) => `/purchasing/receipts/${g.id}`} columns={[
            { key: "n", header: "GRN", cell: (g) => g.grn_number }, { key: "d", header: "Received", cell: (g) => fmtDate(g.received_date) },
            { key: "s", header: "Status", cell: (g) => <StatusBadge status={g.status} /> }, { key: "v", header: "Value", align: "right", cell: (g) => formatMoney(g.total_cost, ctx.org.currency_code) },
          ]} />
        </Card>
      )}
    </>
  );
}
