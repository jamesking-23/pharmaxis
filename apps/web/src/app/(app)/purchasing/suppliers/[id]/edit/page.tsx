import { recordId } from "@/lib/query";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { SupplierForm } from "../../supplier-form";
import { saveSupplier } from "../../../actions";

export const metadata = { title: "Edit supplier" };
export default async function EditSupplierPage({ params }: { params: Promise<{ id: string }> }) {
  const id = await recordId(params);
  await requirePermission("suppliers.manage");
  const { data } = await (await getServerSupabase()).from("suppliers").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  return (
    <div className="max-w-3xl">
      <PageHeader title={`Edit ${data.name}`} breadcrumbs={[{ label: "Suppliers", href: "/purchasing/suppliers" }, { label: data.name, href: `/purchasing/suppliers/${id}` }, { label: "Edit" }]} />
      <SupplierForm action={saveSupplier.bind(null, id)} initial={data} cancelHref={`/purchasing/suppliers/${id}`} />
    </div>
  );
}
