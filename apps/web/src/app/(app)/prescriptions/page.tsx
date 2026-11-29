import { Plus } from "lucide-react";
import { requirePermission, branchScope } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDate } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { LinkTabs } from "@/components/ui/tabs";
import { EmptyState } from "@/components/ui/states";

export const metadata = { title: "Prescriptions" };

export default async function PrescriptionsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const ctx = await requirePermission("patients.view");
  const { status } = await searchParams;
  const supabase = await getServerSupabase();
  let q = supabase
    .from("prescriptions")
    .select("id, prescription_number, prescriber_name, prescriber_facility, prescription_date, status, branch_id, customers(full_name), prescription_items(qty_prescribed, qty_dispensed)")
    .eq("org_id", ctx.org.id)
    .in("branch_id", branchScope(ctx))
    .order("created_at", { ascending: false })
    .limit(200);
  if (status) q = q.eq("status", status as "received");
  const { data } = await q;
  return (
    <>
      <PageHeader title="Prescriptions" description="Lifecycle: Received → Verified → Partially dispensed / Dispensed → Closed. Dispensing happens at the POS against a verified prescription." actions={ctx.canAnywhere("prescriptions.manage") && <LinkButton href="/prescriptions/new" variant="primary" icon={<Plus className="size-4" />}>Record prescription</LinkButton>} />
      <LinkTabs active={status ?? "all"} tabs={[
        { key: "all", label: "All", href: "?" }, { key: "received", label: "To verify", href: "?status=received" }, { key: "verified", label: "Ready to dispense", href: "?status=verified" },
        { key: "partially_dispensed", label: "Partially dispensed", href: "?status=partially_dispensed" }, { key: "dispensed", label: "Dispensed", href: "?status=dispensed" },
      ]} />
      <Card>
        <DataTable rows={data ?? []} rowKey={(r) => r.id} rowHref={(r) => `/prescriptions/${r.id}`} empty={<EmptyState title="No prescriptions" />} columns={[
          { key: "n", header: "Number", cell: (r) => r.prescription_number },
          { key: "p", header: "Patient", cell: (r) => (r.customers as unknown as { full_name: string }).full_name },
          { key: "pr", header: "Prescriber", cell: (r) => [r.prescriber_name, r.prescriber_facility].filter(Boolean).join(" · ") },
          { key: "d", header: "Date", cell: (r) => fmtDate(r.prescription_date) },
          { key: "i", header: "Dispensed", align: "right", cell: (r) => { const it = r.prescription_items as { qty_prescribed: number; qty_dispensed: number }[]; return `${it.reduce((s, x) => s + x.qty_dispensed, 0)} / ${it.reduce((s, x) => s + x.qty_prescribed, 0)}`; } },
          { key: "s", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
        ]} />
      </Card>
    </>
  );
}
