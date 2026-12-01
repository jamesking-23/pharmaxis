import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { businessDate, formatMoney } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { fetchCached } from "@/lib/cache";
import { Banner, Card, Empty, Pill, SectionTitle, Stat, s } from "@/components/ui";
import { colors, spacing } from "@/lib/theme";

interface Summary { sales_count: number; gross_sales: number; gross_profit: number | null; inventory_value: number | null; payables_due: number | null; expiring_critical: number; expired_batches: number; low_stock_products: number; refunds: number; top_products: { product_name: string; revenue: number; qty: number }[]; branches: { name: string; sales: number }[] }

export default function Home() {
  const { org, branch } = useSession();
  const [data, setData] = useState<{ value: Summary; fetchedAt: string; live: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    if (!org) return;
    setLoading(true);
    const today = businessDate(new Date(), org.timezone);
    try {
      setData(await fetchCached(`dash:${org.id}:${branch?.id ?? "all"}`, async () => {
        const { data: d, error: e } = await supabase.rpc("dashboard_summary", { p_org: org.id, p_branch: (branch?.id ?? null) as string, p_from: today, p_to: today });
        if (e) throw e;
        return d as unknown as Summary;
      }));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the dashboard");
    }
    setLoading(false);
  }, [org, branch?.id]);
  useEffect(() => { void load(); }, [load]);
  const money = (n: number | null | undefined) => formatMoney(n ?? null, org?.currency_code ?? "UGX");
  const d = data?.value;
  const alerts = [
    { label: "Low stock", count: d?.low_stock_products ?? 0, tone: "warning" as const },
    { label: "Expiring ≤ 30 days", count: d?.expiring_critical ?? 0, tone: "warning" as const },
    { label: "Expired on hand", count: d?.expired_batches ?? 0, tone: "danger" as const },
  ];
  return (
    <ScrollView contentContainerStyle={{ padding: spacing.screen, paddingBottom: 128, gap: spacing.md }} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.accent} colors={[colors.accent]} />}>
      <View style={{ gap: 6, marginBottom: 2 }}>
        <Text style={[s.muted, { letterSpacing: 1.2, textTransform: "uppercase", fontSize: 10, fontWeight: "700" }]}>Pharmacy pulse · Today</Text>
        <Text style={s.title}>Good business starts here.</Text>
      </View>
      {data && !data.live ? <Banner text={`Offline · showing cached data from ${new Date(data.fetchedAt).toLocaleString("en-GB")}`} /> : null}
      {error && !d ? <Banner text={error} tone="danger" /> : null}
      {d ? <>
        <Card style={{ backgroundColor: colors.cardSolid, padding: 20, overflow: "hidden" }}>
          <Text style={{ color: colors.muted, fontSize: 12, fontWeight: "600" }}>Sales today</Text>
          <Text accessibilityLabel={`Sales today ${money(d.gross_sales)}`} style={{ color: colors.fg, fontSize: 31, fontWeight: "800", letterSpacing: -1.2, marginTop: 6, fontVariant: ["tabular-nums"] }}>{money(d.gross_sales)}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 }}>
            <Pill>{d.sales_count} transactions</Pill>
            <Text style={s.small}>Gross profit is shown separately below</Text>
          </View>
          <View style={{ position: "absolute", right: -44, top: -62, width: 150, height: 150, borderRadius: 80, backgroundColor: "rgba(78,227,164,0.10)" }} />
        </Card>

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          <Stat label="Gross profit" value={d.gross_profit != null ? money(d.gross_profit) : "—"} sub={d.gross_profit == null ? "Not available" : "Today · estimated from batch cost"} tone="success" />
          {d.inventory_value != null ? <Stat label="Inventory at cost" value={money(d.inventory_value)} /> : null}
          {d.payables_due != null ? <Stat label="Supplier payables" value={money(d.payables_due)} /> : null}
          <Stat label="Refunds" value={money(d.refunds)} />
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4 }}>
          <SectionTitle>Stock needing attention</SectionTitle>
          <Pressable accessibilityRole="button" onPress={() => router.push("/(tabs)/alerts")} hitSlop={8}><Text style={{ color: colors.accent, fontSize: 12, fontWeight: "700" }}>View alerts ›</Text></Pressable>
        </View>
        <Card style={{ paddingVertical: 4 }}>
          {alerts.map((item) => <View key={item.label} style={s.row}>
            <Text style={{ color: colors.fg, flex: 1, fontSize: 13 }}>{item.label}</Text>
            <Pill tone={item.tone}>{item.count} {item.count === 1 ? "item" : "items"}</Pill>
          </View>)}
        </Card>

        <SectionTitle style={{ marginTop: 4 }}>Today’s best sellers</SectionTitle>
        <Card style={{ paddingVertical: 4 }}>
          {d.top_products.length === 0 ? <Empty text="No sales yet today" /> : d.top_products.slice(0, 5).map((p, i) => <View key={p.product_name} style={s.row}>
            <View style={{ width: 28, height: 28, borderRadius: 10, backgroundColor: "rgba(78,227,164,0.12)", alignItems: "center", justifyContent: "center", marginRight: 10 }}><Text style={{ color: colors.accent, fontWeight: "700", fontSize: 11 }}>{i + 1}</Text></View>
            <View style={{ flex: 1 }}><Text style={{ color: colors.fg, fontWeight: "600", fontSize: 13 }}>{p.product_name}</Text><Text style={s.small}>{p.qty} sold</Text></View>
            <Text style={{ color: colors.fg, fontWeight: "700", fontVariant: ["tabular-nums"] }}>{money(p.revenue)}</Text>
          </View>)}
        </Card>

        {d.branches.length > 1 ? <><SectionTitle style={{ marginTop: 4 }}>Branch performance</SectionTitle><Card style={{ paddingVertical: 4 }}>
          {d.branches.map((b) => <View key={b.name} style={s.row}><Text style={{ color: colors.fg, flex: 1 }}>{b.name}</Text><Text style={{ color: colors.fg, fontWeight: "700", fontVariant: ["tabular-nums"] }}>{money(b.sales)}</Text></View>)}
        </Card></> : null}
      </> : !error ? <Card style={{ alignItems: "center", padding: 28 }}><Text style={s.muted}>Loading today’s pharmacy summary…</Text></Card> : null}
    </ScrollView>
  );
}
