import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { PurchaseOrderForm } from "../po-form";

export const metadata = { title: "New purchase order" };

export default async function NewPoPage({ searchParams }: { searchParams: Promise<{ supplier?: string }> }) {
  const ctx = await requirePermission("purchasing.create_po");
  const sp = await searchParams;
  const { data: suppliers } = await (await getServerSupabase()).from("suppliers").select("id, name").eq("org_id", ctx.org.id).eq("status", "active").order("name");
  const branches = ctx.branches.filter((b) => ctx.can("purchasing.create_po", b.id));
  return (
    <div className="max-w-5xl">
      <PageHeader title="New purchase order" breadcrumbs={[{ label: "Purchase orders", href: "/purchasing/orders" }, { label: "New" }]} />
      <PurchaseOrderForm id={null} orgId={ctx.org.id} currency={ctx.org.currency_code} branches={branches} suppliers={suppliers ?? []}
        initial={{ branch_id: ctx.workingBranch?.id ?? branches[0]?.id ?? "", supplier_id: sp.supplier ?? "", expected_date: "", notes: "", lines: [] }} />
    </div>
  );
}
