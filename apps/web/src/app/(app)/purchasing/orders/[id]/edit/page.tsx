import { recordId } from "@/lib/query";
import { notFound, redirect } from "next/navigation";
import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { PurchaseOrderForm } from "../../po-form";

export const metadata = { title: "Edit purchase order" };

export default async function EditPoPage({ params }: { params: Promise<{ id: string }> }) {
  const id = await recordId(params);
  const ctx = await requirePermission("purchasing.create_po");
  const supabase = await getServerSupabase();
  const [{ data: po }, { data: suppliers }] = await Promise.all([
    supabase.from("purchase_orders").select("id, po_number, status, branch_id, supplier_id, expected_date, notes, purchase_order_lines(product_id, qty_ordered, unit_cost_estimate, products(name, sku, base_unit))").eq("id", id).maybeSingle(),
    supabase.from("suppliers").select("id, name").eq("org_id", ctx.org.id).eq("status", "active").order("name"),
  ]);
  if (!po) notFound();
  if (po.status !== "draft") redirect(`/purchasing/orders/${id}`);
  type L = { product_id: string; qty_ordered: number; unit_cost_estimate: number; products: { name: string; sku: string; base_unit: string } };
  return (
    <div className="max-w-5xl">
      <PageHeader title={`Edit ${po.po_number}`} breadcrumbs={[{ label: "Purchase orders", href: "/purchasing/orders" }, { label: po.po_number, href: `/purchasing/orders/${id}` }, { label: "Edit" }]} />
      <PurchaseOrderForm id={id} orgId={ctx.org.id} currency={ctx.org.currency_code} branches={ctx.branches.filter((b) => ctx.can("purchasing.create_po", b.id))} suppliers={suppliers ?? []}
        initial={{ branch_id: po.branch_id, supplier_id: po.supplier_id, expected_date: po.expected_date ?? "", notes: po.notes ?? "", lines: (po.purchase_order_lines as unknown as L[]).map((l) => ({ product_id: l.product_id, name: l.products.name, sku: l.products.sku, unit: l.products.base_unit, qty_ordered: l.qty_ordered, unit_cost_estimate: Number(l.unit_cost_estimate) })) }} />
    </div>
  );
}
