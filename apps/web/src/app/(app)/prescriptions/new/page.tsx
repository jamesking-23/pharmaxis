import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { today } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { PrescriptionForm } from "./prescription-form";

export const metadata = { title: "Record prescription" };

export default async function NewPrescriptionPage({ searchParams }: { searchParams: Promise<{ customer?: string }> }) {
  const ctx = await requirePermission("prescriptions.manage");
  const { customer } = await searchParams;
  let initialCustomer: { id: string; full_name: string } | null = null;
  if (customer) initialCustomer = (await (await getServerSupabase()).from("customers").select("id, full_name").eq("id", customer).maybeSingle()).data;
  const branches = ctx.branches.filter((b) => ctx.can("prescriptions.manage", b.id));
  return (
    <div className="max-w-5xl">
      <PageHeader title="Record prescription" breadcrumbs={[{ label: "Prescriptions", href: "/prescriptions" }, { label: "New" }]} />
      <PrescriptionForm orgId={ctx.org.id} branches={branches} defaultBranch={ctx.workingBranch?.id ?? branches[0]?.id ?? ""} today={today(ctx.org.timezone)} initialCustomer={initialCustomer} />
    </div>
  );
}
