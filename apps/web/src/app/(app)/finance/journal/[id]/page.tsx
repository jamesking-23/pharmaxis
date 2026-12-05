import { recordId } from "@/lib/query";
import { notFound } from "next/navigation";
import Link from "next/link";
import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDate, fmtDateTime, formatMoney } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, DescriptionList } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { humanize } from "@/components/ui/badge";

export const metadata = { title: "Journal entry" };

const SOURCE_HREF: Record<string, (id: string) => string> = {
  sale: (id) => `/sales/${id}`, goods_receipt: (id) => `/purchasing/receipts/${id}`, stock_adjustment: (id) => `/inventory/adjustments/${id}`,
  stocktake: (id) => `/inventory/stocktakes/${id}`, stock_transfer_dispatch: (id) => `/inventory/transfers/${id}`, stock_transfer_receipt: (id) => `/inventory/transfers/${id}`,
};

export default async function JournalEntryPage({ params }: { params: Promise<{ id: string }> }) {
  const id = await recordId(params);
  const ctx = await requirePermission("finance.view");
  const supabase = await getServerSupabase();
  const { data: e } = await supabase.from("journal_entries").select("*, branches(name), poster:posted_by(full_name), journal_lines(id, debit, credit, memo, accounts(code, name))").eq("id", id).maybeSingle();
  if (!e) notFound();
  type L = { id: number; debit: number; credit: number; memo: string | null; accounts: { code: string; name: string } };
  const lines = e.journal_lines as unknown as L[];
  const cur = ctx.org.currency_code;
  const href = e.source_id && SOURCE_HREF[e.source_type]?.(e.source_id);
  return (
    <>
      <PageHeader title={`Journal entry ${e.entry_number}`} breadcrumbs={[{ label: "Journal", href: "/finance/journal" }, { label: e.entry_number }]} />
      <Card className="mb-4"><CardBody><DescriptionList columns={4} items={[
        { label: "Date", value: fmtDate(e.entry_date) }, { label: "Source", value: href ? <Link href={href} className="text-brand-700 hover:underline">{humanize(e.source_type)}</Link> : humanize(e.source_type) },
        { label: "Branch", value: (e.branches as unknown as { name: string } | null)?.name ?? "Organisation" }, { label: "Posted", value: `${(e.poster as unknown as { full_name: string } | null)?.full_name ?? "System"} · ${fmtDateTime(e.created_at, ctx.org.timezone)}` },
        { label: "Memo", value: e.memo },
      ]} /></CardBody></Card>
      <Card>
        <DataTable rows={lines} rowKey={(l) => String(l.id)} columns={[
          { key: "a", header: "Account", cell: (l) => `${l.accounts.code} · ${l.accounts.name}` },
          { key: "m", header: "Memo", cell: (l) => <span className="text-xs text-muted">{l.memo}</span> },
          { key: "d", header: "Debit", align: "right", cell: (l) => (Number(l.debit) ? formatMoney(l.debit, cur) : "") },
          { key: "c", header: "Credit", align: "right", cell: (l) => (Number(l.credit) ? formatMoney(l.credit, cur) : "") },
        ]} footer={<tr><td colSpan={2} className="text-right font-semibold">Totals</td><td className="text-right font-semibold tabular">{formatMoney(lines.reduce((s, l) => s + Number(l.debit), 0), cur)}</td><td className="text-right font-semibold tabular">{formatMoney(lines.reduce((s, l) => s + Number(l.credit), 0), cur)}</td></tr>} />
      </Card>
    </>
  );
}
