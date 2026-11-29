import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDateTime } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState, Notice } from "@/components/ui/states";
import { DeviceActions } from "./client";

export const metadata = { title: "Devices" };

export default async function DevicesPage() {
  const ctx = await requirePermission("devices.manage");
  const supabase = await getServerSupabase();
  const [{ data }, { data: pending }] = await Promise.all([
    supabase.from("devices").select("id, code, name, platform, status, branch_id, last_seen_at, last_sync_at, offline_allocation_pct, created_at").eq("org_id", ctx.org.id).order("created_at"),
    supabase.from("sync_operations").select("device_id, status").eq("org_id", ctx.org.id).eq("status", "rejected"),
  ]);
  const rejected = new Map<string, number>();
  for (const p of pending ?? []) rejected.set(p.device_id, (rejected.get(p.device_id) ?? 0) + 1);
  const bn = new Map(ctx.branches.map((b) => [b.id, b.name]));
  return (
    <>
      <PageHeader title="Devices" description="Registered terminals can keep selling during internet outages. Register a terminal from its POS screen (Sync panel → Register)." breadcrumbs={[{ label: "Settings", href: "/settings" }, { label: "Devices" }]} />
      <div className="mb-4"><Notice tone="info" title="Offline stock allocation">When several terminals in one branch may be offline at once, give each a share (e.g. 50% / 50%) so their offline stock estimates cannot oversell. Unsynchronised sales on a device are not visible centrally until it reconnects.</Notice></div>
      <Card>
        <DataTable rows={data ?? []} rowKey={(d) => d.id} empty={<EmptyState title="No devices registered yet" />} columns={[
          { key: "n", header: "Device", cell: (d) => <span><span className="font-medium">{d.name}</span><span className="block font-mono text-xs text-muted">{d.code} · {d.platform}</span></span> },
          { key: "b", header: "Branch", cell: (d) => bn.get(d.branch_id) },
          { key: "s", header: "Last sync", cell: (d) => (d.last_sync_at ? fmtDateTime(d.last_sync_at, ctx.org.timezone) : "Never") },
          { key: "a", header: "Offline share", align: "right", cell: (d) => `${Number(d.offline_allocation_pct)}%` },
          { key: "r", header: "Rejected ops", align: "right", cell: (d) => (rejected.get(d.id) ? <span className="font-semibold text-danger-700">{rejected.get(d.id)}</span> : "0") },
          { key: "st", header: "Status", cell: (d) => <StatusBadge status={d.status} /> },
          { key: "x", header: "", cell: (d) => (d.status === "active" ? <DeviceActions id={d.id} name={d.name} pct={Number(d.offline_allocation_pct)} /> : null) },
        ]} />
      </Card>
    </>
  );
}
