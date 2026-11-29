import { Plus } from "lucide-react";
import { requirePermission, branchScope } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDateTime } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { LinkTabs } from "@/components/ui/tabs";
import { EmptyState } from "@/components/ui/states";

export const metadata = { title: "Stock adjustments" };

export default async function AdjustmentsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const ctx = await requirePermission("inventory.view");
  const { status } = await searchParams;
  const supabase = await getServerSupabase();
  let q = supabase
    .from("stock_adjustments")
    .select("id, adjustment_number, status, notes, requested_at, decided_at, branch_id, requester:requested_by(full_name), stock_adjustment_lines(id)")
    .eq("org_id", ctx.org.id)
    .in("branch_id", branchScope(ctx))
    .order("requested_at", { ascending: false })
    .limit(200);
  if (status) q = q.eq("status", status as "pending_approval");
  const { data } = await q;
  const branchName = new Map(ctx.branches.map((b) => [b.id, b.name]));
  return (
    <>
      <PageHeader
        title="Stock adjustments"
        description="Corrections to stock require a reason and, by default, approval by a different authorised user."
        actions={ctx.canAnywhere("inventory.adjust") && <LinkButton href="/inventory/adjustments/new" variant="primary" icon={<Plus className="size-4" />}>New adjustment</LinkButton>}
      />
      <LinkTabs active={status ?? "all"} tabs={[{ key: "all", label: "All", href: "?" }, { key: "pending_approval", label: "Awaiting approval", href: "?status=pending_approval" }, { key: "posted", label: "Posted", href: "?status=posted" }, { key: "rejected", label: "Rejected", href: "?status=rejected" }]} />
      <Card>
        <DataTable
          rows={data ?? []}
          rowKey={(r) => r.id}
          rowHref={(r) => `/inventory/adjustments/${r.id}`}
          empty={<EmptyState title="No adjustments" />}
          columns={[
            { key: "no", header: "Number", cell: (r) => r.adjustment_number },
            { key: "branch", header: "Branch", cell: (r) => branchName.get(r.branch_id) },
            { key: "lines", header: "Lines", align: "right", cell: (r) => (r.stock_adjustment_lines as unknown[]).length },
            { key: "by", header: "Requested by", cell: (r) => (r.requester as unknown as { full_name: string } | null)?.full_name },
            { key: "when", header: "Requested", cell: (r) => fmtDateTime(r.requested_at, ctx.org.timezone) },
            { key: "notes", header: "Notes", cell: (r) => <span className="line-clamp-1 text-xs text-muted">{r.notes}</span> },
            { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
      </Card>
    </>
  );
}
