import { requirePermission } from "@/lib/session";
import { PageHeader } from "@/components/ui/page-header";
import { ProductForm } from "../product-form";
import { loadProductFormOptions } from "../product-form-data";
import { saveProduct } from "../../actions";

export const metadata = { title: "New product" };

export default async function NewProductPage() {
  const ctx = await requirePermission("products.manage");
  const opts = await loadProductFormOptions(ctx.org.id);
  return (
    <div className="max-w-5xl">
      <PageHeader title="New product" breadcrumbs={[{ label: "Inventory", href: "/inventory" }, { label: "Products", href: "/inventory/products" }, { label: "New" }]} />
      <ProductForm action={saveProduct.bind(null, null)} {...opts} canSeeCost={ctx.canAnywhere("inventory.view_costs")} currency={ctx.org.currency_code} cancelHref="/inventory/products"
        stockBranches={ctx.branches.filter((b) => b.status === "active" && ctx.can("inventory.receive", b.id)).map((b) => ({ id: b.id, name: b.name }))}
        defaultBranch={ctx.workingBranch?.id} />
    </div>
  );
}
