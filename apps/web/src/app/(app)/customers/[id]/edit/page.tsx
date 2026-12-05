import { recordId } from "@/lib/query";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { CustomerForm } from "../../customer-form";
import { saveCustomer } from "../../actions";

export const metadata = { title: "Edit customer" };
export default async function EditCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const id = await recordId(params);
  const ctx = await requirePermission("customers.manage");
  const { data } = await (await getServerSupabase()).from("customers").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  return (
    <div className="max-w-3xl">
      <PageHeader title={`Edit ${data.full_name}`} breadcrumbs={[{ label: "Customers", href: "/customers" }, { label: data.full_name, href: `/customers/${id}` }, { label: "Edit" }]} />
      <CustomerForm action={saveCustomer.bind(null, id)} initial={data} cancelHref={`/customers/${id}`} canClinical={ctx.canAnywhere("patients.view")} canCredit={ctx.canAnywhere("sales.credit")} />
    </div>
  );
}
