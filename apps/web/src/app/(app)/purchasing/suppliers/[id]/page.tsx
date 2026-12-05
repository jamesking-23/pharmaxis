import { recordId } from "@/lib/query";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDate, formatMoney, today } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, DescriptionList } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { StatCard } from "@/components/ui/stat-card";
import { LinkTabs } from "@/components/ui/tabs";
import { PaymentButton, ReturnButton, SupplierStatusButton } from "./client";

export const metadata = { title: "Supplier" };

export default async function SupplierPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const id = await recordId(params);
  const { tab = "invoices" } = await searchParams;
  const ctx = await requirePermission("purchasing.view");
  const supabase = await getServerSupabase();
  const cur = ctx.org.currency_code;
  const [{ data: s }, { data: bal }, { data: invoices }, { data: payments }, { data: receipts }, { data: returns }, { data: methods }] = await Promise.all([
    supabase.from("suppliers").select("*").eq("id", id).maybeSingle(),
    supabase.from("v_supplier_balances").select("*").eq("supplier_id", id).maybeSingle(),
    supabase.from("supplier_invoices").select("id, invoice_number, invoice_date, due_date, amount, amount_paid, amount_credited, status, goods_receipt_id, goods_receipts(grn_number)").eq("supplier_id", id).order("invoice_date", { ascending: false }),
    supabase.from("supplier_payments").select("id, payment_number, payment_date, amount, reference, payment_methods(name), supplier_invoices(invoice_number)").eq("supplier_id", id).order("payment_date", { ascending: false }),
    supabase.from("goods_receipts").select("id, grn_number, received_date, status, total_cost").eq("supplier_id", id).order("received_date", { ascending: false }).limit(100),
    supabase.from("purchase_returns").select("id, return_number, created_at, reason, total_cost").eq("supplier_id", id).order("created_at", { ascending: false }),
    supabase.from("payment_methods").select("id, name, kind").eq("org_id", ctx.org.id).eq("status", "active").neq("kind", "credit").order("sort_order"),
  ]);
  if (!s) notFound();
  const t = today(ctx.org.timezone);
  const open = (invoices ?? []).filter((i) => i.status !== "paid");
  const overdue = open.filter((i) => i.due_date < t).reduce((x, i) => x + Number(i.amount) - Number(i.amount_paid) - Number(i.amount_credited), 0);
  const payBranches = ctx.branches.filter((b) => ctx.can("purchasing.pay_suppliers", b.id));
  return (
    <>
      <PageHeader
        title={s.name}
        breadcrumbs={[{ label: "Suppliers", href: "/purchasing/suppliers" }, { label: s.name }]}
        meta={<StatusBadge status={s.status} />}
        actions={
          <>
            {payBranches.length > 0 && <PaymentButton supplierId={id} branches={payBranches} defaultBranch={ctx.workingBranch?.id ?? payBranches[0]!.id} methods={methods ?? []} invoices={open.map((i) => ({ id: i.id, label: `${i.invoice_number ?? (i.goods_receipts as unknown as { grn_number: string } | null)?.grn_number ?? "Invoice"} · due ${fmtDate(i.due_date)} · ${formatMoney(Number(i.amount) - Number(i.amount_paid) - Number(i.amount_credited), cur)}` }))} today={t} />}
            {ctx.canAnywhere("inventory.receive") && <ReturnButton supplierId={id} orgId={ctx.org.id} branches={ctx.branches.filter((b) => ctx.can("inventory.receive", b.id))} defaultBranch={ctx.workingBranch?.id ?? ""} invoices={open.map((i) => ({ id: i.id, label: i.invoice_number ?? "Invoice" }))} />}
            {ctx.canAnywhere("suppliers.manage") && <SupplierStatusButton id={id} active={s.status === "active"} />}
            {ctx.canAnywhere("suppliers.manage") && <LinkButton href={`/purchasing/suppliers/${id}/edit`} icon={<Pencil className="size-4" />}>Edit</LinkButton>}
          </>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Balance due" value={formatMoney(bal?.balance_due ?? 0, cur)} sub={`${open.length} open invoice(s)`} />
        <StatCard label="Overdue" value={formatMoney(overdue, cur)} tone={overdue > 0 ? "danger" : "default"} />
        <StatCard label="Total purchased" value={formatMoney(bal?.total_invoiced ?? 0, cur)} sub={`${(receipts ?? []).filter((r) => r.status === "posted").length} goods receipts`} />
        <StatCard label="Total paid" value={formatMoney(bal?.total_paid ?? 0, cur)} sub={`Returns credited ${formatMoney(bal?.total_returned ?? 0, cur)}`} />
      </div>
      <Card className="mb-4">
        <CardHeader title="Profile" />
        <CardBody>
          <DescriptionList columns={4} items={[
            { label: "Contact", value: s.contact_person }, { label: "Phone", value: s.phone }, { label: "Email", value: s.email }, { label: "Payment terms", value: `${s.payment_terms_days} days` },
            { label: "TIN", value: s.tax_identification_number }, { label: "Licence", value: s.license_number }, { label: "Address", value: s.address }, { label: "Notes", value: s.notes },
          ]} />
        </CardBody>
      </Card>
      <LinkTabs active={tab} tabs={[
        { key: "invoices", label: "Invoices", href: "?tab=invoices", count: invoices?.length },
        { key: "payments", label: "Payments", href: "?tab=payments", count: payments?.length },
        { key: "receipts", label: "Goods received", href: "?tab=receipts", count: receipts?.length },
        { key: "returns", label: "Returns", href: "?tab=returns", count: returns?.length },
      ]} />
      <Card>
        {tab === "invoices" && (
          <DataTable rows={invoices ?? []} rowKey={(r) => r.id} rowHref={(r) => (r.goods_receipt_id ? `/purchasing/receipts/${r.goods_receipt_id}` : null)} columns={[
            { key: "no", header: "Invoice", cell: (r) => r.invoice_number ?? (r.goods_receipts as unknown as { grn_number: string } | null)?.grn_number ?? "—" },
            { key: "date", header: "Date", cell: (r) => fmtDate(r.invoice_date) },
            { key: "due", header: "Due", cell: (r) => <span className={r.status !== "paid" && r.due_date < t ? "font-medium text-danger-700" : ""}>{fmtDate(r.due_date)}</span> },
            { key: "amt", header: "Amount", align: "right", cell: (r) => formatMoney(r.amount, cur) },
            { key: "paid", header: "Paid / credited", align: "right", cell: (r) => formatMoney(Number(r.amount_paid) + Number(r.amount_credited), cur) },
            { key: "bal", header: "Outstanding", align: "right", cell: (r) => <span className="font-semibold">{formatMoney(Number(r.amount) - Number(r.amount_paid) - Number(r.amount_credited), cur)}</span> },
            { key: "st", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
          ]} />
        )}
        {tab === "payments" && (
          <DataTable rows={payments ?? []} rowKey={(r) => r.id} columns={[
            { key: "no", header: "Payment", cell: (r) => r.payment_number },
            { key: "date", header: "Date", cell: (r) => fmtDate(r.payment_date) },
            { key: "m", header: "Method", cell: (r) => (r.payment_methods as unknown as { name: string }).name },
            { key: "inv", header: "Against", cell: (r) => (r.supplier_invoices as unknown as { invoice_number: string } | null)?.invoice_number ?? "Account" },
            { key: "ref", header: "Reference", cell: (r) => r.reference },
            { key: "amt", header: "Amount", align: "right", cell: (r) => formatMoney(r.amount, cur) },
          ]} />
        )}
        {tab === "receipts" && (
          <DataTable rows={receipts ?? []} rowKey={(r) => r.id} rowHref={(r) => `/purchasing/receipts/${r.id}`} columns={[
            { key: "no", header: "GRN", cell: (r) => r.grn_number },
            { key: "date", header: "Received", cell: (r) => fmtDate(r.received_date) },
            { key: "st", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
            { key: "amt", header: "Value", align: "right", cell: (r) => formatMoney(r.total_cost, cur) },
          ]} />
        )}
        {tab === "returns" && (
          <DataTable rows={returns ?? []} rowKey={(r) => r.id} columns={[
            { key: "no", header: "Return", cell: (r) => r.return_number },
            { key: "date", header: "Date", cell: (r) => fmtDate(r.created_at, ctx.org.timezone) },
            { key: "reason", header: "Reason", cell: (r) => r.reason },
            { key: "amt", header: "Credit", align: "right", cell: (r) => formatMoney(r.total_cost, cur) },
          ]} />
        )}
      </Card>
    </>
  );
}
