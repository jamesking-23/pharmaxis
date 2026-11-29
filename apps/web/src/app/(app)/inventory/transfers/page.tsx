import { Plus } from "lucide-react";
import { requirePermission, branchScope } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDateTime } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";

export const metadata = { title: "Transfers" };

export default async function TransfersPage() {
  const ctx = await requirePermission("inventory.view");
  const supabase = await getServerSupabase();
  const scope = branchScope(ctx);
  const { data } = await supabase
    .from("stock_transfers")
    .select("id, transfer_number, status, from_branch_id, to_branch_id, created_at, dispatched_at, received_at, stock_transfer_lines(id)")
    .eq("org_id", ctx.org.id)
    .or(`from_branch_id.in.(${scope.join(",")}),to_branch_id.in.(${scope.join(",")})`)
    .order("created_at", { ascending: false })
    .limit(200);
  const { data: allBranches } = await supabase.from("branches").select("id, name").eq("org_id", ctx.org.id);
  const bn = new Map((allBranches ?? []).map((b) => [b.id, b.name]));
  return (
    <>
      <PageHeader
        title="Branch transfers"
        description="Stock leaves the sending branch on dispatch and enters the receiving branch on receipt. Shortfalls are recorded."
        actions={ctx.canAnywhere("inventory.transfer") && ctx.branches.length > 0 && <LinkButton href="/inventory/transfers/new" variant="primary" icon={<Plus className="size-4" />}>New transfer</LinkButton>}
      />
      <Card>
        <DataTable
          rows={data ?? []}
          rowKey={(r) => r.id}
          rowHref={(r) => `/inventory/transfers/${r.id}`}
          empty={<EmptyState title="No transfers yet" description="Transfers move stock between your branches with full traceability." />}
          columns={[
            { key: "no", header: "Number", cell: (r) => r.transfer_number },
            { key: "from", header: "From", cell: (r) => bn.get(r.from_branch_id) },
            { key: "to", header: "To", cell: (r) => bn.get(r.to_branch_id) },
            { key: "lines", header: "Products", align: "right", cell: (r) => (r.stock_transfer_lines as unknown[]).length },
            { key: "created", header: "Created", cell: (r) => fmtDateTime(r.created_at, ctx.org.timezone) },
            { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
      </Card>
    </>
  );
}
