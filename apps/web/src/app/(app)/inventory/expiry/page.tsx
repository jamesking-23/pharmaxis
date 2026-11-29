import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDate, formatMoney, formatNumber } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { StatusBadge, Badge } from "@/components/ui/badge";
import { LinkTabs } from "@/components/ui/tabs";
import { EmptyState } from "@/components/ui/states";

export const metadata = { title: "Expiry" };

export default async function ExpiryPage({ searchParams }: { searchParams: Promise<{ view?: string; days?: string }> }) {
  const ctx = await requirePermission("inventory.view");
  const sp = await searchParams;
  const supabase = await getServerSupabase();
  const { data: settings } = await supabase.from("organisation_settings").select("expiry_alert_days, expiry_critical_days").eq("org_id", ctx.org.id).single();
  const alertDays = settings?.expiry_alert_days ?? 90;
  const view = sp.view ?? "upcoming";
  const days = view === "expired" ? 0 : Math.min(730, Math.max(1, Number(sp.days) || alertDays));
  const { data, error } = await supabase.rpc("report_expiry", { p_org: ctx.org.id, p_branch: (ctx.branch?.id ?? null) as string, p_days: days });
  const rows = (data ?? []).filter((r) => (view === "expired" ? r.days_to_expiry <= 0 : r.days_to_expiry > 0));
  const value = rows.reduce((s, r) => s + Number(r.stock_value ?? 0), 0);
  const canCost = ctx.canAnywhere("inventory.view_costs");
  return (
    <>
      <PageHeader
        title="Expiry management"
        description={`${ctx.branch?.name ?? "All branches"} · Expired batches are automatically blocked from sale. Alert window: ${alertDays} days (Settings).`}
        meta={canCost && rows.length ? <Badge tone={view === "expired" ? "danger" : "warning"}>Value at cost: {formatMoney(value, ctx.org.currency_code)}</Badge> : null}
      />
      <LinkTabs
        active={view === "expired" ? "expired" : String(days)}
        tabs={[
          { key: "30", label: "Next 30 days", href: "?days=30" },
          { key: String(alertDays === 30 ? 60 : alertDays), label: `Next ${alertDays === 30 ? 60 : alertDays} days`, href: `?days=${alertDays === 30 ? 60 : alertDays}` },
          { key: "180", label: "Next 6 months", href: "?days=180" },
          { key: "expired", label: "Expired on hand", href: "?view=expired" },
        ]}
      />
      <Card>
        {error ? (
          <EmptyState title="Could not load expiry data" description={error.message} />
        ) : (
          <DataTable
            rows={rows}
            rowKey={(r) => r.batch_id}
            rowHref={(r) => `/inventory/batches/${r.batch_id}`}
            empty={<EmptyState title={view === "expired" ? "No expired stock on hand" : "Nothing expiring in this window"} />}
            columns={[
              { key: "product", header: "Product", cell: (r) => r.product_name },
              { key: "batch", header: "Batch", cell: (r) => <span className="font-mono">{r.batch_number}</span> },
              { key: "branch", header: "Branch", cell: (r) => r.branch_name },
              { key: "expiry", header: "Expiry", cell: (r) => fmtDate(r.expiry_date) },
              { key: "days", header: "Days", align: "right", cell: (r) => <span className={r.days_to_expiry <= 0 ? "font-semibold text-danger-700" : r.days_to_expiry <= (settings?.expiry_critical_days ?? 30) ? "font-semibold text-danger-700" : "text-warning-700"}>{r.days_to_expiry <= 0 ? `${Math.abs(r.days_to_expiry)} ago` : r.days_to_expiry}</span> },
              { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.days_to_expiry <= 0 && r.status === "available" ? "expired" : r.status} /> },
              { key: "qty", header: "On hand", align: "right", cell: (r) => formatNumber(r.qty_on_hand) },
              ...(canCost ? [{ key: "value", header: "Value (cost)", align: "right" as const, cell: (r: { stock_value: number | null }) => formatMoney(r.stock_value, ctx.org.currency_code) }] : []),
            ]}
          />
        )}
      </Card>
    </>
  );
}
