import { recordId } from "@/lib/query";
import { notFound } from "next/navigation";
import Link from "next/link";
import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDate, fmtDateTime, formatNumber } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, DescriptionList } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/badge";
import { DecisionButtons } from "./decision";

export const metadata = { title: "Adjustment" };

export default async function AdjustmentPage({ params }: { params: Promise<{ id: string }> }) {
  const id = await recordId(params);
  const ctx = await requirePermission("inventory.view");
  const supabase = await getServerSupabase();
  const { data: a } = await supabase
    .from("stock_adjustments")
    .select("*, requester:requested_by(full_name), decider:decided_by(full_name), branches(name), stock_adjustment_lines(id, qty_change, reason_code, note, batch_id, batches(batch_number, expiry_date, product_id, products(name, base_unit)), adjustment_reasons(label))")
    .eq("id", id)
    .maybeSingle();
  if (!a) notFound();
  type L = { id: string; qty_change: number; reason_code: string; note: string | null; batch_id: string; batches: { batch_number: string; expiry_date: string | null; product_id: string; products: { name: string; base_unit: string } }; adjustment_reasons: { label: string } };
  const lines = a.stock_adjustment_lines as unknown as L[];
  const canDecide = a.status === "pending_approval" && ctx.can("inventory.approve_adjustment", a.branch_id);
  const isOwnRequest = a.requested_by === ctx.user.id;
  return (
    <>
      <PageHeader
        title={`Adjustment ${a.adjustment_number}`}
        breadcrumbs={[{ label: "Adjustments", href: "/inventory/adjustments" }, { label: a.adjustment_number }]}
        meta={<StatusBadge status={a.status} />}
        actions={canDecide && <DecisionButtons id={id} ownRequest={isOwnRequest && !ctx.isOwner} />}
      />
      <Card className="mb-4">
        <CardBody>
          <DescriptionList
            columns={4}
            items={[
              { label: "Branch", value: (a.branches as unknown as { name: string }).name },
              { label: "Requested by", value: `${(a.requester as unknown as { full_name: string } | null)?.full_name ?? ""} · ${fmtDateTime(a.requested_at, ctx.org.timezone)}` },
              { label: "Decision", value: a.decided_at ? `${(a.decider as unknown as { full_name: string } | null)?.full_name ?? ""} · ${fmtDateTime(a.decided_at, ctx.org.timezone)}` : "Pending" },
              { label: "Decision notes", value: a.decision_notes },
              { label: "Notes", value: a.notes },
            ]}
          />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Lines" />
        <DataTable
          rows={lines}
          rowKey={(l) => l.id}
          columns={[
            { key: "product", header: "Product", cell: (l) => <Link href={`/inventory/products/${l.batches.product_id}`} className="font-medium hover:text-brand-700">{l.batches.products.name}</Link> },
            { key: "batch", header: "Batch", cell: (l) => <Link href={`/inventory/batches/${l.batch_id}`} className="font-mono text-brand-700 hover:underline">{l.batches.batch_number}</Link> },
            { key: "expiry", header: "Expiry", cell: (l) => fmtDate(l.batches.expiry_date) },
            { key: "reason", header: "Reason", cell: (l) => l.adjustment_reasons.label },
            { key: "note", header: "Note", cell: (l) => <span className="text-xs text-muted">{l.note}</span> },
            { key: "qty", header: "Change", align: "right", cell: (l) => <span className={l.qty_change > 0 ? "font-semibold text-success-700" : "font-semibold text-danger-700"}>{l.qty_change > 0 ? "+" : ""}{formatNumber(l.qty_change)} {l.batches.products.base_unit}</span> },
          ]}
        />
      </Card>
    </>
  );
}
