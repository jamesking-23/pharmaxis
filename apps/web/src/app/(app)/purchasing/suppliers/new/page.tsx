import { requirePermission } from "@/lib/session";
import { PageHeader } from "@/components/ui/page-header";
import { SupplierForm } from "../supplier-form";
import { saveSupplier } from "../../actions";

export const metadata = { title: "New supplier" };
export default async function NewSupplierPage() {
  await requirePermission("suppliers.manage");
  return (
    <div className="max-w-3xl">
      <PageHeader title="New supplier" breadcrumbs={[{ label: "Suppliers", href: "/purchasing/suppliers" }, { label: "New" }]} />
      <SupplierForm action={saveSupplier.bind(null, null)} cancelHref="/purchasing/suppliers" />
    </div>
  );
}
