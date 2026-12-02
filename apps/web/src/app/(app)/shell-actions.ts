"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { BRANCH_COOKIE, ORG_COOKIE, getContext } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { today } from "@/lib/format";
import type { Alert } from "@/components/shell/topbar";

const cookieOpts = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 };

export async function selectBranch(branchId: string | null) {
  const ctx = await getContext();
  if (!ctx) redirect("/login");
  const store = await cookies();
  if (branchId && ctx.branches.some((b) => b.id === branchId)) store.set(BRANCH_COOKIE, branchId, cookieOpts);
  else store.delete(BRANCH_COOKIE);
  revalidatePath("/", "layout");
}

export async function selectOrganisation(orgId: string) {
  const ctx = await getContext();
  if (!ctx) redirect("/login");
  if (!ctx.orgs.some((o) => o.id === orgId)) return;
  const store = await cookies();
  store.set(ORG_COOKIE, orgId, cookieOpts);
  store.delete(BRANCH_COOKIE);
  // Remember the choice across devices (the Android app restores it too).
  await (await getServerSupabase()).rpc("set_default_organisation", { p_org: orgId });
  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function signOut() {
  const supabase = await getServerSupabase();
  await supabase.auth.signOut();
  const store = await cookies();
  store.delete(BRANCH_COOKIE);
  store.delete(ORG_COOKIE);
  redirect("/login");
}

/** Load current operational alerts after the shell has become interactive. */
export async function getOperationalAlerts(): Promise<{ ok: true; alerts: Alert[] } | { ok: false }> {
  const ctx = await getContext();
  if (!ctx?.org?.id) return { ok: false };

  const t = today(ctx.org.timezone);
  const { data, error } = await (await getServerSupabase()).rpc("dashboard_summary", {
    p_org: ctx.org.id,
    p_branch: (ctx.branch?.id ?? null) as unknown as string,
    p_from: t,
    p_to: t,
  });
  if (error || !data) return { ok: false };

  const d = data as Record<string, number | Record<string, number>>;
  const pa = d.pending_approvals as Record<string, number> | undefined;
  return {
    ok: true,
    alerts: [
      { label: "Expired stock on hand", count: Number(d.expired_batches ?? 0), href: "/inventory/expiry?view=expired", tone: "danger" },
      { label: "Expiring within 30 days", count: Number(d.expiring_critical ?? 0), href: "/inventory/expiry", tone: "warning" },
      { label: "Low stock products", count: Number(d.low_stock_products ?? 0), href: "/inventory?view=low", tone: "warning" },
      { label: "Quarantined / recalled batches", count: Number(d.quarantined_batches ?? 0), href: "/inventory?view=restricted", tone: "warning" },
      { label: "Offline sync conflicts", count: Number(d.open_sync_conflicts ?? 0), href: "/inventory/conflicts", tone: "danger" },
      { label: "Adjustments awaiting approval", count: Number(pa?.stock_adjustments ?? 0), href: "/inventory/adjustments?status=pending_approval", tone: "info" },
      { label: "Purchase orders awaiting approval", count: Number(pa?.purchase_orders ?? 0), href: "/purchasing/orders?status=pending_approval", tone: "info" },
      { label: "Stocktakes awaiting approval", count: Number(pa?.stocktakes ?? 0), href: "/inventory/stocktakes", tone: "info" },
      { label: "Prescriptions to verify", count: Number(pa?.prescriptions ?? 0), href: "/prescriptions?status=received", tone: "info" },
    ],
  };
}
