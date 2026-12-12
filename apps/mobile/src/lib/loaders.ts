import { supabase } from "@/lib/supabase";
import { fetchCached, isFresh } from "@/lib/cache";

/**
 * Data loaders shared by screens and the background warm-up (lib/prefetch.ts), so both read and
 * write the same offline cache entries.
 */
export type AlertSection = { title: string; data: { key: string; title: string; detail: string; tone: "danger" | "warning" }[] };

export const alertsKey = (orgId: string, branchId: string | null) => `alerts:${orgId}:${branchId ?? "all"}`;
export async function loadAlerts(orgId: string, branchId: string | null): Promise<AlertSection[]> {
  const b = branchId as string;
  const [exp, low] = await Promise.all([
    supabase.rpc("report_expiry", { p_org: orgId, p_branch: b, p_days: 30 }),
    supabase.rpc("report_low_stock", { p_org: orgId, p_branch: b }),
  ]);
  if (exp.error) throw exp.error;
  if (low.error) throw low.error;
  return [
    { title: "Expired and expiring within 30 days", data: (exp.data ?? []).map((r) => ({ key: r.batch_id, title: `${r.product_name} · ${r.batch_number}`, detail: `${r.days_to_expiry <= 0 ? "Expired" : `${r.days_to_expiry} days left`} · ${r.qty_on_hand} on hand · ${r.branch_name}`, tone: r.days_to_expiry <= 0 ? ("danger" as const) : ("warning" as const) })) },
    { title: "Low stock", data: (low.data ?? []).map((r) => ({ key: `${r.product_id}-${r.branch_id}`, title: r.product_name, detail: `${r.qty_sellable} left (reorder at ${r.reorder_level}) · ${r.branch_name}`, tone: "warning" as const })) },
  ];
}

export type CashRow = { id: string; opened_by: string; session_number: string; status: string; opened_at: string; closed_at: string | null; opening_float: number; expected_cash: number | null; counted_cash: number | null; variance: number | null; opener: { full_name: string } | null };
export const cashKey = (orgId: string, branchId: string | null) => `cash:${orgId}:${branchId ?? "all"}`;
export async function loadCashSessions(orgId: string, scope: string[]): Promise<CashRow[]> {
  const { data, error } = await supabase.from("cash_sessions").select("id, opened_by, session_number, status, opened_at, closed_at, opening_float, expected_cash, counted_cash, variance, opener:opened_by(full_name)").eq("org_id", orgId).in("branch_id", scope).order("opened_at", { ascending: false }).limit(40);
  if (error) throw error;
  return (data ?? []) as unknown as CashRow[];
}

export type StocktakeRow = { id: string; stocktake_number: string; title: string; status: string; started_at: string; branches: { name: string } | null };
export const stocktakesKey = (orgId: string, branchId: string | null) => `stocktakes:${orgId}:${branchId ?? "all"}`;
export async function loadStocktakes(orgId: string, scope: string[]): Promise<StocktakeRow[]> {
  const { data, error } = await supabase.from("stocktakes").select("id, stocktake_number, title, status, started_at, branches(name)").eq("org_id", orgId).in("branch_id", scope).order("started_at", { ascending: false }).limit(50);
  if (error) throw error;
  return (data ?? []) as unknown as StocktakeRow[];
}

/** Refreshes a cache entry in the background unless it was fetched recently. Never throws. */
export async function warm(key: string, load: () => Promise<unknown>, maxAgeMs = 30 * 60_000) {
  try {
    if (await isFresh(key, maxAgeMs)) return;
    await fetchCached(key, load);
  } catch {
    /* best-effort */
  }
}
