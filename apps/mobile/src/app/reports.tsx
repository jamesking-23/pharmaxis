import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import * as Print from "expo-print";
import { businessDate, businessReportHtml, formatMoney, parseDbError, productsSold, reportHighlights, type BusinessReport } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { fetchCached } from "@/lib/cache";
import { Banner, Button, Card, s } from "@/components/ui";
import { Icon } from "@/components/icons";
import { colors, fmtDate, fmtDateTime } from "@/lib/theme";
import { LabelText } from "@/components/info";

type Period = "today" | "yesterday" | "7d" | "30d" | "month";
const PERIODS: { key: Period; label: string }[] = [
  { key: "today", label: "Today" }, { key: "yesterday", label: "Yesterday" }, { key: "7d", label: "7 days" }, { key: "30d", label: "30 days" }, { key: "month", label: "This month" },
];
const shift = (iso: string, days: number) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
function range(p: Period, today: string): [string, string] {
  if (p === "today") return [today, today];
  if (p === "yesterday") return [shift(today, -1), shift(today, -1)];
  if (p === "7d") return [shift(today, -6), today];
  if (p === "30d") return [shift(today, -29), today];
  return [`${today.slice(0, 8)}01`, today];
}
const n = (v: unknown) => Number(v ?? 0);

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <Card style={{ gap: 8 }}><LabelText style={[s.sectionTitle, { fontSize: 16 }]}>{title}</LabelText>{children}</Card>;
}
function Line({ left, right, sub, tone }: { left: string; right: string; sub?: string; tone?: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.line }}>
      <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={{ color: colors.fg, fontSize: 14 }}>{left}</Text>{sub ? <Text style={s.small}>{sub}</Text> : null}</View>
      <Text style={{ color: tone ?? colors.fg, fontWeight: "600", fontVariant: ["tabular-nums"] }}>{right}</Text>
    </View>
  );
}

