import { useCallback, useEffect, useState } from "react";
import { useStable } from "@/lib/use-stable";
import { ActivityIndicator, FlatList, Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { formatMoney } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Banner, Button, Card, Empty, Pill, s } from "@/components/ui";
import { colors, spacing, fmtDate } from "@/lib/theme";
import { LabelText } from "@/components/info";

type Order = { id: string; po_number: string; status: string; order_date: string; expected_date: string | null; notes: string | null; suppliers: { name: string } | null; purchase_order_lines: { qty_ordered: number; qty_received: number; unit_cost_estimate?: number }[] };
const tone = (status: string): "success" | "warning" | "danger" | "neutral" => status === "approved" || status === "received" ? "success" : status === "pending_approval" || status === "partially_received" ? "warning" : status === "cancelled" ? "danger" : "neutral";

export default function Orders() {
  const { org, branch, branches, can } = useSession();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const visibleBranches = useStable((branch ? [branch.id] : branches.map((b) => b.id)).filter((id) => can("purchasing.view", id)));
  const mayViewCosts = visibleBranches.length > 0 && visibleBranches.every((id) => can("inventory.view_costs", id));
  const mayCreate = branches.some((b) => (!branch || b.id === branch.id) && can("purchasing.create_po", b.id));
  const load = useCallback(async () => {
    if (!org) return;
    setLoading(true); setError(null);
    const scope = visibleBranches;
    if (!scope.length) { setOrders([]); setLoading(false); return; }
    const showCosts = scope.length > 0 && scope.every((id) => can("inventory.view_costs", id));
    const select = showCosts ? "id, po_number, status, order_date, expected_date, notes, suppliers(name), purchase_order_lines(qty_ordered, qty_received, unit_cost_estimate)" : "id, po_number, status, order_date, expected_date, notes, suppliers(name), purchase_order_lines(qty_ordered, qty_received)";
    const { data, error: e } = await supabase.from("purchase_orders").select(select).eq("org_id", org.id).in("branch_id", scope).order("created_at", { ascending: false }).limit(100);
    if (e) setError(e.message); else setOrders((data ?? []) as unknown as Order[]);
    setLoading(false);
  }, [org, visibleBranches]);
  useEffect(() => { void load(); }, [load]);
  const canSee = visibleBranches.length > 0;
  return <View style={{ flex: 1, padding: spacing.screen, paddingBottom: 24 }}>
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}><View style={{ flex: 1 }}><LabelText style={[s.title, { fontSize: 20 }]}>Orders</LabelText><Text style={s.small}>Purchase orders · {branch?.name ?? "All branches"}</Text></View><Pressable accessibilityRole="button" onPress={() => router.dismissTo("/(tabs)/more")} style={{ minHeight: 36, justifyContent: "center", paddingHorizontal: 11, backgroundColor: colors.cardSolid, borderRadius: 18, borderWidth: 1, borderColor: colors.line }}><Text style={{ color: colors.accent, fontSize: 11, fontWeight: "700" }}>Approvals</Text></Pressable></View>
    {mayCreate ? <View style={{ flexDirection: "row", gap: 8 }}><View style={{ flex: 1 }}><Button title="Reorder low stock" onPress={() => router.push("/purchase/new?reorder=1")}/></View><View style={{ flex: 1 }}><Button title="New order" variant="secondary" onPress={() => router.push("/purchase/new")}/></View></View> : null}
    {!canSee ? <Banner text="Your role does not have purchasing access." tone="warning"/> : null}{error ? <Banner text={error} tone="danger"/> : null}
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}><Text style={s.muted}>{orders.length} orders</Text>{loading ? <ActivityIndicator color={colors.accent}/> : null}</View>
    <FlatList data={orders} keyExtractor={(o) => o.id} refreshing={loading} onRefresh={() => void load()} contentContainerStyle={{ gap: 8, paddingBottom: 12 }} ListEmptyComponent={<Card><Empty text={loading ? "Loading purchase orders…" : error ? "Could not load purchase orders. Pull to retry." : "No purchase orders in this branch."}/></Card>} renderItem={({ item }) => {
      const total = item.purchase_order_lines.reduce((sum, line) => sum + (line.qty_ordered * Number(line.unit_cost_estimate ?? 0)), 0);
      const quantity = item.purchase_order_lines.reduce((sum, line) => sum + line.qty_ordered, 0);
      const received = item.purchase_order_lines.reduce((sum, line) => sum + line.qty_received, 0);
      return <Pressable accessibilityRole="button" onPress={() => router.push(`/purchase/${item.id}`)}><Card style={{ paddingVertical: 12, paddingHorizontal: 13, borderRadius: 16 }}><View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}><Text numberOfLines={1} style={{ flex: 1, color: colors.fg, fontSize: 13, fontWeight: "800" }}>{item.po_number}</Text><Pill tone={tone(item.status)}>{item.status.replace(/_/g, " ")}</Pill></View><Text numberOfLines={1} style={{ color: colors.fg, marginTop: 6, fontSize: 12 }}>{item.suppliers?.name ?? "Supplier"}</Text><View style={{ flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: 4, marginTop: 6 }}><Text style={[s.small, { marginTop: 0, fontSize: 10 }]}>{received}/{quantity} units · {item.expected_date ? `Due ${fmtDate(item.expected_date)}` : `Ordered ${fmtDate(item.order_date)}`}</Text>{mayViewCosts ? <Text style={{ color: colors.fg, fontWeight: "700", fontSize: 11 }}>{formatMoney(total, org?.currency_code ?? "UGX")}</Text> : null}</View></Card></Pressable>;
    }}/>
  </View>;
}
