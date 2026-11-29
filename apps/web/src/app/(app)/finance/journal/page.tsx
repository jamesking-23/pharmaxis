import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { dateRange, fmtDate, formatMoney } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable, Pagination } from "@/components/ui/table";
import { DateRangeFilter, FilterBar, SelectFilter } from "@/components/ui/filters";
import { humanize } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/states";

export const metadata = { title: "Journal" };
const PAGE = 100;

export default async function JournalPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; source?: string; page?: string }> }) {
  const ctx = await requirePermission("finance.view");
  const sp = await searchParams;
  const { from, to } = dateRange(sp, ctx.org.timezone, 7);
  const page = Math.max(1, Number(sp.page) || 1);
  const supabase = await getServerSupabase();
  let q = supabase.from("journal_entries").select("id, entry_number, entry_date, source_type, memo, reverses_entry_id, journal_lines(debit)", { count: "exact" }).eq("org_id", ctx.org.id).gte("entry_date", from).lte("entry_date", to).order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  if (ctx.branch) q = q.eq("branch_id", ctx.branch.id);
  if (sp.source) q = q.eq("source_type", sp.source);
  const { data, count } = await q;
  const sources = ["sale", "refund", "goods_receipt", "supplier_payment", "purchase_return", "expense", "expense_void", "stock_adjustment", "stocktake", "disposal", "stock_transfer_dispatch", "stock_transfer_receipt", "opening_balance", "cash_session_variance", "cash_movement", "customer_payment"];
  return (
    <>
      <PageHeader title="General journal" description="Every financial event posts a balanced, immutable double-entry journal entry linked to its source document." />
      <Card>
        <FilterBar><DateRangeFilter from={from} to={to} /><SelectFilter param="source" label="Source" allLabel="All sources" options={sources.map((s) => ({ value: s, label: humanize(s) }))} /></FilterBar>
        <DataTable rows={data ?? []} rowKey={(e) => e.id} rowHref={(e) => `/finance/journal/${e.id}`} empty={<EmptyState title="No journal entries in this period" />} columns={[
          { key: "n", header: "Entry", cell: (e) => <span className="font-mono">{e.entry_number}</span> },
          { key: "d", header: "Date", cell: (e) => fmtDate(e.entry_date) },
          { key: "s", header: "Source", cell: (e) => humanize(e.source_type) },
          { key: "m", header: "Memo", cell: (e) => <span className="text-sm">{e.memo}{e.reverses_entry_id && <span className="ml-1 text-xs text-warning-700">(reversal)</span>}</span> },
          { key: "a", header: "Amount", align: "right", cell: (e) => formatMoney((e.journal_lines as { debit: number }[]).reduce((s, l) => s + Number(l.debit), 0), ctx.org.currency_code) },
        ]} />
        {(count ?? 0) > PAGE && <Pagination page={page} pageSize={PAGE} total={count ?? 0} baseHref="/finance/journal" params={{ from, to, source: sp.source }} />}
      </Card>
    </>
  );
}
