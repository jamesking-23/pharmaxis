import { Plus } from "lucide-react";
import { requirePermission, branchScope } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDate, formatMoney } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { LinkTabs } from "@/components/ui/tabs";
import { EmptyState } from "@/components/ui/states";

export const metadata = { title: "Purchase orders" };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const ctx = await requirePermission("purchasing.view");
  const { status } = await searchParams;
  const supabase = await getServerSupabase();
  let q = supabase
    .from("purchase_orders")
    .select("id, po_number, status, order_date, expected_date, branch_id, suppliers(name), purchase_order_lines(qty_ordered, qty_received, unit_cost_estimate)")
    .eq("org_id", ctx.org.id)
    .in("branch_id", branchScope(ctx))
    .order("created_at", { ascending: false })
    .limit(200);
  if (status === "open") q = q.in("status", ["approved", "partially_received"]);
  else if (status) q = q.eq("status", status as "draft");
  const { data } = await q;
  const bn = new Map(ctx.branches.map((b) => [b.id, b.name]));
  type L = { qty_ordered: number; qty_received: number; unit_cost_estimate: number };
  return (
    <>
      <PageHeader
        title="Purchase orders"
        description="Orders are approved before goods can be received against them. Receiving is recorded separately."
        actions={ctx.canAnywhere("purchasing.create_po") && <><LinkButton href="/purchasing/orders/new?reorder=1">Reorder low stock</LinkButton><LinkButton href="/purchasing/orders/new" variant="primary" icon={<Plus className="size-4" />}>New purchase order</LinkButton></>}
      />
      <LinkTabs active={status ?? "all"} tabs={[
        { key: "all", label: "All", href: "?" }, { key: "draft", label: "Drafts", href: "?status=draft" },
        { key: "pending_approval", label: "Awaiting approval", href: "?status=pending_approval" }, { key: "open", label: "Open (to receive)", href: "?status=open" },
        { key: "received", label: "Received", href: "?status=received" },
      ]} />
      <Card>
        <DataTable
          rows={data ?? []}
          rowKey={(r) => r.id}
          rowHref={(r) => `/purchasing/orders/${r.id}`}
          empty={<EmptyState title="No purchase orders" />}
          columns={[
            { key: "no", header: "PO", cell: (r) => r.po_number },
            { key: "supplier", header: "Supplier", cell: (r) => (r.suppliers as unknown as { name: string }).name },
            { key: "branch", header: "Branch", cell: (r) => bn.get(r.branch_id) },
            { key: "date", header: "Ordered", cell: (r) => fmtDate(r.order_date) },
            { key: "exp", header: "Expected", cell: (r) => fmtDate(r.expected_date) },
            { key: "progress", header: "Received", align: "right", cell: (r) => { const ls = r.purchase_order_lines as unknown as L[]; const o = ls.reduce((s, l) => s + l.qty_ordered, 0); const rc = ls.reduce((s, l) => s + Math.min(l.qty_received, l.qty_ordered), 0); return o ? `${Math.round((rc / o) * 100)}%` : "—"; } },
            { key: "value", header: "Est. value", align: "right", cell: (r) => formatMoney((r.purchase_order_lines as unknown as L[]).reduce((s, l) => s + l.qty_ordered * Number(l.unit_cost_estimate), 0), ctx.org.currency_code) },
            { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
      </Card>
    </>
  );
}
