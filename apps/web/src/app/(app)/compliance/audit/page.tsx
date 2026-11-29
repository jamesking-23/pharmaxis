import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { dateRange, dayRange, fmtDateTime } from "@/lib/format";
import { ilikeAny } from "@/lib/query";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable, Pagination } from "@/components/ui/table";
import { DateRangeFilter, FilterBar, SearchFilter } from "@/components/ui/filters";
import { EmptyState } from "@/components/ui/states";

export const metadata = { title: "Audit trail" };
const PAGE = 100;

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; q?: string; page?: string }> }) {
  const ctx = await requirePermission("audit.view");
  const sp = await searchParams;
  const { from, to } = dateRange(sp, ctx.org.timezone, 7);
  const [start, end] = dayRange(from, to, ctx.org.timezone);
  const page = Math.max(1, Number(sp.page) || 1);
  const supabase = await getServerSupabase();
  let q = supabase.from("audit_events").select("id, action, entity_type, entity_id, summary, created_at, branch_id, actor:actor_id(full_name, email)", { count: "exact" }).eq("org_id", ctx.org.id).gte("created_at", start).lt("created_at", end).order("id", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  if (ctx.branch) q = q.or(`branch_id.eq.${ctx.branch.id},branch_id.is.null`);
  const s = ilikeAny(["action", "entity_type", "summary"], sp.q);
  if (s) q = q.or(s);
  const { data, count } = await q;
  const bn = new Map(ctx.branches.map((b) => [b.id, b.name]));
  return (
    <>
      <PageHeader title="Audit trail" description="Append-only record of sensitive actions and master-data changes. Entries cannot be edited or deleted." />
      <Card>
        <FilterBar><DateRangeFilter from={from} to={to} /><SearchFilter placeholder="Filter by action or record…" /></FilterBar>
        <DataTable rows={data ?? []} rowKey={(r) => String(r.id)} empty={<EmptyState title="No audit events in this period" />} columns={[
          { key: "w", header: "When", cell: (r) => fmtDateTime(r.created_at, ctx.org.timezone) },
          { key: "u", header: "User", cell: (r) => { const a = r.actor as unknown as { full_name: string; email: string } | null; return a ? (a.full_name || a.email) : "System"; } },
          { key: "a", header: "Action", cell: (r) => <span className="font-mono text-xs">{r.action}</span> },
          { key: "e", header: "Record", cell: (r) => <span className="text-xs">{r.entity_type}<span className="block font-mono text-muted">{r.entity_id?.slice(0, 8)}</span></span> },
          { key: "b", header: "Branch", cell: (r) => (r.branch_id ? bn.get(r.branch_id) ?? "—" : "Organisation") },
          { key: "s", header: "Details", cell: (r) => <span className="text-xs text-ink-2">{r.summary}</span> },
        ]} />
        {(count ?? 0) > PAGE && <Pagination page={page} pageSize={PAGE} total={count ?? 0} baseHref="/compliance/audit" params={{ from, to, q: sp.q }} />}
      </Card>
    </>
  );
}
