import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { AdjustmentForm } from "./adjustment-form";

export const metadata = { title: "New adjustment" };

export default async function NewAdjustmentPage() {
  const ctx = await requirePermission("inventory.adjust");
  const supabase = await getServerSupabase();
  const { data: reasons } = await supabase.from("adjustment_reasons").select("code, label, direction").order("label");
  const branches = ctx.branches.filter((b) => ctx.can("inventory.adjust", b.id));
  return (
    <div className="max-w-5xl">
      <PageHeader title="New stock adjustment" breadcrumbs={[{ label: "Adjustments", href: "/inventory/adjustments" }, { label: "New" }]} />
      <AdjustmentForm orgId={ctx.org.id} branches={branches} defaultBranch={ctx.workingBranch?.id ?? branches[0]?.id ?? ""} reasons={reasons ?? []} />
    </div>
  );
}
