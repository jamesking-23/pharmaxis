import Link from "next/link";
import { requirePermission, branchScope } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDateTime } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { StatusBadge, humanize } from "@/components/ui/badge";
import { LinkTabs } from "@/components/ui/tabs";
import { EmptyState } from "@/components/ui/states";
import { ConflictActions } from "./conflict-actions";

export const metadata = { title: "Sync conflicts" };

const EXPLAIN: Record<string, string> = {
  oversold_offline: "More units were sold offline than the central stock record held. Check physical stock and record a stock adjustment or stocktake if needed.",
  batch_restricted_at_sync: "The device sold from a batch that was recalled, quarantined or expired by the time it synced. Stock was taken from other eligible batches; investigate the sale.",
  price_below_minimum: "A price below the product's lowest selling price (or its purchase cost) was agreed by a user who is not an owner.",
  price_override_not_permitted: "A price different from the list price was charged by a user without price-override permission.",
  discount_not_permitted: "A discount was given by a user without discount permission.",
  discount_exceeds_limit: "A discount above the configured limit was given.",
  prescription_required: "A prescription-only product was sold offline without a linked verified prescription.",
  synced_after_session_close: "This offline sale arrived after its cash session was closed; the session's expected cash excludes it.",
  receipt_number_collision: "The device's receipt number was already used; a new number was assigned.",
  credit_limit_exceeded: "A credit sale exceeded the customer's credit limit.",
};

export default async function ConflictsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const ctx = await requirePermission("inventory.view");
  const { status = "open" } = await searchParams;
  const supabase = await getServerSupabase();
  const { data } = await supabase
    .from("sync_conflicts")
    .select("id, kind, details, status, created_at, resolution_notes, branch_id, sale_id, sales(sale_number), devices(name, code), resolver:resolved_by(full_name)")
    .eq("org_id", ctx.org.id)
    .in("branch_id", branchScope(ctx))
    .eq("status", status)
    .order("created_at", { ascending: false })
    .limit(200);
  return (
    <>
      <PageHeader title="Offline sync conflicts" description="Offline sales are never discarded: when a sale broke a rule by the time it synced, it is recorded and flagged here for review." />
      <LinkTabs active={status} tabs={[{ key: "open", label: "Open", href: "?status=open" }, { key: "resolved", label: "Resolved", href: "?status=resolved" }, { key: "dismissed", label: "Dismissed", href: "?status=dismissed" }]} />
      <Card>
        <DataTable
          rows={data ?? []}
          rowKey={(r) => r.id}
          empty={<EmptyState title={status === "open" ? "No open conflicts" : "Nothing here"} description={status === "open" ? "All offline sales synchronised cleanly." : undefined} />}
          columns={[
            { key: "kind", header: "Issue", cell: (r) => <span><span className="font-medium">{humanize(r.kind)}</span><span className="block max-w-md text-xs text-muted">{EXPLAIN[r.kind] ?? ""}</span></span> },
            { key: "sale", header: "Sale", cell: (r) => (r.sale_id ? <Link href={`/sales/${r.sale_id}`} className="text-brand-700 hover:underline">{(r.sales as unknown as { sale_number: string } | null)?.sale_number}</Link> : "—") },
            { key: "detail", header: "Detail", cell: (r) => { const d = r.details as Record<string, unknown>; return <span className="text-xs text-ink-2">{[d.product ?? d.message, d.unallocated_qty ? `${d.unallocated_qty} units unmatched` : null].filter(Boolean).join(" · ")}</span>; } },
            { key: "device", header: "Device", cell: (r) => (r.devices as unknown as { name: string; code: string } | null)?.name ?? "—" },
            { key: "when", header: "Recorded", cell: (r) => fmtDateTime(r.created_at, ctx.org.timezone) },
            { key: "status", header: "Status", cell: (r) => (r.status === "open" ? (ctx.can("sync.resolve_conflicts", r.branch_id) ? <ConflictActions id={r.id} /> : <StatusBadge status="open" />) : <span><StatusBadge status={r.status} /><span className="block text-xs text-muted">{r.resolution_notes}</span></span>) },
          ]}
        />
      </Card>
    </>
  );
}
