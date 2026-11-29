import { requirePermission, branchScope } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDate, today } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/states";
import { InspectionButton } from "./client";

export const metadata = { title: "Inspections" };

export default async function InspectionsPage() {
  const ctx = await requirePermission("compliance.view");
  const supabase = await getServerSupabase();
  const { data } = await supabase.from("inspection_records").select("*, branches(name), creator:created_by(full_name)").eq("org_id", ctx.org.id).in("branch_id", branchScope(ctx)).order("inspection_date", { ascending: false });
  const branches = ctx.branches.filter((b) => ctx.can("compliance.manage", b.id));
  return (
    <>
      <PageHeader title="Inspection records" description="Regulatory and internal inspections, findings and corrective actions." actions={branches.length > 0 && <InspectionButton branches={branches} defaultBranch={ctx.workingBranch?.id ?? branches[0]!.id} today={today(ctx.org.timezone)} />} />
      <Card>
        <DataTable rows={data ?? []} rowKey={(r) => r.id} empty={<EmptyState title="No inspections recorded" />} columns={[
          { key: "d", header: "Date", cell: (r) => fmtDate(r.inspection_date) },
          { key: "b", header: "Branch", cell: (r) => (r.branches as unknown as { name: string }).name },
          { key: "a", header: "Authority / type", cell: (r) => <span>{r.authority}<span className="block text-xs text-muted">{r.inspection_type} · {r.inspector_names}</span></span> },
          { key: "f", header: "Findings", cell: (r) => <span className="text-xs">{r.findings}</span> },
          { key: "c", header: "Corrective actions", cell: (r) => <span className="text-xs">{r.corrective_actions}{r.follow_up_date ? ` (follow up ${fmtDate(r.follow_up_date)})` : ""}</span> },
          { key: "o", header: "Outcome", cell: (r) => <StatusBadge status={r.outcome} /> },
        ]} />
      </Card>
    </>
  );
}
