import { AccessNotice, useOrgAccess } from "@/lib/access";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { businessDate, formatMoney } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { fetchCached } from "@/lib/cache";
import { Banner, Empty, Pill, s } from "@/components/ui";
import { Icon, type IconName } from "@/components/icons";
import { useAttention } from "@/lib/attention";
import { colors, spacing, fmtDateTime } from "@/lib/theme";
import { tap } from "@/lib/feedback";
import { HolidayCard } from "@/components/holiday";
import { ArtView, FestiveGarland, FestiveOrnament } from "@/components/festive-art";
import { FESTIVE_SET } from "@pharmaxis/core";
import { useHolidayTheme } from "@/lib/holiday";
import { LabelText } from "@/components/info";

interface Day { day: string; sales: number; transactions: number; items?: number }
interface Summary {
  sales_count: number;
  gross_sales: number;
  expiring_critical: number;
  expired_batches: number;
  low_stock_products: number;
  daily: Day[];
}

export default function Home() {
  const { org, branch, can, session } = useSession();
  const access = useOrgAccess();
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
  const att = useAttention();
  const holiday = useHolidayTheme();
  const festive = holiday.enabled;
  const season = festive ? holiday.season : null;
  const festiveEdge = festive ? { borderTopWidth: 2, borderTopColor: "#C9A85C" } : null;
  const first = ((session?.user.user_metadata?.full_name as string | undefined) || session?.user.email || "").split(/[\s@]+/)[0] ?? "";
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const initials = ((session?.user.user_metadata?.full_name as string | undefined) || session?.user.email || "?").split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
  const canSell = can("sales.create", branch?.id ?? null);
  const chips: { title: string; icon: IconName; onPress: () => void; allowed: boolean }[] = [
    { title: "Scan", icon: "scan" as IconName, onPress: () => router.push("/scan"), allowed: canSell || can("inventory.view", branch?.id ?? null) },
    { title: "Receive", icon: "truck" as IconName, onPress: () => router.push("/orders"), allowed: can("purchasing.view", branch?.id ?? null) },
    { title: "Low stock", icon: "box" as IconName, onPress: () => router.push("/alerts"), allowed: can("inventory.view", branch?.id ?? null) },
    { title: "Reports", icon: "chart" as IconName, onPress: () => router.push("/reports"), allowed: can("reports.view", branch?.id ?? null) || can("finance.view", branch?.id ?? null) },
    { title: att.alerts ? `Alerts ${att.alerts}` : "Alerts", icon: "bell" as IconName, onPress: () => router.push("/alerts"), allowed: can("inventory.view", branch?.id ?? null) },
  ].filter((c) => c.allowed);
  const kpis = [
    { label: "Products sold", value: today ? Number(today.items ?? today.transactions).toLocaleString("en-UG") : "—", icon: "receipt" as IconName },
    { label: "Expiring soon", value: String(summary?.expiring_critical ?? "—"), icon: "clock" as IconName, tone: (summary?.expiring_critical ?? 0) > 0 ? colors.warning : undefined },
    { label: "Expired in stock", value: String(summary?.expired_batches ?? "—"), icon: "alert" as IconName, tone: (summary?.expired_batches ?? 0) > 0 ? colors.danger : undefined },
    { label: "Low stock", value: String(summary?.low_stock_products ?? "—"), icon: "box" as IconName, tone: (summary?.low_stock_products ?? 0) > 0 ? colors.warning : undefined },
  ];

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: spacing.screen, paddingTop: 6, paddingBottom: 150, gap: 14 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => { void load(); att.refresh(); }} tintColor={colors.accent} colors={[colors.accent]} />}
      >
        <Pressable accessibilityRole="search" accessibilityLabel="Search medicines" onPress={() => router.navigate("/(tabs)/inventory")} style={{ height: 54, borderRadius: 28, backgroundColor: colors.surface2, flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 18, paddingRight: 8 }}>
          <Icon name="search" color={colors.muted} size={20} />
          <Text style={{ flex: 1, color: colors.muted, fontSize: 16 }}>Search medicines</Text>
          <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" }}><Text style={{ color: colors.white, fontWeight: "700", fontSize: 13 }}>{initials}</Text></View>
        </Pressable>
        <AccessNotice banner={access} />
        {season ? <FestiveGarland season={season} /> : null}
        <View style={{ marginTop: 2 }}>
          {season ? <ArtView name={FESTIVE_SET[season].hat} width={26} style={{ position: "absolute", left: -9, top: -13, transform: [{ rotate: "-22deg" }], zIndex: 1 }} /> : null}
          <Text style={{ color: colors.fg, fontSize: 26, fontWeight: "500" }}>{greet}{first ? `, ${first}` : ""}</Text>
          {season ? <Text style={{ color: "#8A6A2C", fontSize: 12.5, fontWeight: "700", letterSpacing: 0.4 }}>{FESTIVE_SET[season].eyebrow}</Text> : null}
        </View>
        <HolidayCard firstName={first || undefined} />
        {chips.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ gap: 8 }}>
          {chips.map((c) => <Pressable key={c.title} accessibilityRole="button" onPress={c.onPress} style={{ height: 36, flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 10, paddingRight: 14, borderRadius: 8, borderWidth: 1, borderColor: colors.outline }}>
            <Icon name={c.icon} color={colors.accent} size={18} />
            <Text style={{ color: colors.fg, fontSize: 14, fontWeight: "600" }}>{c.title}</Text>
          </Pressable>)}
        </ScrollView> : null}
        {data && !data.live ? <Banner text={`Offline · showing cached data from ${fmtDateTime(data.fetchedAt)}`} /> : null}
        {error && !summary ? <Banner text={error} tone="danger" /> : null}

        <View style={[{ backgroundColor: colors.accentSoft, borderRadius: 24, padding: 18, overflow: "hidden" }, festiveEdge]}>
          {season === "christmas" ? <ArtView name="snowCap" width={150} height={16} style={{ position: "absolute", top: 0, right: 0 }} /> : null}
          <Text style={{ color: colors.onAccentSoft, fontSize: 13, fontWeight: "600" }}>Sold today · {branch?.name ?? "All branches"}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: colors.onAccentSoft, fontSize: 34, fontWeight: "600", letterSpacing: -0.5, marginTop: 4, fontVariant: ["tabular-nums"] }}>{today ? money(Number(today.sales)) : loading ? "…" : "—"}</Text>
          <View style={{ height: 56, flexDirection: "row", alignItems: "flex-end", gap: 6, marginTop: 12 }}>
            {days.map((item, i) => {
              const height = Math.max(5, Math.round((Number(item.sales) / maxSales) * 52));
              return <View key={item.day} accessibilityLabel={`${item.day}: ${money(Number(item.sales))}`} style={{ flex: 1, height, borderRadius: 6, backgroundColor: i === days.length - 1 ? colors.accent : "rgba(12,63,45,0.22)" }} />;
            })}
          </View>
          <Text style={{ color: colors.onAccentSoft, opacity: 0.8, fontSize: 12, marginTop: 6 }}>Last 7 days</Text>
        </View>

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {kpis.map((k, i) => <View key={k.label} style={[{ width: "48.4%", backgroundColor: colors.surface2, borderRadius: 18, padding: 14, gap: 8, overflow: "hidden" }, festiveEdge]}>
            {season ? <FestiveOrnament season={season} index={i} /> : null}
            <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.white, alignItems: "center", justifyContent: "center" }}><Icon name={k.icon} color={k.tone ?? colors.accent} size={18} /></View>
            <Text style={{ color: k.tone ?? colors.fg, fontSize: 22, fontWeight: "600", fontVariant: ["tabular-nums"] }}>{k.value}</Text>
            <LabelText style={{ color: colors.muted, fontSize: 12.5 }}>{k.label}</LabelText>
          </View>)}
        </View>

        <View style={{ gap: 4 }}>
          <Text style={{ color: colors.fg, fontSize: 16, fontWeight: "600", marginBottom: 4 }}>Expiry and stock</Text>
          {alerts.length ? alerts.map((item) => <Pressable key={item.label} accessibilityRole="button" onPress={() => router.push("/alerts")} style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, marginBottom: 6 }}>
            <Icon name={item.tone === "danger" ? "alert" : "clock"} color={item.tone === "danger" ? colors.danger : colors.warning} size={20} />
            <Text style={{ flex: 1, color: colors.fg, fontSize: 15 }}>{item.label}</Text>
            <Pill tone={item.tone}>{item.count} {item.count === 1 ? "item" : "items"}</Pill>
            <Icon name="chevron" color={colors.muted} size={18} />
          </Pressable>) : <Text style={s.small}>{loading ? "Checking stock alerts…" : summary ? "No stock alerts for this branch." : "Stock alerts will appear here."}</Text>}
        </View>
        {!days.length && !loading ? <Empty text="No sales data for this week." /> : null}
      </ScrollView>
      {canSell ? <Pressable accessibilityRole="button" accessibilityLabel="New sale" onPress={() => { tap(); router.navigate("/(tabs)/pos"); }} style={({ pressed }) => ({ position: "absolute", right: 16, bottom: 96, height: 56, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 18, borderRadius: 16, backgroundColor: pressed ? "#B4E2CA" : colors.accentSoft, elevation: 6, shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } })}>
        <Icon name="cart" color={colors.onAccentSoft} size={20} />
        <Text style={{ color: colors.onAccentSoft, fontSize: 15, fontWeight: "600" }}>New sale</Text>
      </Pressable> : null}
    </View>
  );
}
