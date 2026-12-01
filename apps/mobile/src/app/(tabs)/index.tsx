import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { businessDate, formatMoney } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { fetchCached } from "@/lib/cache";
import { Banner, Card, Empty, Pill, s } from "@/components/ui";
import { colors, spacing } from "@/lib/theme";

interface Day { day: string; sales: number; transactions: number }
interface Summary {
  sales_count: number;
  gross_sales: number;
  expiring_critical: number;
  expired_batches: number;
  low_stock_products: number;
  daily: Day[];
}

export default function Home() {
  const { org, branch, can } = useSession();
  const [data, setData] = useState<{ value: Summary; fetchedAt: string; live: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    if (!org) return;
    setLoading(true);
    const to = businessDate(new Date(), org.timezone);
    const start = new Date(`${to}T12:00:00Z`);
    start.setUTCDate(start.getUTCDate() - 6);
    const from = start.toISOString().slice(0, 10);
    try {
      setData(await fetchCached(`dash-v2:${org.id}:${branch?.id ?? "all"}:${from}`, async () => {
        const { data: summary, error: queryError } = await supabase.rpc("dashboard_summary", {
          p_org: org.id,
          p_branch: (branch?.id ?? null) as string,
          p_from: from,
          p_to: to,
        });
        if (queryError) throw queryError;
        return summary as unknown as Summary;
      }));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the dashboard");
    } finally {
      setLoading(false);
    }
  }, [org, branch?.id]);
  useEffect(() => { void load(); }, [load]);

  const summary = data?.value;
  const days = summary?.daily ?? [];
  const today = days[days.length - 1];
  const maxSales = Math.max(1, ...days.map((item) => Number(item.sales)));
  const alerts = [
    { label: "Expiring soon", count: summary?.expiring_critical ?? 0, tone: "warning" as const },
    { label: "Expired stock", count: summary?.expired_batches ?? 0, tone: "danger" as const },
    { label: "Low stock", count: summary?.low_stock_products ?? 0, tone: "warning" as const },
  ].filter((item) => item.count > 0);
  const money = (value: number) => formatMoney(value, org?.currency_code ?? "UGX");
  const actions = [
    { title: "New sale", icon: "＋", href: "/(tabs)/pos", allowed: can("sales.create", branch?.id ?? null) },
    { title: "Scan", icon: "⌗", href: "/(tabs)/scan", allowed: can("sales.create", branch?.id ?? null) },
    { title: "Stock", icon: "⬡", href: "/(tabs)/inventory", allowed: can("inventory.view", branch?.id ?? null) },
    { title: "New PO", icon: "▤", href: "/purchase/new", allowed: can("purchasing.create_po", branch?.id ?? null) },
  ].filter((item) => item.allowed);

  return (
    <ScrollView
      contentContainerStyle={{ padding: spacing.screen, paddingBottom: 112, gap: 12 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.accent} colors={[colors.accent]} />}
    >
      <Text style={[s.small, { marginTop: 0, fontSize: 11 }]}>Today · {branch?.name ?? "All branches"}</Text>
      {data && !data.live ? <Banner text={`Offline · showing cached data from ${new Date(data.fetchedAt).toLocaleString("en-GB")}`} /> : null}
      {error && !summary ? <Banner text={error} tone="danger" /> : null}
      <Card style={{ backgroundColor: colors.cardSolid, padding: 16, borderRadius: 18 }}>
        <Text style={[s.muted, { fontSize: 11, fontWeight: "600" }]}>Sales today</Text>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 4 }}>
          <Text numberOfLines={1} adjustsFontSizeToFit style={{ flexShrink: 1, color: colors.fg, fontSize: 29, fontWeight: "800", letterSpacing: -1, fontVariant: ["tabular-nums"] }}>{today ? money(Number(today.sales)) : "—"}</Text>
          <Pill>{today?.transactions ?? "—"} sales</Pill>
        </View>
      </Card>

      <Card style={{ padding: 12, borderRadius: 16 }}>
        <View style={{ height: 62, flexDirection: "row", alignItems: "flex-end", gap: 6 }}>
          {days.map((item) => {
            const height = Math.max(5, Math.round((Number(item.sales) / maxSales) * 52));
            return <View key={item.day} accessibilityLabel={`${item.day}: ${money(Number(item.sales))}`} style={{ flex: 1, height, borderRadius: 4, backgroundColor: colors.accent }} />;
          })}
          {!days.length ? <Empty text={loading ? "Loading sales…" : "No sales data for this week."} /> : null}
        </View>
        <Text style={[s.small, { marginTop: 6, fontSize: 10 }]}>Sales over the last 7 days</Text>
      </Card>

      {actions.length ? <View style={{ flexDirection: "row", gap: 8 }}>
        {actions.map((action) => <Pressable key={action.title} accessibilityRole="button" onPress={() => router.push(action.href as never)} style={{ flex: 1, minWidth: 0, minHeight: 50, borderRadius: 15, backgroundColor: colors.cardSolid, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center", gap: 2 }}>
          <Text style={{ color: colors.accent, fontSize: 17, fontWeight: "700" }}>{action.icon}</Text>
          <Text numberOfLines={1} style={{ color: colors.fg, fontSize: 9, fontWeight: "700" }}>{action.title}</Text>
        </Pressable>)}
      </View> : null}

      <View style={{ gap: 7 }}>
        <Text style={[s.small, { marginTop: 0, fontSize: 10, fontWeight: "800", letterSpacing: 0.8 }]}>NEEDS ATTENTION</Text>
        {alerts.length ? alerts.map((item) => <Pressable key={item.label} accessibilityRole="button" onPress={() => router.push("/(tabs)/alerts")} style={{ minHeight: 40, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, borderBottomWidth: 1, borderBottomColor: colors.line }}>
          <Text style={{ flex: 1, color: colors.fg, fontSize: 12, fontWeight: "600" }}>{item.label}</Text>
          <Pill tone={item.tone}>{item.count} {item.count === 1 ? "item" : "items"}</Pill>
        </Pressable>) : <Text style={s.small}>{loading ? "Checking stock alerts…" : summary ? "No stock alerts for this branch." : "Stock alerts will appear here."}</Text>}
      </View>
    </ScrollView>
  );
}
