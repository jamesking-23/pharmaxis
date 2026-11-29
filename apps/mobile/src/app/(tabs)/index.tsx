import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { businessDate, formatMoney } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { fetchCached } from "@/lib/cache";
import { Banner, Card, Empty, Stat, s } from "@/components/ui";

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
  useEffect(() => {
    void load();
  }, [load]);
  const m = (n: number | null | undefined) => formatMoney(n ?? null, org?.currency_code ?? "UGX");
  const d = data?.value;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <Text style={s.muted}>{branch?.name ?? "All branches"} · Today</Text>
      {data && !data.live ? <Banner text={`Offline — showing data from ${new Date(data.fetchedAt).toLocaleString("en-GB")}`} /> : null}
      {error && !d ? <Banner text={error} tone="danger" /> : null}
      {d ? (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
            <Stat label="Sales today" value={m(d.gross_sales)} sub={`${d.sales_count} transactions`} />
            {d.gross_profit != null ? <Stat label="Gross profit" value={m(d.gross_profit)} /> : <Stat label="Refunds" value={m(d.refunds)} />}
            {d.inventory_value != null ? <Stat label="Stock value (cost)" value={m(d.inventory_value)} /> : null}
            {d.payables_due != null ? <Stat label="Supplier payables" value={m(d.payables_due)} /> : null}
            <Stat label="Expiring ≤ 30 days" value={String(d.expiring_critical)} tone={d.expiring_critical ? "warning" : undefined} />
            <Stat label="Expired on hand" value={String(d.expired_batches)} tone={d.expired_batches ? "danger" : undefined} />
            <Stat label="Low stock" value={String(d.low_stock_products)} tone={d.low_stock_products ? "warning" : undefined} />
          </View>
          <Card>
            <Text style={s.title}>Top products today</Text>
            {d.top_products.length === 0 ? <Empty text="No sales yet today" /> : d.top_products.slice(0, 5).map((p) => (
              <View key={p.product_name} style={s.row}><Text style={{ flex: 1 }}>{p.product_name}</Text><Text style={s.muted}>{m(p.revenue)}</Text></View>
            ))}
          </Card>
          {d.branches.length > 1 ? (
            <Card>
              <Text style={s.title}>Branch performance</Text>
              {d.branches.map((b) => <View key={b.name} style={s.row}><Text>{b.name}</Text><Text style={s.muted}>{m(b.sales)}</Text></View>)}
            </Card>
          ) : null}
        </>
      ) : null}
    </ScrollView>
  );
}
