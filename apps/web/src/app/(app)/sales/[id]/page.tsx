import { recordId } from "@/lib/query";
import { notFound } from "next/navigation";
import Link from "next/link";
import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDateTime, formatMoney, formatNumber } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, DescriptionList } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { Badge, StatusBadge, humanize } from "@/components/ui/badge";
import { Notice } from "@/components/ui/states";
import { RefundButton } from "./refund";

export const metadata = { title: "Sale" };

export default async function SalePage({ params }: { params: Promise<{ id: string }> }) {
  const id = await recordId(params);
  const ctx = await requirePermission("sales.view");
  const supabase = await getServerSupabase();
  const { data: s } = await supabase
    .from("sales")
    .select("*, branches(name), customers(id, full_name, phone), cashier:cashier_id(full_name), devices(name, code), cash_sessions(session_number), sale_items(id, line_no, product_id, product_name, unit_name, quantity, base_qty, unit_price, list_unit_price, price_overridden, discount_amount, tax_amount, line_total, qty_refunded, prescription_item_id), payments(id, method_kind, amount, tendered, change_given, reference, status, verification_source, payment_methods(name)), refunds(id, refund_number, kind, reason, total, created_at, creator:created_by(full_name), payment_methods(name))")
    .eq("id", id)
    .maybeSingle();
  if (!s) notFound();
  const cur = ctx.org.currency_code;
  const canCost = ctx.can("inventory.view_costs", s.branch_id);
  const allocs = canCost ? (await supabase.from("sale_item_allocations").select("sale_item_id, batch_id, batch_number, qty, unit_cost, cost_total, qty_returned").eq("sale_id", id)).data ?? [] : [];
  const { data: conflicts } = await supabase.from("sync_conflicts").select("id, kind, status").eq("sale_id", id);
  type Item = { id: string; line_no: number; product_id: string; product_name: string; unit_name: string; quantity: number; base_qty: number; unit_price: number; list_unit_price: number; price_overridden: boolean; discount_amount: number; tax_amount: number; line_total: number; qty_refunded: number; prescription_item_id: string | null };
  const items = (s.sale_items as unknown as Item[]).sort((a, b) => a.line_no - b.line_no);
  type Pay = { id: string; method_kind: string; amount: number; tendered: number | null; change_given: number; reference: string | null; status: string; verification_source: string; payment_methods: { name: string } };
  const payments = s.payments as unknown as Pay[];
  type Ref = { id: string; refund_number: string; kind: string; reason: string; total: number; created_at: string; creator: { full_name: string } | null; payment_methods: { name: string } };
  const refunds = s.refunds as unknown as Ref[];
  const cost = allocs.reduce((x, a) => x + Number(a.cost_total), 0);
  const { data: methods } = await supabase.from("payment_methods").select("id, name, kind").eq("org_id", ctx.org.id).eq("status", "active").order("sort_order");
  const customer = s.customers as unknown as { id: string; full_name: string; phone: string | null } | null;
  const n = (x: unknown) => (x as { full_name?: string } | null)?.full_name ?? "—";
  return (
    <>
      <PageHeader
        title={<>Sale <span className="font-mono">{s.sale_number}</span></>}
        breadcrumbs={[{ label: "Sales", href: "/sales" }, { label: s.sale_number }]}
        meta={<><StatusBadge status={s.status} />{s.origin === "offline" && <Badge tone="warning">Recorded offline</Badge>}</>}
        actions={s.status !== "refunded" && (ctx.can("sales.refund", s.branch_id) || ctx.can("sales.reverse", s.branch_id)) && (
          <RefundButton saleId={id} currency={cur} canRefund={ctx.can("sales.refund", s.branch_id)} canReverse={ctx.can("sales.reverse", s.branch_id)} methods={(methods ?? []).filter((m) => m.kind !== "credit" || customer)}
            items={items.filter((i) => i.qty_refunded < i.base_qty).map((i) => ({ id: i.id, name: i.product_name, remaining: i.base_qty - i.qty_refunded, unitValue: Number(i.line_total) / i.base_qty }))} />
        )}
      />
      {(conflicts ?? []).length > 0 && <div className="mb-4"><Notice tone="danger" title="This offline sale synced with exceptions">{(conflicts ?? []).map((c) => humanize(c.kind) + ` (${c.status})`).join(", ")} — <Link className="underline" href="/inventory/conflicts">review</Link></Notice></div>}
      <Card className="mb-4">
        <CardBody>
          <DescriptionList columns={4} items={[
            { label: "Date", value: fmtDateTime(s.sold_at, ctx.org.timezone) },
            { label: "Branch", value: (s.branches as unknown as { name: string }).name },
            { label: "Cashier", value: n(s.cashier) },
            { label: "Customer", value: customer ? <Link href={`/customers/${customer.id}`} className="text-brand-700 hover:underline">{customer.full_name}</Link> : "Walk-in" },
            { label: "Cash session", value: (s.cash_sessions as unknown as { session_number: string } | null)?.session_number },
            { label: "Device", value: s.devices ? `${(s.devices as unknown as { name: string; code: string }).name} (${(s.devices as unknown as { code: string }).code})` : "Web" },
            { label: "Synced", value: s.synced_at ? fmtDateTime(s.synced_at, ctx.org.timezone) : s.origin === "online" ? "Online sale" : "—" },
            { label: "Notes", value: s.notes },
          ]} />
        </CardBody>
      </Card>
      <Card className="mb-4">
        <CardHeader title="Items" />
        <DataTable rows={items} rowKey={(i) => i.id} columns={[
          { key: "p", header: "Product", cell: (i) => <span><Link href={`/inventory/products/${i.product_id}`} className="font-medium hover:text-brand-700">{i.product_name}</Link>{i.prescription_item_id && <Badge tone="brand" className="ml-2">Rx dispensed</Badge>}{canCost && <span className="block text-xs text-muted">{allocs.filter((a) => a.sale_item_id === i.id).map((a) => `${a.batch_number ?? "unmatched"} ×${a.qty}`).join(", ")}</span>}</span> },
          { key: "q", header: "Qty", align: "right", cell: (i) => `${formatNumber(i.quantity)} ${i.unit_name}` },
          { key: "pr", header: "Price", align: "right", cell: (i) => <span>{formatMoney(i.unit_price, cur)}{i.price_overridden && <span className="block text-xs text-warning-700">list {formatMoney(i.list_unit_price, cur)}</span>}</span> },
          { key: "d", header: "Discount", align: "right", cell: (i) => (Number(i.discount_amount) ? formatMoney(i.discount_amount, cur) : "—") },
          { key: "t", header: "Total", align: "right", cell: (i) => formatMoney(i.line_total, cur) },
          { key: "r", header: "Refunded", align: "right", cell: (i) => (i.qty_refunded ? <Badge tone="warning">{i.qty_refunded}</Badge> : "—") },
        ]} footer={
          <>
            <tr><td colSpan={4} className="text-right text-muted">Subtotal</td><td className="text-right tabular">{formatMoney(s.subtotal, cur)}</td><td /></tr>
            {Number(s.discount_total) > 0 && <tr><td colSpan={4} className="text-right text-muted">Discounts</td><td className="text-right tabular">−{formatMoney(s.discount_total, cur)}</td><td /></tr>}
            {Number(s.tax_total) > 0 && <tr><td colSpan={4} className="text-right text-muted">Tax included</td><td className="text-right tabular">{formatMoney(s.tax_total, cur)}</td><td /></tr>}
            <tr><td colSpan={4} className="text-right font-semibold">Total</td><td className="text-right font-semibold tabular">{formatMoney(s.total, cur)}</td><td /></tr>
            {canCost && <tr><td colSpan={4} className="text-right text-muted">Cost of goods (batch cost) · gross margin</td><td className="text-right tabular text-muted">{formatMoney(cost, cur)} · {formatMoney(Number(s.total) - Number(s.tax_total) - cost, cur)}</td><td /></tr>}
          </>
        } />
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Payments" description="Manually recorded payments are never marked as provider-verified." />
          <DataTable rows={payments} rowKey={(p) => p.id} columns={[
            { key: "m", header: "Method", cell: (p) => p.payment_methods.name },
            { key: "r", header: "Reference", cell: (p) => p.reference ?? "—" },
            { key: "v", header: "Verification", cell: (p) => <Badge tone={p.verification_source === "provider" ? "success" : "neutral"}>{p.verification_source === "provider" ? "Provider confirmed" : "Recorded by staff"}</Badge> },
            { key: "a", header: "Amount", align: "right", cell: (p) => <span>{formatMoney(p.amount, cur)}{p.change_given > 0 && <span className="block text-xs text-muted">tendered {formatMoney(p.tendered, cur)}, change {formatMoney(p.change_given, cur)}</span>}</span> },
          ]} />
        </Card>
        <Card>
          <CardHeader title="Refunds and reversals" />
          <DataTable rows={refunds} rowKey={(r) => r.id} empty={<CardBody className="text-sm text-muted">None.</CardBody>} columns={[
            { key: "n", header: "Number", cell: (r) => r.refund_number },
            { key: "k", header: "Type", cell: (r) => humanize(r.kind) },
            { key: "w", header: "When / by", cell: (r) => <span>{fmtDateTime(r.created_at, ctx.org.timezone)}<span className="block text-xs text-muted">{r.creator?.full_name}</span></span> },
            { key: "re", header: "Reason", cell: (r) => <span className="text-xs">{r.reason}</span> },
            { key: "a", header: "Amount", align: "right", cell: (r) => <span>{formatMoney(r.total, cur)}<span className="block text-xs text-muted">{r.payment_methods.name}</span></span> },
          ]} />
        </Card>
      </div>
    </>
  );
}
