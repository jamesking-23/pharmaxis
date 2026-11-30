import Link from "next/link";
import { requireContext, branchScope } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDate, formatMoney, shiftDate, today } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/badge";
import { StatCard } from "@/components/ui/stat-card";
import { AccessDenied, EmptyState } from "@/components/ui/states";

export const metadata = { title: "Payables" };

export default async function PayablesPage() {
  const ctx = await requireContext();
  if (!ctx.canAnywhere("purchasing.view") && !ctx.canAnywhere("finance.view")) return <AccessDenied permission="purchasing.view" />;
  const supabase = await getServerSupabase();
  const { data } = await supabase
    .from("supplier_invoices")
    .select("id, supplier_id, invoice_number, invoice_date, due_date, amount, amount_paid, amount_credited, status, goods_receipt_id, suppliers(name), goods_receipts(grn_number)")
    .eq("org_id", ctx.org.id)
    .in("branch_id", branchScope(ctx))
    .neq("status", "paid")
    .order("due_date");
  const t = today(ctx.org.timezone);
  const rows = (data ?? []).map((r) => ({ ...r, outstanding: Number(r.amount) - Number(r.amount_paid) - Number(r.amount_credited), age: Math.round((Date.parse(t) - Date.parse(r.due_date)) / 86400000) }));
  const bucket = (f: (a: number) => boolean) => rows.filter((r) => f(r.age)).reduce((s, r) => s + r.outstanding, 0);
  const cur = ctx.org.currency_code;
  return (
    <>
      <PageHeader title="Supplier payables" description={`Outstanding supplier invoices as at ${fmtDate(t)} · ${ctx.branch?.name ?? "All branches"}`} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Not yet due" value={formatMoney(bucket((a) => a <= 0), cur)} />
        <StatCard label="1–30 days overdue" value={formatMoney(bucket((a) => a > 0 && a <= 30), cur)} tone="warning" />
        <StatCard label="31–60 days" value={formatMoney(bucket((a) => a > 30 && a <= 60), cur)} tone="warning" />
        <StatCard label="61–90 days" value={formatMoney(bucket((a) => a > 60 && a <= 90), cur)} tone="danger" />
        <StatCard label="Over 90 days" value={formatMoney(bucket((a) => a > 90), cur)} tone="danger" />
      </div>
      <Card>
        <DataTable rows={rows} rowKey={(r) => r.id} empty={<EmptyState title="No outstanding payables" />} columns={[
          { key: "s", header: "Supplier", cell: (r) => <Link href={`/purchasing/suppliers/${r.supplier_id}`} className="font-medium hover:text-brand-700">{(r.suppliers as unknown as { name: string }).name}</Link> },
          { key: "i", header: "Invoice", cell: (r) => r.invoice_number ?? (r.goods_receipts as unknown as { grn_number: string } | null)?.grn_number },
          { key: "d", header: "Invoice date", cell: (r) => fmtDate(r.invoice_date) },
          { key: "due", header: "Due", cell: (r) => <span className={r.age > 0 ? "font-medium text-danger-700" : ""}>{fmtDate(r.due_date)}{r.age > 0 ? ` (${r.age}d overdue)` : ""}</span> },
          { key: "a", header: "Amount", align: "right", cell: (r) => formatMoney(r.amount, cur) },
          { key: "o", header: "Outstanding", align: "right", cell: (r) => <span className="font-semibold">{formatMoney(r.outstanding, cur)}</span> },
          { key: "st", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
        ]} />
      </Card>
      <p className="mt-3 text-xs text-muted">Due dates use each supplier&apos;s payment terms from the invoice date. Next 7 days: {formatMoney(rows.filter((r) => r.due_date > t && r.due_date <= shiftDate(t, 7)).reduce((s, r) => s + r.outstanding, 0), cur)} due.</p>
    </>
  );
}
