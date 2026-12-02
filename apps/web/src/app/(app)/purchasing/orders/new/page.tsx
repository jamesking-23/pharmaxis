import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { PurchaseOrderForm, type PoLineState } from "../po-form";

export const metadata = { title: "New purchase order" };

export default async function NewPoPage({ searchParams }: { searchParams: Promise<{ supplier?: string; reorder?: string }> }) {
  const ctx = await requirePermission("purchasing.create_po");
  const sp = await searchParams;
  const { data: suppliers } = await (await getServerSupabase()).from("suppliers").select("id, name").eq("org_id", ctx.org.id).eq("status", "active").order("name");
  const branches = ctx.branches.filter((b) => ctx.can("purchasing.create_po", b.id));
  const branchId = ctx.workingBranch?.id ?? branches[0]?.id ?? "";
  // "Reorder low stock": prefill everything at or below its reorder level, with the most common last supplier.
  let lines: PoLineState[] = [];
  let supplier = sp.supplier ?? "";
  if (sp.reorder === "1" && branchId) {
    const { data: sug } = await (await getServerSupabase()).rpc("reorder_suggestions", { p_org: ctx.org.id, p_branch: branchId });
    const rows = (sug ?? []) as { product_id: string; name: string; sku: string; base_unit: string; suggested_qty: number; supplier_id: string | null }[];
    lines = rows.map((r) => ({ product_id: r.product_id, name: r.name, sku: r.sku, unit: r.base_unit, qty_ordered: r.suggested_qty, unit_cost_estimate: 0 }));
    const counts = new Map<string, number>();
    rows.forEach((r) => r.supplier_id && counts.set(r.supplier_id, (counts.get(r.supplier_id) ?? 0) + 1));
    supplier ||= [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  }
  return (
    <div className="max-w-5xl">
      <PageHeader title={sp.reorder === "1" ? "Reorder low stock" : "New purchase order"} description={sp.reorder === "1" ? `${lines.length} product(s) at or below their reorder level. Adjust quantities, add costs, then save or submit.` : undefined} breadcrumbs={[{ label: "Purchase orders", href: "/purchasing/orders" }, { label: "New" }]} />
      <PurchaseOrderForm id={null} orgId={ctx.org.id} currency={ctx.org.currency_code} branches={branches} suppliers={suppliers ?? []}
        initial={{ branch_id: branchId, supplier_id: supplier, expected_date: "", notes: "", lines }} />
    </div>
  );
}
