import { recordId } from "@/lib/query";
import { notFound } from "next/navigation";
import Link from "next/link";
import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDate, fmtDateTime, formatNumber } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, DescriptionList } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/badge";
import { TransferActions, ReceiveForm } from "./client";

export const metadata = { title: "Transfer" };

export default async function TransferPage({ params }: { params: Promise<{ id: string }> }) {
  const id = await recordId(params);
  const ctx = await requirePermission("inventory.view");
  const supabase = await getServerSupabase();
  const { data: t } = await supabase
    .from("stock_transfers")
    .select("*, from:from_branch_id(name), to:to_branch_id(name), creator:created_by(full_name), dispatcher:dispatched_by(full_name), receiver:received_by(full_name), stock_transfer_lines(id, qty_requested, product_id, products(name, base_unit)), stock_transfer_items(id, transfer_line_id, qty_dispatched, qty_received, source_batch_id, destination_batch_id, batches:source_batch_id(batch_number, expiry_date))")
    .eq("id", id)
    .maybeSingle();
  if (!t) notFound();
  type Line = { id: string; qty_requested: number; product_id: string; products: { name: string; base_unit: string } };
  type Item = { id: string; transfer_line_id: string; qty_dispatched: number; qty_received: number | null; source_batch_id: string; destination_batch_id: string | null; batches: { batch_number: string; expiry_date: string | null } };
  const lines = t.stock_transfer_lines as unknown as Line[];
  const items = t.stock_transfer_items as unknown as Item[];
  const productOf = new Map(lines.map((l) => [l.id, l.products]));
  const name = (x: unknown) => (x as { name?: string; full_name?: string } | null)?.name ?? (x as { full_name?: string } | null)?.full_name ?? "—";
  return (
    <>
      <PageHeader
        title={`Transfer ${t.transfer_number}`}
        breadcrumbs={[{ label: "Transfers", href: "/inventory/transfers" }, { label: t.transfer_number }]}
        meta={<StatusBadge status={t.status} />}
        actions={<TransferActions id={id} status={t.status} canDispatch={ctx.can("inventory.transfer", t.from_branch_id)} />}
      />
      <Card className="mb-4">
        <CardBody>
          <DescriptionList columns={4} items={[
            { label: "From", value: name(t.from) }, { label: "To", value: name(t.to) },
            { label: "Created", value: `${name(t.creator)} · ${fmtDateTime(t.created_at, ctx.org.timezone)}` },
            { label: "Dispatched", value: t.dispatched_at ? `${name(t.dispatcher)} · ${fmtDateTime(t.dispatched_at, ctx.org.timezone)}` : "—" },
            { label: "Received", value: t.received_at ? `${name(t.receiver)} · ${fmtDateTime(t.received_at, ctx.org.timezone)}` : "—" },
            { label: "Notes", value: t.notes },
          ]} />
        </CardBody>
      </Card>
      {t.status === "draft" ? (
        <Card>
          <CardHeader title="Requested products" />
          <DataTable rows={lines} rowKey={(l) => l.id} columns={[
            { key: "p", header: "Product", cell: (l) => <Link href={`/inventory/products/${l.product_id}`} className="font-medium hover:text-brand-700">{l.products.name}</Link> },
            { key: "q", header: "Quantity", align: "right", cell: (l) => `${formatNumber(l.qty_requested)} ${l.products.base_unit}` },
          ]} />
        </Card>
      ) : t.status === "in_transit" && ctx.can("inventory.receive", t.to_branch_id) ? (
        <ReceiveForm id={id} items={items.map((i) => ({ id: i.id, product: productOf.get(i.transfer_line_id)?.name ?? "", unit: productOf.get(i.transfer_line_id)?.base_unit ?? "", batch: i.batches.batch_number, expiry: fmtDate(i.batches.expiry_date), qty: i.qty_dispatched }))} />
      ) : (
        <Card>
          <CardHeader title="Dispatched batches" />
          <DataTable rows={items} rowKey={(i) => i.id} columns={[
            { key: "p", header: "Product", cell: (i) => productOf.get(i.transfer_line_id)?.name },
            { key: "b", header: "Batch", cell: (i) => <Link href={`/inventory/batches/${i.source_batch_id}`} className="font-mono text-brand-700 hover:underline">{i.batches.batch_number}</Link> },
            { key: "e", header: "Expiry", cell: (i) => fmtDate(i.batches.expiry_date) },
            { key: "d", header: "Dispatched", align: "right", cell: (i) => formatNumber(i.qty_dispatched) },
            { key: "r", header: "Received", align: "right", cell: (i) => (i.qty_received == null ? "—" : <span className={i.qty_received < i.qty_dispatched ? "font-semibold text-danger-700" : ""}>{formatNumber(i.qty_received)}</span>) },
          ]} />
        </Card>
      )}
    </>
  );
}
