import { recordId } from "@/lib/query";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { ProductForm } from "../../product-form";
import { loadProductFormOptions } from "../../product-form-data";
import { saveProduct } from "../../../actions";

export const metadata = { title: "Edit product" };

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const id = await recordId(params);
  const ctx = await requirePermission("products.manage");
  const supabase = await getServerSupabase();
  const [{ data: p }, { data: cost }, opts, { data: batches }, { data: packs }, { data: codes }] = await Promise.all([
    supabase.from("products").select("sku, name, generic_name, kind, category_id, brand_id, tax_rate_id, active_ingredients, strength, dosage_form, base_unit, pack_size_description, prescription_class, requires_expiry, selling_price, min_selling_price, reorder_level, reorder_quantity, initial_batch_number, initial_expiry_date, notes").eq("id", id).maybeSingle(),
    supabase.from("v_product_costs").select("default_purchase_price").eq("product_id", id).maybeSingle(),
    loadProductFormOptions(ctx.org.id),
    supabase.from("batches").select("id, branch_id, batch_number, expiry_date, qty_on_hand").eq("product_id", id).gt("qty_on_hand", 0).neq("status", "disposed").order("expiry_date", { ascending: true, nullsFirst: false }).order("received_at"),
    supabase.from("product_units").select("name, factor").eq("product_id", id).gt("factor", 1).order("factor"),
    supabase.from("product_barcodes").select("id, barcode, unit:unit_id(name)").eq("product_id", id).order("created_at"),
  ]);
  if (!p) notFound();
  const branchName = new Map(ctx.branches.map((b) => [b.id, b.name]));
  const stock = {
    unitLabel: /s$/.test(p.base_unit) ? p.base_unit : `${p.base_unit}s`,
    packs: (packs ?? []).map((u) => ({ name: u.name, factor: u.factor })),
    batches: (batches ?? [])
      .filter((b) => branchName.has(b.branch_id) && (ctx.can("inventory.adjust", b.branch_id) || ctx.can("inventory.manage_batches", b.branch_id)))
      .map((b) => ({ id: b.id, branch: branchName.get(b.branch_id)!, batch_number: b.batch_number, expiry_date: b.expiry_date, qty_on_hand: b.qty_on_hand, canAdjust: ctx.can("inventory.adjust", b.branch_id), canEditDetails: ctx.can("inventory.manage_batches", b.branch_id) })),
  };
  const stockBranches = ctx.branches.filter((b) => b.status === "active" && ctx.can("inventory.receive", b.id)).map((b) => ({ id: b.id, name: b.name }));
  return (
    <div className="max-w-5xl">
      <PageHeader title={`Edit ${p.name}`} breadcrumbs={[{ label: "Products", href: "/inventory/products" }, { label: p.name, href: `/inventory/products/${id}` }, { label: "Edit" }]} />
      <ProductForm action={saveProduct.bind(null, id)} initial={{ ...p, default_purchase_price: cost?.default_purchase_price ?? null }} {...opts} canSeeCost={ctx.canAnywhere("inventory.view_costs")} currency={ctx.org.currency_code} cancelHref={`/inventory/products/${id}`}
        stock={stock} stockBranches={stockBranches} defaultBranch={ctx.workingBranch?.id}
        barcodes={(codes ?? []).map((b) => ({ id: b.id, barcode: b.barcode, unit_name: (b.unit as { name: string } | null)?.name ?? null }))} />
    </div>
  );
}
