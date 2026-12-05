import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { today } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Notice } from "@/components/ui/states";
import { ReceiptForm, type ReceiptLineState } from "../receipt-form";

export const metadata = { title: "Receive goods" };

export default async function NewReceiptPage({ searchParams }: { searchParams: Promise<{ po?: string }> }) {
  const ctx = await requirePermission("inventory.receive");
  const { po: poId } = await searchParams;
  const supabase = await getServerSupabase();
  const { data: suppliers } = await supabase.from("suppliers").select("id, name").eq("org_id", ctx.org.id).eq("status", "active").order("name");
  const branches = ctx.branches.filter((b) => ctx.can("inventory.receive", b.id));
  const t = today(ctx.org.timezone);
  let initialLines: ReceiptLineState[] = [];
  let po: { id: string; po_number: string; supplier_id: string; branch_id: string; status: string } | null = null;
  if (poId) {
    const { data } = await supabase.from("purchase_orders").select("id, po_number, supplier_id, branch_id, status, purchase_order_lines(id, product_id, qty_ordered, qty_received, unit_cost_estimate, products(name, sku, base_unit, requires_expiry, initial_batch_number, initial_expiry_date))").eq("id", poId).maybeSingle();
    if (data) {
      po = data;
      type L = { id: string; product_id: string; qty_ordered: number; qty_received: number; unit_cost_estimate: number; products: { name: string; sku: string; base_unit: string; requires_expiry: boolean; initial_batch_number: string | null; initial_expiry_date: string | null } };
      initialLines = (data.purchase_order_lines as unknown as L[]).filter((l) => l.qty_received < l.qty_ordered).map((l) => ({
        key: l.id, po_line_id: l.id, product_id: l.product_id, name: l.products.name, sku: l.products.sku, unit: l.products.base_unit, requires_expiry: l.products.requires_expiry,
        // Pre-filled from the batch and expiry recorded on the product (still editable).
        batch_number: l.products.initial_batch_number ?? "", expiry_date: l.products.initial_expiry_date && l.products.initial_expiry_date > t ? l.products.initial_expiry_date : null, qty_received: l.qty_ordered - l.qty_received, qty_free: 0, unit_cost: Number(l.unit_cost_estimate), ordered: l.qty_ordered - l.qty_received,
      }));
    }
  }
  return (
    <div className="max-w-6xl">
      <PageHeader title="Receive goods" breadcrumbs={[{ label: "Goods received", href: "/purchasing/receipts" }, { label: "New" }]} />
      {po && !["approved", "partially_received"].includes(po.status) ? (
        <Notice tone="warning" title="This purchase order cannot be received">It must be approved and not yet fully received.</Notice>
      ) : (
        <ReceiptForm orgId={ctx.org.id} currency={ctx.org.currency_code} branches={branches} suppliers={suppliers ?? []} today={t} poLabel={po?.po_number}
          initial={{ id: null, branch_id: po?.branch_id ?? ctx.workingBranch?.id ?? branches[0]?.id ?? "", supplier_id: po?.supplier_id ?? "", po_id: po?.id ?? null, invoice_number: "", invoice_date: t, received_date: t, notes: "", lines: initialLines }} />
      )}
    </div>
  );
}
