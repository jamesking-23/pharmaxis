import { requireContext, branchScope } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDateTime, formatMoney } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/badge";
import { AccessDenied, EmptyState } from "@/components/ui/states";

export const metadata = { title: "Cash sessions" };

export default async function CashSessionsPage() {
  const ctx = await requireContext();
  if (!ctx.canAnywhere("cash.manage_session") && !ctx.canAnywhere("cash.view_all_sessions")) return <AccessDenied permission="cash.manage_session" />;
  const supabase = await getServerSupabase();
  const { data } = await supabase
    .from("cash_sessions")
    .select("id, session_number, status, opened_at, closed_at, opening_float, expected_cash, counted_cash, variance, closing_notes, branch_id, opener:opened_by(full_name), closer:closed_by(full_name)")
    .eq("org_id", ctx.org.id)
    .in("branch_id", branchScope(ctx))
    .order("opened_at", { ascending: false })
    .limit(200);
  const bn = new Map(ctx.branches.map((b) => [b.id, b.name]));
  const cur = ctx.org.currency_code;
  return (
    <>
      <PageHeader title="Cash sessions" description="Each cashier opens a session with a float and closes it with a blind count. Variances are recorded and posted to the journal. Open and close sessions from the POS." />
      <Card>
        <DataTable rows={data ?? []} rowKey={(r) => r.id} empty={<EmptyState title="No cash sessions yet" />} columns={[
          { key: "n", header: "Session", cell: (r) => <span className="font-mono">{r.session_number}</span> },
          { key: "c", header: "Cashier", cell: (r) => (r.opener as unknown as { full_name: string } | null)?.full_name },
          { key: "b", header: "Branch", cell: (r) => bn.get(r.branch_id) },
          { key: "o", header: "Opened", cell: (r) => fmtDateTime(r.opened_at, ctx.org.timezone) },
          { key: "cl", header: "Closed", cell: (r) => (r.closed_at ? fmtDateTime(r.closed_at, ctx.org.timezone) : "—") },
          { key: "f", header: "Float", align: "right", cell: (r) => formatMoney(r.opening_float, cur) },
          { key: "e", header: "Expected", align: "right", cell: (r) => formatMoney(r.expected_cash, cur) },
          { key: "ct", header: "Counted", align: "right", cell: (r) => formatMoney(r.counted_cash, cur) },
          { key: "v", header: "Variance", align: "right", cell: (r) => (r.variance == null ? "—" : <span className={Number(r.variance) === 0 ? "text-success-700" : "font-semibold text-danger-700"}>{formatMoney(r.variance, cur)}</span>) },
          { key: "s", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
        ]} />
      </Card>
    </>
  );
}
