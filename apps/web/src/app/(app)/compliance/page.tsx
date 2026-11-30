import Link from "next/link";
import { Download } from "lucide-react";
import { requirePermission, branchScope } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { dateRange, dayRange, fmtDate, fmtDateTime, formatMoney } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { DateRangeFilter, FilterBar } from "@/components/ui/filters";
import { Badge, StatusBadge, humanize } from "@/components/ui/badge";
import { LinkTabs } from "@/components/ui/tabs";
import { LinkButton } from "@/components/ui/button";
import { EmptyState, Notice } from "@/components/ui/states";

export const metadata = { title: "Compliance registers" };

export default async function CompliancePage({ searchParams }: { searchParams: Promise<{ register?: string; from?: string; to?: string }> }) {
  const ctx = await requirePermission("compliance.view");
  const sp = await searchParams;
  const reg = sp.register ?? "dispensing";
  const { from, to } = dateRange(sp, ctx.org.timezone, 30);
  const [start, end] = dayRange(from, to, ctx.org.timezone);
  const supabase = await getServerSupabase();
  const scope = branchScope(ctx);
  const tz = ctx.org.timezone;
  let table: React.ReactNode = null;
  if (reg === "dispensing" || reg === "controlled") {
    let q = supabase.from("dispensing_records").select("id, qty, batch_numbers, dispensed_at, sale_id, products!inner(name, prescription_class), prescriptions(prescription_number, prescriber_name, prescriber_registration_no, customers(full_name)), sales(sale_number), dispenser:dispensed_by(full_name)").eq("org_id", ctx.org.id).in("branch_id", scope).gte("dispensed_at", start).lt("dispensed_at", end).order("dispensed_at");
    if (reg === "controlled") q = q.eq("products.prescription_class", "controlled");
    const { data } = await q;
    table = <DataTable rows={data ?? []} rowKey={(r) => r.id} empty={<EmptyState title="No dispensing recorded in this period" />} columns={[
      { key: "w", header: "Date / time", cell: (r) => fmtDateTime(r.dispensed_at, tz) },
      { key: "pt", header: "Patient", cell: (r) => (r.prescriptions as unknown as { customers: { full_name: string } }).customers.full_name },
      { key: "p", header: "Product", cell: (r) => <span>{(r.products as unknown as { name: string }).name}{(r.products as unknown as { prescription_class: string }).prescription_class === "controlled" && <Badge tone="danger" className="ml-1.5">Controlled</Badge>}</span> },
      { key: "q", header: "Qty", align: "right", cell: (r) => r.qty },
      { key: "b", header: "Batch", cell: (r) => <span className="font-mono text-xs">{r.batch_numbers}</span> },
      { key: "rx", header: "Prescription", cell: (r) => { const p = r.prescriptions as unknown as { prescription_number: string; prescriber_name: string; prescriber_registration_no: string | null }; return <span>{p.prescription_number}<span className="block text-xs text-muted">{p.prescriber_name}{p.prescriber_registration_no ? ` · ${p.prescriber_registration_no}` : ""}</span></span>; } },
      { key: "by", header: "Dispensed by", cell: (r) => (r.dispenser as unknown as { full_name: string } | null)?.full_name },
      { key: "s", header: "Sale", cell: (r) => <Link className="text-brand-700 hover:underline" href={`/sales/${r.sale_id}`}>{(r.sales as unknown as { sale_number: string }).sale_number}</Link> },
    ]} />;
  } else if (reg === "prescriptions") {
    const { data } = await supabase.from("prescriptions").select("id, prescription_number, prescription_date, prescriber_name, prescriber_registration_no, prescriber_facility, status, created_at, customers(full_name), verifier:verified_by(full_name)").eq("org_id", ctx.org.id).in("branch_id", scope).gte("created_at", start).lt("created_at", end).order("created_at");
    table = <DataTable rows={data ?? []} rowKey={(r) => r.id} rowHref={(r) => `/prescriptions/${r.id}`} empty={<EmptyState title="No prescriptions received in this period" />} columns={[
      { key: "n", header: "Number", cell: (r) => r.prescription_number }, { key: "rc", header: "Received", cell: (r) => fmtDateTime(r.created_at, tz) },
      { key: "pt", header: "Patient", cell: (r) => (r.customers as unknown as { full_name: string }).full_name },
      { key: "pr", header: "Prescriber", cell: (r) => <span>{r.prescriber_name}<span className="block text-xs text-muted">{[r.prescriber_registration_no, r.prescriber_facility].filter(Boolean).join(" · ")}</span></span> },
      { key: "d", header: "Rx date", cell: (r) => fmtDate(r.prescription_date) }, { key: "v", header: "Verified by", cell: (r) => (r.verifier as unknown as { full_name: string } | null)?.full_name ?? "—" },
      { key: "s", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
    ]} />;
  } else if (reg === "disposals") {
    const { data } = await supabase.from("disposal_records").select("id, disposal_number, qty, unit_cost, reason, method, witness_name, authority_reference, disposed_at, products(name), batches(batch_number, expiry_date), creator:created_by(full_name)").eq("org_id", ctx.org.id).in("branch_id", scope).gte("disposed_at", start).lt("disposed_at", end).order("disposed_at");
    const canCost = ctx.canAnywhere("inventory.view_costs");
    table = <DataTable rows={data ?? []} rowKey={(r) => r.id} empty={<EmptyState title="No disposals in this period" />} columns={[
      { key: "n", header: "Number", cell: (r) => r.disposal_number }, { key: "d", header: "Date", cell: (r) => fmtDateTime(r.disposed_at, tz) },
      { key: "p", header: "Product", cell: (r) => (r.products as unknown as { name: string }).name },
      { key: "b", header: "Batch / expiry", cell: (r) => { const b = r.batches as unknown as { batch_number: string; expiry_date: string | null }; return <span className="font-mono text-xs">{b.batch_number} · {fmtDate(b.expiry_date)}</span>; } },
      { key: "q", header: "Qty", align: "right", cell: (r) => r.qty },
      ...(canCost ? [{ key: "v", header: "Value", align: "right" as const, cell: (r: { qty: number; unit_cost: number }) => formatMoney(r.qty * Number(r.unit_cost), ctx.org.currency_code) }] : []),
      { key: "r", header: "Reason / method", cell: (r) => <span className="text-xs">{humanize(r.reason)} — {r.method}</span> },
      { key: "w", header: "Witness / reference", cell: (r) => <span className="text-xs">{[r.witness_name, r.authority_reference].filter(Boolean).join(" · ") || "—"}</span> },
      { key: "by", header: "Recorded by", cell: (r) => (r.creator as unknown as { full_name: string } | null)?.full_name },
    ]} />;
  }
  return (
    <>
      <PageHeader title="Compliance registers" description="Searchable, traceable records generated from day-to-day operations. They cannot be edited after the fact." actions={<LinkButton href={`/compliance/export?register=${reg}&from=${from}&to=${to}`} icon={<Download className="size-4" />} prefetch={false}>Export CSV</LinkButton>} />
      <div className="mb-4"><Notice tone="info" title="Regulatory status">PharmAxis is not certified or approved by any regulator. Retention periods, register formats and medicine classifications must be confirmed against current NDA and Pharmaceutical Society of Uganda requirements — see <Link href="/compliance/requirements" className="underline">Requirements</Link>.</Notice></div>
      <LinkTabs active={reg} tabs={[
        { key: "dispensing", label: "Dispensing register", href: `?register=dispensing&from=${from}&to=${to}` },
        { key: "controlled", label: "Controlled medicines", href: `?register=controlled&from=${from}&to=${to}` },
        { key: "prescriptions", label: "Prescription register", href: `?register=prescriptions&from=${from}&to=${to}` },
        { key: "disposals", label: "Disposal register", href: `?register=disposals&from=${from}&to=${to}` },
      ]} />
      <Card><FilterBar><DateRangeFilter from={from} to={to} /></FilterBar>{table}</Card>
    </>
  );
}
