import { notFound } from "next/navigation";
import { Download, Printer } from "lucide-react";
import { formatMoney, formatNumber } from "@pharmaxis/core";
import { requireContext } from "@/lib/session";
import { reportBySlug, type ColType } from "@/lib/reports";
import { dateRange, fmtDate, fmtDateTime } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DateRangeFilter, FilterBar, SelectFilter } from "@/components/ui/filters";
import { LinkButton } from "@/components/ui/button";
import { PrintButton } from "@/components/print-button";
import { AccessDenied, EmptyState, ErrorState } from "@/components/ui/states";
import { humanize } from "@/components/ui/badge";

function format(v: unknown, t: ColType | undefined, cur: string, tz: string): string {
  if (v === null || v === undefined || v === "") return "—";
  switch (t) {
    case "money": return formatMoney(Number(v), cur, { withCode: false });
    case "number": return formatNumber(Number(v), Number.isInteger(Number(v)) ? 0 : 2);
    case "percent": return `${Number(v).toFixed(1)}%`;
    case "date": return fmtDate(String(v));
    case "datetime": return fmtDateTime(String(v), tz);
    default: return typeof v === "string" && /^[a-z_]+$/.test(v) ? humanize(v) : String(v);
  }
}

export default async function ReportPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ from?: string; to?: string; days?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const def = reportBySlug(slug);
  if (!def) notFound();
  const ctx = await requireContext();
  if (!def.permission.some((p) => ctx.canAnywhere(p))) return <AccessDenied permission={def.permission.join(" or ")} />;
  const { from, to } = dateRange(sp, ctx.org.timezone, 30);
  const days = Number(sp.days) || 90;
  let result: Awaited<ReturnType<typeof def.load>> | undefined;
  let error: string | null = null;
  try {
    result = await def.load(ctx, { from, to, days });
  } catch (e) {
    error = e instanceof Error ? e.message : "Report failed";
  }
  const cur = ctx.org.currency_code;
  const qs = new URLSearchParams({ from, to, days: String(days) }).toString();
  return (
    <>
      <PageHeader
        title={def.title}
        breadcrumbs={[{ label: "Reports", href: "/reports" }, { label: def.category }, { label: def.title }]}
        actions={<><PrintButton icon={<Printer className="size-4" />} label="Print / PDF" /><LinkButton href={`/reports/${slug}/export?${qs}`} icon={<Download className="size-4" />} prefetch={false}>Export CSV</LinkButton></>}
      />
      <div className="mb-3 grid gap-x-6 gap-y-1 rounded-lg border border-line bg-white px-4 py-3 text-xs text-ink-2 sm:grid-cols-2 lg:grid-cols-4">
        <p><span className="text-muted">Organisation: </span>{ctx.org.name}</p>
        <p><span className="text-muted">Branch: </span>{ctx.branch?.name ?? "All accessible branches"}</p>
        <p><span className="text-muted">Period: </span>{def.period ? `${fmtDate(from)} – ${fmtDate(to)}` : def.slug === "expiring" ? `Expiring within ${days} days` : "Current position"}</p>
        <p><span className="text-muted">Currency: </span>{cur} · generated {fmtDateTime(new Date(), ctx.org.timezone)}</p>
        <p className="sm:col-span-2 lg:col-span-4"><span className="text-muted">Method: </span>{def.method}</p>
      </div>
      <Card>
        {(def.period || def.slug === "expiring") && (
          <FilterBar>
            {def.period && <DateRangeFilter from={from} to={to} />}
            {def.slug === "expiring" && <SelectFilter param="days" label="Window" allLabel="90 days" options={[{ value: "30", label: "30 days" }, { value: "60", label: "60 days" }, { value: "180", label: "180 days" }, { value: "365", label: "12 months" }]} />}
          </FilterBar>
        )}
        {error ? <div className="p-4"><ErrorState message={error} /></div> : !result || result.rows.length === 0 ? <EmptyState title="No data for these filters" /> : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead><tr>{result.columns.map((c) => <th key={c.key} className={c.type && c.type !== "text" && c.type !== "date" && c.type !== "datetime" ? "text-right" : ""}>{c.label}</th>)}</tr></thead>
              <tbody>{result.rows.map((r, i) => <tr key={i}>{result.columns.map((c) => <td key={c.key} className={c.type && c.type !== "text" && c.type !== "date" && c.type !== "datetime" ? "text-right tabular" : ""}>{format(r[c.key], c.type, cur, ctx.org.timezone)}</td>)}</tr>)}</tbody>
              {result.totals && (
                <tfoot><tr className="bg-cloud font-semibold">{result.columns.map((c, i) => <td key={c.key} className={c.type && c.type !== "text" ? "text-right tabular" : ""}>{i === 0 ? "Total" : c.key in result.totals! && c.type !== "percent" ? format(result.totals![c.key], c.type, cur, ctx.org.timezone) : ""}</td>)}</tr></tfoot>
              )}
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
