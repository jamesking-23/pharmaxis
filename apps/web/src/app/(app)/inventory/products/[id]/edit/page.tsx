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
  const [{ data: p }, { data: cost }, opts] = await Promise.all([
    supabase.from("products").select("sku, name, generic_name, kind, category_id, brand_id, tax_rate_id, active_ingredients, strength, dosage_form, base_unit, pack_size_description, prescription_class, requires_expiry, selling_price, reorder_level, reorder_quantity, initial_batch_number, initial_expiry_date, notes").eq("id", id).maybeSingle(),
    supabase.from("v_product_costs").select("default_purchase_price").eq("product_id", id).maybeSingle(),
    loadProductFormOptions(ctx.org.id),
  ]);
  if (!p) notFound();
  return (
    <div className="max-w-5xl">
      <PageHeader title={`Edit ${p.name}`} breadcrumbs={[{ label: "Products", href: "/inventory/products" }, { label: p.name, href: `/inventory/products/${id}` }, { label: "Edit" }]} />
      <ProductForm action={saveProduct.bind(null, id)} initial={{ ...p, default_purchase_price: cost?.default_purchase_price ?? null }} {...opts} canSeeCost={ctx.canAnywhere("inventory.view_costs")} currency={ctx.org.currency_code} cancelHref={`/inventory/products/${id}`} />
    </div>
  );
}
