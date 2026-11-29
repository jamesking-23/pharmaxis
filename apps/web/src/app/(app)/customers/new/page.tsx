import { requirePermission } from "@/lib/session";
import { PageHeader } from "@/components/ui/page-header";
import { CustomerForm } from "../customer-form";
import { saveCustomer } from "../actions";

export const metadata = { title: "New customer" };
export default async function NewCustomerPage() {
  const ctx = await requirePermission("customers.manage");
  return (
    <div className="max-w-3xl">
      <PageHeader title="New customer" breadcrumbs={[{ label: "Customers", href: "/customers" }, { label: "New" }]} />
      <CustomerForm action={saveCustomer.bind(null, null)} cancelHref="/customers" canClinical={ctx.canAnywhere("patients.view")} canCredit={ctx.canAnywhere("sales.credit")} />
    </div>
  );
}
