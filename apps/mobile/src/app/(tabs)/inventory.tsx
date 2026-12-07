import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { packBreakdown, type PackUnit } from "@pharmaxis/core";
import { Icon } from "@/components/icons";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { fetchCached } from "@/lib/cache";
import { Banner, Card, Empty, Pill, s } from "@/components/ui";
import { Dropdown } from "@/components/pickers";
import { colors, spacing, fmtDate, fmtDateTime } from "@/lib/theme";
import { Input } from "@/components/info";

type Row = { packs?: PackUnit[]; product_id: string; branch_id: string; name: string; sku: string; generic_name: string | null; base_unit: string; qty_sellable: number; qty_restricted: number; reorder_level: number; next_expiry: string | null; expired: boolean; expiring: boolean };
type Filter = "All" | "Low stock" | "Out of stock" | "Expiring" | "Expired";
const FILTERS = (["All", "Low stock", "Out of stock", "Expiring", "Expired"] as Filter[]).map((f) => ({ value: f, label: f === "All" ? "All products" : f === "Expiring" ? "Expiring (30 days)" : f }));

export default function Inventory() {
  const { org, branch, branches, can, canAnywhere } = useSession();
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
      const res = await fetchCached(`inv-v3:${org.id}:${scope.join(",")}:${term}`, async () => {
        let query = supabase.from("v_branch_stock").select("product_id, branch_id, name, sku, generic_name, base_unit, qty_sellable, qty_restricted, reorder_level, next_expiry").eq("org_id", org.id).in("branch_id", scope).order("name").limit(200);
        if (term) query = query.or(`name.ilike.%${term}%,sku.ilike.%${term}%,generic_name.ilike.%${term}%`);
        const [stock, expiryReports] = await Promise.all([
          query,
          Promise.all(scope.filter((id) => can("inventory.view", id)).map((id) => supabase.rpc("report_expiry", { p_org: org.id, p_branch: id, p_days: 30 }))),
        ]);
        if (stock.error) throw stock.error;
        const reports = expiryReports.flatMap((r) => { if (r.error) throw r.error; return r.data ?? []; });
        const expiredIds = new Set(reports.filter((r) => r.days_to_expiry <= 0).map((r) => r.product_id));
        const expiringIds = new Set(reports.filter((r) => r.days_to_expiry > 0).map((r) => r.product_id));
        const ids = [...new Set((stock.data ?? []).map((r) => r.product_id))];
        const units = ids.length ? await supabase.from("product_units").select("product_id, name, factor").in("product_id", ids).eq("status", "active") : { data: [] };
        const packsOf = new Map<string, PackUnit[]>();
        for (const u of (units.data ?? []) as { product_id: string; name: string; factor: number }[]) packsOf.set(u.product_id, [...(packsOf.get(u.product_id) ?? []), { name: u.name, factor: u.factor }]);
        return (stock.data ?? []).map((r) => ({ ...r, packs: packsOf.get(r.product_id) ?? [], expired: expiredIds.has(r.product_id), expiring: expiringIds.has(r.product_id) })) as Row[];
      });
      setRows(res.value);
      setMeta(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load inventory");
      setRows([]);
    } finally { setLoading(false); }
  }, [q, org, scope, can]);
  useEffect(() => { const timer = setTimeout(() => void load(), 220); return () => clearTimeout(timer); }, [load]);
  // Coming back to this tab (e.g. after adding a product or a sale) shows current stock.
  const loadRef = useRef(load);
  loadRef.current = load;
  const firstFocus = useRef(true);
  useFocusEffect(useCallback(() => { if (firstFocus.current) { firstFocus.current = false; return; } void loadRef.current(); }, []));
  const branchName = useMemo(() => new Map(branches.map((b) => [b.id, b.name])), [branches]);
  const visible = useMemo(() => rows.filter((r) => {
    if (filter === "Low stock") return r.reorder_level > 0 && r.qty_sellable > 0 && r.qty_sellable <= r.reorder_level;
    if (filter === "Out of stock") return r.qty_sellable <= 0;
    if (filter === "Expired") return r.expired;
    if (filter === "Expiring") return r.expiring;
    return true;
  }), [rows, filter]);
  return (
    <View style={{ flex: 1, padding: spacing.screen, paddingBottom: 102 }}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Input style={[s.input, { flex: 1, minWidth: 0, height: 42, borderRadius: 24, paddingHorizontal: 14 }]} placeholder="Search products" placeholderTextColor={colors.muted} value={q} onChangeText={setQ} accessibilityLabel="Search inventory" returnKeyType="search" />
        {canAnywhere("products.manage") ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Price variations" onPress={() => router.push("/price-variations")}
            style={{ height: 42, paddingHorizontal: 14, borderRadius: 24, borderWidth: 1, borderColor: colors.outline, backgroundColor: colors.white, flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Text style={{ color: colors.fg, fontWeight: "700", fontSize: 15 }}>%</Text>
            <Text style={{ color: colors.fg, fontWeight: "600", fontSize: 13 }}>Prices</Text>
          </Pressable>
        ) : null}
        {canAnywhere("products.manage") ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Import stock list" onPress={() => router.push("/import")}
            style={{ height: 42, paddingHorizontal: 14, borderRadius: 24, borderWidth: 1, borderColor: colors.outline, backgroundColor: colors.white, flexDirection: "row", alignItems: "center" }}>
            <Text style={{ color: colors.fg, fontWeight: "600", fontSize: 13 }}>Import</Text>
          </Pressable>
        ) : null}
      </View>
      <Dropdown value={filter} options={FILTERS} onChange={setFilter} style={{ paddingVertical: 10 }} />
      {meta && !meta.live ? <Banner text={`Offline · cached ${fmtDateTime(meta.fetchedAt)}. Quantities may be out of date.`} /> : null}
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
          const out = item.qty_sellable <= 0;
          return <Pressable accessibilityRole="button" accessibilityLabel={`${item.name}, ${item.qty_sellable} ${item.base_unit} sellable`} onPress={() => router.push(`/product/${item.product_id}`)} style={{ paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={{ fontWeight: "600", color: colors.fg, fontSize: 15 }}>{item.name}</Text><Text numberOfLines={1} style={[s.small, { marginTop: 2, fontSize: 12.5 }]}>{out ? "None in stock" : packBreakdown(item.qty_sellable, item.packs ?? [], item.base_unit)}{branches.length > 1 && !branch ? ` · ${branchName.get(item.branch_id) ?? "Branch"}` : ""}{item.next_expiry ? ` · exp ${fmtDate(item.next_expiry)}` : ""}</Text></View>
              <Pill tone={out || expired ? "danger" : expiring || low ? "warning" : "success"}>{out ? "Out of stock" : expired ? "Expired" : expiring ? "Expiring" : low ? "Low stock" : "In stock"}</Pill>
            </View>
          </Pressable>;
        }}
      />
      {canAnywhere("products.manage") ? <Pressable accessibilityRole="button" accessibilityLabel="Add product" onPress={() => router.push("/product/new")} style={({ pressed }) => ({ position: "absolute", right: 16, bottom: 96, height: 56, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 18, borderRadius: 16, backgroundColor: pressed ? "#B4E2CA" : colors.accentSoft, elevation: 6, shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } })}>
        <Icon name="plus" color={colors.onAccentSoft} size={20} />
        <Text style={{ color: colors.onAccentSoft, fontSize: 15, fontWeight: "600" }}>Add product</Text>
      </Pressable> : null}
    </View>
  );
}