/** The owner's complete picture for a period, viewable in the app and exportable as PDF. */
export default function Reports() {
  const { org, branch, canAnywhere } = useSession();
  const [period, setPeriod] = useState<Period>("today");
  const [data, setData] = useState<{ value: BusinessReport; live: boolean; fetchedAt: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const allowed = canAnywhere("reports.view") || canAnywhere("finance.view");
  const load = useCallback(async () => {
    if (!org || !allowed) return;
    setLoading(true);
    const [from, to] = range(period, businessDate(new Date(), org.timezone));
    try {
      setData(await fetchCached(`biz:${org.id}:${branch?.id ?? "all"}:${from}:${to}`, async () => {
        const { data: r, error: e } = await supabase.rpc("business_report", { p_org: org.id, p_branch: (branch?.id ?? null) as string, p_from: from, p_to: to });
        if (e) throw e;
        return r as unknown as BusinessReport;
      }));
      setError(null);
    } catch (e) { setError(parseDbError(e).message); } finally { setLoading(false); }
  }, [org, branch?.id, period, allowed]);
  useEffect(() => { void load(); }, [load]);
  const r = data?.value;
  const m = (v: unknown) => formatMoney(n(v), r?.organisation.currency ?? org?.currency_code ?? "UGX");
  const exportPdf = async () => { if (r) await Print.printAsync({ html: businessReportHtml(r) }).catch(() => undefined); };

  if (!allowed) return <View style={{ padding: 16 }}><Banner text="Reports are available to owners and managers." /></View>;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} colors={[colors.accent]} />}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ gap: 8 }}>
        {PERIODS.map((p) => <Pressable key={p.key} accessibilityRole="radio" accessibilityState={{ checked: period === p.key }} onPress={() => setPeriod(p.key)} style={{ height: 36, paddingHorizontal: 14, borderRadius: 8, justifyContent: "center", borderWidth: 1, borderColor: period === p.key ? colors.accentSoft : colors.outline, backgroundColor: period === p.key ? colors.accentSoft : "transparent" }}><Text style={{ color: period === p.key ? colors.onAccentSoft : colors.fg, fontWeight: "600" }}>{p.label}</Text></Pressable>)}
      </ScrollView>
      <Text style={s.small}>{branch?.name ?? "All branches"}{r ? ` · ${r.from === r.to ? r.from : `${r.from} to ${r.to}`}` : ""}</Text>
      {data && !data.live ? <Banner text={`Offline · showing the report saved ${fmtDateTime(data.fetchedAt)}`} /> : null}
      {error ? <Banner text={error} tone="danger" /> : null}
      {!r ? (loading ? <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} /> : null) : (
        <>
          <View style={{ backgroundColor: colors.accentSoft, borderRadius: 24, padding: 18, gap: 4 }}>
            <Text style={{ color: colors.onAccentSoft, fontWeight: "600" }}>Products sold</Text>
            <Text style={{ color: colors.onAccentSoft, fontSize: 32, fontWeight: "600" }} adjustsFontSizeToFit numberOfLines={1}>{productsSold(r.sales).toLocaleString("en-UG")}</Text>
            <Text style={{ color: colors.onAccentSoft }}>worth {m(r.sales.total)}{r.profit ? ` · profit ${m(r.profit.gross_profit)} (${n(r.profit.margin_pct)}%)` : ""}</Text>
          </View>
          <Section title="At a glance">{reportHighlights(r).map((h, i) => <View key={i} style={{ flexDirection: "row", gap: 8 }}><Text style={{ color: colors.accent }}>•</Text><Text style={{ flex: 1, color: colors.fg, lineHeight: 20 }}>{h}</Text></View>)}</Section>
          <Section title="Top products">{r.top_products.length ? r.top_products.map((p, i) => <Line key={p.product_id} left={`${i + 1}. ${p.name}`} sub={`${n(p.qty)} ${p.unit} · ${n(p.sales)} sales${p.profit != null ? ` · profit ${m(p.profit)}` : ""}`} right={m(p.revenue)} />) : <LabelText style={s.small}>No sales in this period.</LabelText>}</Section>
          <Section title="Payments">{r.payments.length ? r.payments.map((p) => <Line key={p.name} left={p.name} sub={`${n(p.count)} payments`} right={m(p.amount)} />) : <LabelText style={s.small}>No payments.</LabelText>}</Section>
          <Section title="Staff">{r.staff.map((st, i) => <Line key={i} left={st.name ?? "—"} sub={`${productsSold(st).toLocaleString("en-UG")} products sold · discounts ${m(st.discounts)}${n(st.price_overrides) ? ` · ${n(st.price_overrides)} price changes` : ""}${n(st.refunds) ? ` · ${n(st.refunds)} refunds` : ""}`} right={m(st.total)} />)}{!r.staff.length ? <LabelText style={s.small}>No sales.</LabelText> : null}</Section>
          <Section title="Cash tills">
            <Line left="Variance on closed tills" right={m(r.cash.total_variance)} tone={n(r.cash.total_variance) ? colors.danger : undefined} />
            <Line left="Tills open now" right={String(n(r.cash.open_now))} />
            {r.cash.sessions.slice(0, 5).map((c) => <Line key={c.session_number} left={`${c.session_number} · ${c.cashier ?? ""}`} right={m(c.variance)} tone={n(c.variance) ? colors.danger : undefined} />)}
          </Section>
          <Section title="Stock">
            {r.stock.value != null ? <Line left="Stock value (cost)" right={m(r.stock.value)} /> : null}
            <Line left="Out of stock" right={String(n(r.stock.out_of_stock))} tone={n(r.stock.out_of_stock) ? colors.warning : undefined} />
            {r.stock.expired.map((b) => <Line key={`x${b.batch_number}${b.name}`} left={`Expired: ${b.name}`} sub={`Batch ${b.batch_number} · ${fmtDate(b.expiry_date)}`} right={`${n(b.qty)} ${b.unit}`} tone={colors.danger} />)}
            {r.stock.low.slice(0, 8).map((p) => <Line key={p.product_id} left={p.name} sub={`Reorder at ${n(p.reorder_level)}`} right={`${n(p.qty)} ${p.unit}`} tone={colors.warning} />)}
            {r.stock.expiring.slice(0, 8).map((b) => <Line key={`e${b.batch_number}${b.name}`} left={b.name} sub={`Batch ${b.batch_number} · expires ${fmtDate(b.expiry_date)}`} right={`${n(b.qty)} ${b.unit}`} />)}
            {r.slow_movers.length ? <Text style={[s.small, { marginTop: 6 }]}>Not selling: {r.slow_movers.slice(0, 6).map((p) => p.name).join(", ")}</Text> : null}
          </Section>
          <Section title="Losses & purchasing">
            <Line left="Disposals / adjustments / stocktake losses" right={`${n(r.shrinkage.disposals)} / ${n(r.shrinkage.adjustments_out)} / ${n(r.shrinkage.stocktake_losses)}`} />
            {r.shrinkage.value != null ? <Line left="Value lost" right={m(r.shrinkage.value)} /> : null}
            <Line left="Deliveries received" right={String(n(r.purchasing.receipts))} />
            <Line left="Open purchase orders" right={String(n(r.purchasing.open_orders))} />
            {r.purchasing.payables != null ? <Line left="Owed to suppliers" right={m(r.purchasing.payables)} sub={n(r.purchasing.payables_overdue) ? `${m(r.purchasing.payables_overdue)} overdue` : undefined} /> : null}
            {r.expenses != null ? <Line left="Expenses" right={m(r.expenses)} /> : null}
          </Section>
          <Button title="Export PDF" onPress={exportPdf} />
          <Pressable accessibilityRole="button" onPress={() => router.push("/report-tables")} style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 12 }}>
            <Text style={{ color: colors.accent, fontWeight: "600" }}>Detailed report tables</Text><Icon name="chevron" color={colors.accent} size={18} />
          </Pressable>
        </>
      )}
    </ScrollView>
  );
}
