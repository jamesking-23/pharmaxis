import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { fetchCached } from "@/lib/cache";
import { Banner, Card, Empty, Pill, s } from "@/components/ui";
import { colors, spacing } from "@/lib/theme";

type Row = { product_id: string; branch_id: string; name: string; sku: string; generic_name: string | null; base_unit: string; qty_sellable: number; qty_restricted: number; reorder_level: number; next_expiry: string | null; expired: boolean; expiring: boolean };
type Filter = "All" | "Low stock" | "Expiring" | "Expired";
const FILTERS: Filter[] = ["All", "Low stock", "Expiring", "Expired"];

export default function Inventory() {
  const { org, branch, branches, can } = useSession();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("All");
  const [rows, setRows] = useState<Row[]>([]);
  const [meta, setMeta] = useState<{ live: boolean; fetchedAt: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scope = useMemo(() => (branch ? [branch.id] : branches.map((b) => b.id)).filter((id) => can("inventory.view", id)), [branch, branches, can]);
  const load = useCallback(async () => {
    if (!org) return;
    setLoading(true);
    setError(null);
    const term = q.replace(/[,()*:%\\"']/g, " ").trim();
    if (!scope.length) { setRows([]); setLoading(false); return; }
    try {
      const res = await fetchCached(`inv-v2:${org.id}:${scope.join(",")}:${term}`, async () => {
        let query = supabase.from("v_stock_levels").select("product_id, branch_id, name, sku, generic_name, base_unit, qty_sellable, qty_restricted, reorder_level, next_expiry").eq("org_id", org.id).in("branch_id", scope).order("name").limit(200);
        if (term) query = query.or(`name.ilike.%${term}%,sku.ilike.%${term}%,generic_name.ilike.%${term}%`);
        const [stock, expiryReports] = await Promise.all([
          query,
          Promise.all(scope.filter((id) => can("inventory.view", id)).map((id) => supabase.rpc("report_expiry", { p_org: org.id, p_branch: id, p_days: 30 }))),
        ]);
        if (stock.error) throw stock.error;
        const reports = expiryReports.flatMap((r) => { if (r.error) throw r.error; return r.data ?? []; });
        const expiredIds = new Set(reports.filter((r) => r.days_to_expiry <= 0).map((r) => r.product_id));
        const expiringIds = new Set(reports.filter((r) => r.days_to_expiry > 0).map((r) => r.product_id));
        return (stock.data ?? []).map((r) => ({ ...r, expired: expiredIds.has(r.product_id), expiring: expiringIds.has(r.product_id) })) as Row[];
      });
      setRows(res.value);
      setMeta(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load inventory");
      setRows([]);
    } finally { setLoading(false); }
  }, [q, org, scope, can]);
  useEffect(() => { const timer = setTimeout(() => void load(), 220); return () => clearTimeout(timer); }, [load]);
  const branchName = useMemo(() => new Map(branches.map((b) => [b.id, b.name])), [branches]);
  const visible = useMemo(() => rows.filter((r) => {
    if (filter === "Low stock") return r.reorder_level > 0 && r.qty_sellable <= r.reorder_level;
    if (filter === "Expired") return r.expired;
    if (filter === "Expiring") return r.expiring;
    return true;
  }), [rows, filter]);
  return (
    <View style={{ flex: 1, padding: spacing.screen, paddingBottom: 102 }}>
      <Text style={[s.title, { fontSize: 20, marginBottom: 10 }]}>Inventory</Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <TextInput style={[s.input, { flex: 1, minWidth: 0, height: 42, borderRadius: 24, paddingHorizontal: 14 }]} placeholder="Search products" placeholderTextColor={colors.muted} value={q} onChangeText={setQ} accessibilityLabel="Search inventory" returnKeyType="search" />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 10 }}>
        {FILTERS.map((f) => <Pressable key={f} onPress={() => setFilter(f)} accessibilityRole="button" accessibilityState={{ selected: filter === f }} style={{ paddingHorizontal: 13, minHeight: 32, justifyContent: "center", borderRadius: 18, backgroundColor: filter === f ? colors.accent : "transparent", borderColor: filter === f ? colors.accent : colors.line, borderWidth: 1 }}><Text style={{ color: filter === f ? colors.onAccent : colors.fg, fontWeight: "700", fontSize: 11 }}>{f === "Low stock" ? "Low" : f}</Text></Pressable>)}
      </ScrollView>
      {meta && !meta.live ? <Banner text={`Offline · cached ${new Date(meta.fetchedAt).toLocaleString("en-GB")}. Quantities may be out of date.`} /> : null}
      {error ? <Banner text={error} tone="danger" /> : null}
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 2 }}><Text style={[s.small, { marginTop: 0 }]}>{branch?.name ?? "All branches"}</Text>{loading ? <ActivityIndicator size="small" color={colors.accent} /> : null}</View>
      <FlatList
        data={visible}
        keyExtractor={(r) => `${r.product_id}:${r.branch_id}`}
        refreshing={loading}
        onRefresh={() => void load()}
        contentContainerStyle={{ gap: 8, paddingBottom: 10 }}
        ListEmptyComponent={<Card><Empty text={error ? "Inventory could not be loaded. Pull to retry." : loading ? "Loading products…" : !scope.length ? "Your role does not have inventory access at the selected branch." : "No products match this search and filter."} /></Card>}
        renderItem={({ item }) => {
          const low = item.reorder_level > 0 && item.qty_sellable <= item.reorder_level;
          const expired = item.expired;
          const expiring = item.expiring;
          const tone = expired ? "danger" : low ? "warning" : "success";
          return <Pressable accessibilityRole="button" accessibilityLabel={`${item.name}, ${item.qty_sellable} ${item.base_unit} sellable`} onPress={() => router.push(`/product/${item.product_id}`)} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={{ fontWeight: "700", color: colors.fg, fontSize: 13 }}>{item.name}</Text><Text numberOfLines={1} style={[s.small, { marginTop: 1, fontSize: 10 }]}>{item.qty_sellable} sellable · {branchName.get(item.branch_id) ?? "Branch"}{item.next_expiry ? ` · exp ${item.next_expiry}` : ""}</Text></View>
              <Pill tone={expired ? "danger" : expiring ? "warning" : low ? "warning" : "success"}>{expired ? "Expired" : expiring ? "Expiring" : low ? "Low stock" : "In stock"}</Pill>
            </View>
          </Pressable>;
        }}
      />
    </View>
  );
}
