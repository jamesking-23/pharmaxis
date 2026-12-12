import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, AppState, Pressable, Text } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatMoney } from "@pharmaxis/core";
import { colors } from "./theme";
import { alertsSeenKey, businessDate, clearAlerts as seenFrom, unclearedAlerts, type SeenAlerts } from "@pharmaxis/core";
import { cacheGet, cachePut } from "./cache";
import { supabase } from "./supabase";
import { useSession } from "./session";

/** Counts behind the bell badge, the Others tiles and the navigation dot. */
export interface Attention { alerts: number; /** Some alerts exist but all were cleared from the bell. */ alertsCleared: boolean; clearAlerts: () => void; expiry: number; lowStock: number; purchaseOrders: number; adjustments: number; approvals: number; refresh: () => void }

const Ctx = createContext<Attention>({ alerts: 0, alertsCleared: false, clearAlerts: () => undefined, expiry: 0, lowStock: 0, purchaseOrders: 0, adjustments: 0, approvals: 0, refresh: () => undefined });

export function AttentionProvider({ children }: { children: ReactNode }) {
  const { org, branch, branches, can, canAnywhere, session } = useSession();
  const [saleNote, setSaleNote] = useState<{ id: string; text: string } | null>(null);
  const watchSales = canAnywhere("reports.view") || canAnywhere("finance.view");
  const clearNote = useCallback(() => setSaleNote(null), []);
  const [c, setC] = useState({ expiry: 0, lowStock: 0, purchaseOrders: 0, adjustments: 0 });
  const load = useCallback(async () => {
    if (!org) return;
    const day = businessDate(new Date(), org.timezone);
    const scope = branch ? [branch.id] : branches.map((b) => b.id);
    const [dash, po, adj] = await Promise.all([
      branches.some((b) => can("inventory.view", b.id)) || can("dashboard.view")
        ? supabase.rpc("dashboard_summary", { p_org: org.id, p_branch: (branch?.id ?? null) as string, p_from: day, p_to: day })
        : Promise.resolve({ data: null }),
      canAnywhere("purchasing.approve_po") && scope.length
        ? supabase.from("purchase_orders").select("id", { count: "exact", head: true }).eq("org_id", org.id).in("branch_id", scope).eq("status", "pending_approval")
        : Promise.resolve({ count: 0 }),
      canAnywhere("inventory.approve_adjustment") && scope.length
        ? supabase.from("stock_adjustments").select("id", { count: "exact", head: true }).eq("org_id", org.id).in("branch_id", scope).eq("status", "pending_approval")
        : Promise.resolve({ count: 0 }),
    ]);
    const d = (dash.data ?? {}) as { expiring_critical?: number; expired_batches?: number; low_stock_products?: number };
    setC({
      expiry: Number(d.expiring_critical ?? 0) + Number(d.expired_batches ?? 0),
      lowStock: Number(d.low_stock_products ?? 0),
      purchaseOrders: Number((po as { count?: number | null }).count ?? 0),
      adjustments: Number((adj as { count?: number | null }).count ?? 0),
    });
  }, [org, branch, branches, can, canAnywhere]);
  useEffect(() => {
    void load().catch(() => undefined);
    const t = setInterval(() => void load().catch(() => undefined), 120_000);
    const sub = AppState.addEventListener("change", (st) => { if (st === "active") void load().catch(() => undefined); });
    return () => { clearInterval(t); sub.remove(); };
  }, [load]);
  // Live sale notifications for owners/managers (Realtime applies the sales RLS).
  useEffect(() => {
    if (!org || !watchSales) return;
    // Unique topic per subscription: reusing a subscribed topic makes supabase-js throw when callbacks are added.
    const ch = supabase.channel(`sales-feed-${org.id}-${Math.random().toString(36).slice(2, 10)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "sales", filter: `org_id=eq.${org.id}` }, (payload) => {
        const sale = payload.new as { id: string; sale_number: string; total: number; cashier_id: string; branch_id: string };
        if (sale.cashier_id === session?.user.id) return;
        if (branch && sale.branch_id !== branch.id) return;
        const where = branches.find((b) => b.id === sale.branch_id)?.name;
        setSaleNote({ id: sale.id, text: `New sale ${sale.sale_number} · ${formatMoney(Number(sale.total), org.currency_code)}${where && !branch ? ` · ${where}` : ""}` });
        void load().catch(() => undefined);
      })
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [org, branch, branches, watchSales, session?.user.id, load]);

  // "Clear notifications": counts seen on this device per pharmacy and branch (kept on sign-out).
  const seenKey = org ? `pref:${alertsSeenKey(org.id, branch?.id ?? null)}` : null;
  const [seen, setSeen] = useState<{ key: string; value: SeenAlerts } | null>(null);
  useEffect(() => {
    if (!seenKey) return;
    let live = true;
    void cacheGet<SeenAlerts>(seenKey).then((row) => { if (live) setSeen({ key: seenKey, value: row?.value ?? {} }); }).catch(() => undefined);
    return () => { live = false; };
  }, [seenKey]);
  const keyed = useMemo(() => [{ key: "expiry", count: c.expiry }, { key: "lowStock", count: c.lowStock }], [c.expiry, c.lowStock]);
  const fresh = unclearedAlerts(keyed, seen?.key === seenKey ? seen.value : null);
  const freshTotal = fresh.reduce((n, a) => n + a.count, 0);
  const clearAll = useCallback(() => {
    if (!seenKey) return;
    const value = seenFrom(keyed);
    setSeen({ key: seenKey, value });
    void cachePut(seenKey, value).catch(() => undefined);
  }, [seenKey, keyed]);
  const value = useMemo<Attention>(() => ({
    ...c,
    alerts: freshTotal,
    alertsCleared: freshTotal === 0 && c.expiry + c.lowStock > 0,
    clearAlerts: clearAll,
    approvals: c.purchaseOrders + c.adjustments,
    refresh: () => void load().catch(() => undefined),
  }), [c, load, freshTotal, clearAll]);
  return <Ctx.Provider value={value}>{children}<SaleToast note={saleNote} onDone={clearNote} /></Ctx.Provider>;
}

export const useAttention = () => useContext(Ctx);

function SaleToast({ note, onDone }: { note: { id: string; text: string } | null; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const y = useRef(new Animated.Value(-120)).current;
  useEffect(() => {
    if (!note) return;
    Animated.spring(y, { toValue: 0, useNativeDriver: true, friction: 8 }).start();
    const t = setTimeout(() => Animated.timing(y, { toValue: -120, duration: 220, useNativeDriver: true }).start(onDone), 4500);
    return () => clearTimeout(t);
  }, [note, y, onDone]);
  if (!note) return null;
  return (
    <Animated.View pointerEvents="box-none" style={{ position: "absolute", left: 12, right: 12, top: insets.top + 8, transform: [{ translateY: y }] }}>
      <Pressable accessibilityRole="button" accessibilityLiveRegion="polite" onPress={() => { onDone(); router.push(`/sale/${note.id}`); }}
        style={{ backgroundColor: "#2F3532", borderRadius: 14, paddingVertical: 12, paddingHorizontal: 16, elevation: 8 }}>
        <Text style={{ color: colors.white, fontWeight: "600" }}>{note.text}</Text>
        <Text style={{ color: "rgba(255,255,255,0.7)", fontSize: 12, marginTop: 2 }}>Tap to view the sale</Text>
      </Pressable>
    </Animated.View>
  );
}
