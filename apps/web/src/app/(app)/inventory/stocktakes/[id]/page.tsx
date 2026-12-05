import { recordId } from "@/lib/query";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, DescriptionList } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { CountSheet } from "./count-sheet";

export const metadata = { title: "Stocktake" };

export default async function StocktakePage({ params }: { params: Promise<{ id: string }> }) {
  const id = await recordId(params);
  const ctx = await requirePermission("inventory.view");
  const supabase = await getServerSupabase();
  const { data: s } = await supabase
    .from("stocktakes")
    .select("*, branches(name), starter:started_by(full_name), submitter:submitted_by(full_name), approver:approved_by(full_name), stocktake_lines(id, expected_qty, counted_qty, note, batch_id, product_id, products(name, sku, base_unit), batches(batch_number, expiry_date))")
    .eq("id", id)
    .maybeSingle();
  if (!s) notFound();
  type L = { id: string; expected_qty: number; counted_qty: number | null; note: string | null; batch_id: string; product_id: string; products: { name: string; sku: string; base_unit: string }; batches: { batch_number: string; expiry_date: string | null } };
  const lines = (s.stocktake_lines as unknown as L[]).sort((a, b) => a.products.name.localeCompare(b.products.name));
  const n = (x: unknown) => (x as { full_name?: string } | null)?.full_name ?? "—";
  return (
    <>
      <PageHeader title={s.title} breadcrumbs={[{ label: "Stocktakes", href: "/inventory/stocktakes" }, { label: s.stocktake_number }]} meta={<StatusBadge status={s.status} />} />
      <Card className="mb-4">
        <CardBody>
          <DescriptionList columns={4} items={[
            { label: "Branch", value: (s.branches as unknown as { name: string }).name },
            { label: "Started", value: `${n(s.starter)} · ${fmtDateTime(s.started_at, ctx.org.timezone)}` },
            { label: "Submitted", value: s.submitted_at ? `${n(s.submitter)} · ${fmtDateTime(s.submitted_at, ctx.org.timezone)}` : "—" },
            { label: "Approved", value: s.approved_at ? `${n(s.approver)} · ${fmtDateTime(s.approved_at, ctx.org.timezone)}` : "—" },
          ]} />
        </CardBody>
      </Card>
      <CountSheet
        id={id}
        status={s.status}
        canCount={ctx.can("inventory.stocktake", s.branch_id)}
        canApprove={ctx.can("inventory.approve_stocktake", s.branch_id) && (s.submitted_by !== ctx.user.id || ctx.isOwner)}
        lines={lines.map((l) => ({ id: l.id, product: l.products.name, sku: l.products.sku, unit: l.products.base_unit, batch: l.batches.batch_number, expiry: fmtDate(l.batches.expiry_date), expected: l.expected_qty, counted: l.counted_qty, note: l.note ?? "" }))}
      />
    </>
  );
}
