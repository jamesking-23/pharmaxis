import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { Notice } from "@/components/ui/states";
import { TransferForm } from "./transfer-form";

export const metadata = { title: "New transfer" };

export default async function NewTransferPage() {
  const ctx = await requirePermission("inventory.transfer");
  const supabase = await getServerSupabase();
  const { data: all } = await supabase.from("branches").select("id, name").eq("org_id", ctx.org.id).eq("status", "active").order("name");
  const from = ctx.branches.filter((b) => ctx.can("inventory.transfer", b.id));
  return (
    <div className="max-w-4xl">
      <PageHeader title="New branch transfer" breadcrumbs={[{ label: "Transfers", href: "/inventory/transfers" }, { label: "New" }]} />
      {(all ?? []).length < 2 ? (
        <Notice tone="info" title="You need at least two branches">Create another branch under Branches to transfer stock.</Notice>
      ) : (
        <TransferForm orgId={ctx.org.id} fromBranches={from} allBranches={all ?? []} defaultFrom={ctx.workingBranch?.id ?? from[0]?.id ?? ""} />
      )}
    </div>
  );
}
