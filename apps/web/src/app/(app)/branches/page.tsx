import { requireContext } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { formatMoney, formatNumber, today, shiftDate } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/badge";
import { BranchButton, BranchStatus } from "./client";

export const metadata = { title: "Branches" };

export default async function BranchesPage() {
  const ctx = await requireContext();
  const supabase = await getServerSupabase();
  const t = today(ctx.org.timezone);
  const [{ data: branches }, { data: dash }] = await Promise.all([
    supabase.from("branches").select("*").eq("org_id", ctx.org.id).order("name"),
    supabase.rpc("dashboard_summary", { p_org: ctx.org.id, p_branch: null as unknown as string, p_from: shiftDate(t, -29), p_to: t }),
  ]);
  const perf = new Map((((dash as { branches?: { branch_id: string; sales: number; transactions: number; items?: number }[] } | null)?.branches) ?? []).map((b) => [b.branch_id, b]));
  const canManage = ctx.can("branches.manage", null);
  return (
    <>
      <PageHeader title="Branches" description="Each branch has its own stock, staff assignments, cash sessions and reports. Switch branch from the top bar." actions={ctx.org.is_owner && <BranchButton />} />
      <Card>
        <DataTable rows={branches ?? []} rowKey={(b) => b.id} columns={[
          { key: "n", header: "Branch", cell: (b) => <span><span className="font-medium">{b.name}</span><span className="block text-xs text-muted">{b.address}</span></span> },
          { key: "c", header: "Code", cell: (b) => <span className="font-mono">{b.code}</span> },
          { key: "l", header: "Licence / superintendent", cell: (b) => <span className="text-xs">{[b.license_number, b.superintendent_name].filter(Boolean).join(" · ") || "—"}</span> },
          { key: "s30", header: "Sales (30 days)", align: "right", cell: (b) => (perf.get(b.id) ? <span>{formatMoney(perf.get(b.id)!.sales, ctx.org.currency_code)}<span className="block text-xs text-muted">{formatNumber(perf.get(b.id)!.items ?? perf.get(b.id)!.transactions)} products sold</span></span> : "—") },
          { key: "st", header: "Status", cell: (b) => <StatusBadge status={b.status} /> },
          ...(canManage ? [{ key: "a", header: "", cell: (b: typeof branches extends (infer U)[] | null ? U : never) => <span className="flex justify-end gap-1"><BranchButton initial={b} /><BranchStatus id={b.id} active={b.status === "active"} /></span> }] : []),
        ]} />
      </Card>
    </>
  );
}
