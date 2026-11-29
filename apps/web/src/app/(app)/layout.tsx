import { redirect } from "next/navigation";
import { hasPermissionAnywhere } from "@pharmaxis/core";
import { requireContext } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { NAV } from "@/components/shell/nav";
import { Sidebar, type VisibleNavItem } from "@/components/shell/sidebar";
import { Topbar, type Alert } from "@/components/shell/topbar";
import { today } from "@/lib/format";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireContext();
  if (!ctx.org.onboarding_completed_at && ctx.isOwner) redirect("/onboarding");

  const visible = (perms: string[] | undefined) => !perms || perms.some((p) => hasPermissionAnywhere(ctx.grants, p as never));
  const nav: VisibleNavItem[] = NAV.filter((n) => visible(n.any)).map((n) => ({
    href: n.href,
    label: n.label,
    icon: n.icon,
    children: n.children?.filter((c) => visible(c.any)).map(({ href, label }) => ({ href, label })),
  }));

  const alerts = await loadAlerts(ctx.org.id, ctx.branch?.id ?? null, ctx.org.timezone);

  return (
    <div className="flex min-h-dvh">
      <Sidebar items={nav} orgName={ctx.org.name} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          user={ctx.user}
          orgs={ctx.orgs.map((o) => ({ id: o.id, name: o.name, isOwner: o.is_owner }))}
          orgId={ctx.org.id}
          branches={ctx.branches}
          branchId={ctx.branch?.id ?? null}
          allowAllBranches={ctx.isOwner || ctx.grants.some((g) => g.branch_id === null)}
          alerts={alerts}
          nav={nav}
        />
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

async function loadAlerts(orgId: string, branchId: string | null, tz: string): Promise<Alert[]> {
  const supabase = await getServerSupabase();
  const t = today(tz);
  const { data } = await supabase.rpc("dashboard_summary", { p_org: orgId, p_branch: branchId as string, p_from: t, p_to: t });
  if (!data) return [];
  const d = data as Record<string, number & Record<string, number>>;
  const pa = (d.pending_approvals ?? {}) as Record<string, number>;
  return [
    { label: "Expired stock on hand", count: d.expired_batches ?? 0, href: "/inventory/expiry?view=expired", tone: "danger" },
    { label: "Expiring within 30 days", count: d.expiring_critical ?? 0, href: "/inventory/expiry", tone: "warning" },
    { label: "Low stock products", count: d.low_stock_products ?? 0, href: "/inventory?view=low", tone: "warning" },
    { label: "Quarantined / recalled batches", count: d.quarantined_batches ?? 0, href: "/inventory?view=restricted", tone: "warning" },
    { label: "Offline sync conflicts", count: d.open_sync_conflicts ?? 0, href: "/inventory/conflicts", tone: "danger" },
    { label: "Adjustments awaiting approval", count: pa.stock_adjustments ?? 0, href: "/inventory/adjustments?status=pending_approval", tone: "info" },
    { label: "Purchase orders awaiting approval", count: pa.purchase_orders ?? 0, href: "/purchasing/orders?status=pending_approval", tone: "info" },
    { label: "Stocktakes awaiting approval", count: pa.stocktakes ?? 0, href: "/inventory/stocktakes", tone: "info" },
    { label: "Prescriptions to verify", count: pa.prescriptions ?? 0, href: "/prescriptions?status=received", tone: "info" },
  ];
}
