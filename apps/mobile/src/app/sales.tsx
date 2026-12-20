import { useCallback, useEffect, useState } from "react";
import { useStable } from "@/lib/use-stable";
import { ActivityIndicator, FlatList, Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { formatMoney } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Banner, Card, Empty, Pill, s } from "@/components/ui";
import { colors, spacing, fmtDateTime } from "@/lib/theme";
import { LabelText } from "@/components/info";

type Sale = { id: string; sale_number: string; sold_at: string; total: number; refunded_total: number; status: string; customer_id: string | null; customers: { full_name: string } | null; sale_items: { line_no: number; product_name: string; quantity: number }[]; payments: { method_kind: string; amount: number; status: string }[] };

const tone = (status: string): "success" | "warning" | "danger" | "neutral" => status === "completed" ? "success" : status === "partially_refunded" ? "warning" : status === "refunded" || status === "voided" ? "danger" : "neutral";

export default function SalesHistory() {
  const { org, branch, branches, can } = useSession();
  const [rows, setRows] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scope = useStable((branch ? [branch.id] : branches.map((b) => b.id)).filter((id) => can("sales.view", id)));
  const load = useCallback(async () => {
    if (!org) return;
    if (!scope.length) { setRows([]); setError("Your role does not have sales history access in this branch."); return; }
    setLoading(true); setError(null);
    const { data, error: e } = await supabase.from("sales").select("id, sale_number, sold_at, total, refunded_total, status, customer_id, customers(full_name), sale_items(line_no, product_name, quantity), payments(method_kind, amount, status)").eq("org_id", org.id).in("branch_id", scope).order("sold_at", { ascending: false }).limit(100);
    if (e) setError(e.message); else setRows((data ?? []) as unknown as Sale[]);
    setLoading(false);
  }, [org, scope.join(":")]);
  useEffect(() => { void load(); }, [load]);
  return <View style={{ flex: 1, padding: spacing.screen, paddingBottom: 90 }}>
    <LabelText style={s.title}>Sales history</LabelText><Text style={s.small}>{branch?.name ?? "All permitted branches"} · latest 100 transactions</Text>
    {error ? <Banner text={error} tone="warning"/> : null}
    <View style={{ flexDirection: "row", justifyContent: "space-between", marginVertical: 10 }}><Text style={s.muted}>{rows.length} transactions</Text>{loading ? <ActivityIndicator color={colors.accent}/> : null}</View>
    <FlatList data={rows} keyExtractor={(item) => item.id} refreshing={loading} onRefresh={() => void load()} contentContainerStyle={{ gap: 8, paddingBottom: 12 }} ListEmptyComponent={<Card><Empty text={loading ? "Loading transactions…" : error ? "Could not load sales. Pull to retry." : "No sales in this branch."}/></Card>} renderItem={({ item }) => <Pressable accessibilityRole="button" onPress={() => router.push(`/sale/${item.id}`)}><Card style={{ paddingVertical: 13 }}><View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><Text style={{ color: colors.fg, fontWeight: "800", fontSize: 15 }}>{item.sale_number}</Text><Pill tone={tone(item.status)}>{item.status.replace(/_/g, " ")}</Pill></View><Text style={{ color: colors.fg, marginTop: 7 }}>{[...item.sale_items].sort((x, y) => x.line_no - y.line_no).map((i) => `${i.product_name} × ${Number(i.quantity)}`).join(", ") || "No items"}</Text><Text style={[s.small, { marginTop: 3 }]}>{item.customers?.full_name ?? "Walk-in customer"}</Text><View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 7 }}><Text style={s.small}>{fmtDateTime(item.sold_at)} · {item.payments.map((p) => p.method_kind).filter((v, i, a) => a.indexOf(v) === i).join(" + ") || "Payment"}</Text><Text style={{ color: colors.fg, fontWeight: "700" }}>{formatMoney(item.total, org?.currency_code ?? "UGX")}</Text></View>{item.refunded_total > 0 ? <Text style={{ color: colors.warning, marginTop: 5 }}>Refunded {formatMoney(item.refunded_total, org?.currency_code ?? "UGX")}</Text> : null}</Card></Pressable>}/>
  </View>;
}
