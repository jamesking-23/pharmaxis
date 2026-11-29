import { requirePermission, branchScope } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDateTime } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/states";
import { StartStocktake } from "./start";

export const metadata = { title: "Stocktakes" };

export default async function StocktakesPage() {
  const ctx = await requirePermission("inventory.view");
  const supabase = await getServerSupabase();
  const [{ data }, { data: cats }] = await Promise.all([
    supabase.from("stocktakes").select("id, stocktake_number, title, status, branch_id, started_at, approved_at, starter:started_by(full_name), stocktake_lines(id)").eq("org_id", ctx.org.id).in("branch_id", branchScope(ctx)).order("started_at", { ascending: false }).limit(100),
    supabase.from("product_categories").select("id, name").eq("org_id", ctx.org.id).order("name"),
  ]);
  const bn = new Map(ctx.branches.map((b) => [b.id, b.name]));
  const branches = ctx.branches.filter((b) => ctx.can("inventory.stocktake", b.id));
  return (
    <>
      <PageHeader
        title="Stocktakes"
        description="Count physical stock by batch. Variances are posted to the ledger only after approval by another authorised user."
        actions={branches.length > 0 && <StartStocktake branches={branches} defaultBranch={ctx.workingBranch?.id ?? branches[0]!.id} categories={cats ?? []} />}
      />
      <Card>
        <DataTable
          rows={data ?? []}
          rowKey={(r) => r.id}
          rowHref={(r) => `/inventory/stocktakes/${r.id}`}
          empty={<EmptyState title="No stocktakes yet" description="Start a full or category stocktake to verify physical stock." />}
          columns={[
            { key: "no", header: "Number", cell: (r) => r.stocktake_number },
            { key: "title", header: "Title", cell: (r) => r.title },
            { key: "branch", header: "Branch", cell: (r) => bn.get(r.branch_id) },
            { key: "lines", header: "Batches", align: "right", cell: (r) => (r.stocktake_lines as unknown[]).length },
            { key: "by", header: "Started by", cell: (r) => (r.starter as unknown as { full_name: string } | null)?.full_name },
            { key: "when", header: "Started", cell: (r) => fmtDateTime(r.started_at, ctx.org.timezone) },
            { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
      </Card>
    </>
  );
}
