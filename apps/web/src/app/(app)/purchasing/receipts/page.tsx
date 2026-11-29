import { Plus } from "lucide-react";
import { requireContext, branchScope } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDate, formatMoney } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { AccessDenied, EmptyState } from "@/components/ui/states";

export const metadata = { title: "Goods received" };

export default async function ReceiptsPage() {
  const ctx = await requireContext();
  if (!ctx.canAnywhere("purchasing.view") && !ctx.canAnywhere("inventory.receive")) return <AccessDenied permission="purchasing.view" />;
  const supabase = await getServerSupabase();
  const { data } = await supabase
    .from("goods_receipts")
    .select("id, grn_number, status, received_date, supplier_invoice_number, total_cost, branch_id, suppliers(name), purchase_orders(po_number)")
    .eq("org_id", ctx.org.id)
    .in("branch_id", branchScope(ctx))
    .order("created_at", { ascending: false })
    .limit(200);
  const bn = new Map(ctx.branches.map((b) => [b.id, b.name]));
  const canCost = ctx.canAnywhere("inventory.view_costs") || ctx.canAnywhere("purchasing.view");
  return (
    <>
      <PageHeader
        title="Goods received"
        description="Receiving captures batch numbers, expiry dates and actual costs. Only posted receipts change stock and supplier balances."
        actions={ctx.canAnywhere("inventory.receive") && <LinkButton href="/purchasing/receipts/new" variant="primary" icon={<Plus className="size-4" />}>Receive goods</LinkButton>}
      />
      <Card>
        <DataTable
          rows={data ?? []}
          rowKey={(r) => r.id}
          rowHref={(r) => `/purchasing/receipts/${r.id}`}
          empty={<EmptyState title="No goods received yet" />}
          columns={[
            { key: "no", header: "GRN", cell: (r) => r.grn_number },
            { key: "supplier", header: "Supplier", cell: (r) => (r.suppliers as unknown as { name: string }).name },
            { key: "po", header: "PO", cell: (r) => (r.purchase_orders as unknown as { po_number: string } | null)?.po_number ?? <span className="text-faint">Direct</span> },
            { key: "inv", header: "Supplier invoice", cell: (r) => r.supplier_invoice_number ?? "—" },
            { key: "branch", header: "Branch", cell: (r) => bn.get(r.branch_id) },
            { key: "date", header: "Received", cell: (r) => fmtDate(r.received_date) },
            ...(canCost ? [{ key: "value", header: "Value", align: "right" as const, cell: (r: { total_cost: number }) => formatMoney(r.total_cost, ctx.org.currency_code) }] : []),
            { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
      </Card>
    </>
  );
}
