import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Pressable, Text, View } from "react-native";
import { adjustPrice, formatMoney, isValidPriceChange, parseDbError } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Banner, Button, Card, Empty, s } from "@/components/ui";
import { Dropdown } from "@/components/pickers";
import { Icon } from "@/components/icons";
import { success, failure, tap } from "@/lib/feedback";
import { colors, radius, spacing } from "@/lib/theme";
import { Input } from "@/components/info";

type Row = { id: string; sku: string; name: string; base_unit: string; selling_price: number; category_id: string | null; units: { name: string; selling_price: number }[] };

function uuid() { return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); }); }

function Tick({ on }: { on: boolean }) {
  return (
    <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: on ? colors.accent : colors.outline, backgroundColor: on ? colors.accent : colors.white, alignItems: "center", justifyContent: "center" }}>
      {on ? <Icon name="check" size={16} color={colors.white} /> : null}
    </View>
  );
}

/** Raise or lower the selling price of many products at once (pack prices move by the same %). */
export default function PriceVariations() {
  const { org, canAnywhere, online } = useSession();
  const [rows, setRows] = useState<Row[]>([]);
  const [categories, setCategories] = useState<{ value: string; label: string }[]>([{ value: "", label: "All categories" }]);
  const [category, setCategory] = useState("");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [direction, setDirection] = useState<"up" | "down">("up");
  const [amount, setAmount] = useState("");
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [requestId, setRequestId] = useState(uuid);
  const [busy, setBusy] = useState(false);
  const currency = org?.currency_code ?? "UGX";
  const money = (n: number) => formatMoney(n, currency);

  const load = useCallback(async () => {
    if (!org) return;
    setLoading(true);
    setError(null);
    // Cost columns are hidden: list the columns needed.
    const [p, c, u] = await Promise.all([
      supabase.from("products").select("id, sku, name, base_unit, selling_price, category_id").eq("org_id", org.id).eq("status", "active").order("name").limit(5000),
      supabase.from("product_categories").select("id, name").eq("org_id", org.id).order("name"),
      supabase.from("product_units").select("product_id, name, factor, selling_price").eq("org_id", org.id).eq("status", "active").order("factor"),
    ]);
    setLoading(false);
    const err = p.error ?? c.error ?? u.error;
    if (err) { setError(parseDbError(err).message); return; }
    const units = new Map<string, Row["units"]>();
    for (const x of u.data ?? []) units.set(x.product_id, [...(units.get(x.product_id) ?? []), { name: x.name, selling_price: Number(x.selling_price) }]);
    setRows((p.data ?? []).map((r) => ({ ...r, selling_price: Number(r.selling_price), units: units.get(r.id) ?? [] })));
    setCategories([{ value: "", label: "All categories" }, ...(c.data ?? []).map((x) => ({ value: x.id, label: x.name }))]);
  }, [org]);
  useEffect(() => { void load(); }, [load]);

  const inCategory = useMemo(() => rows.filter((r) => !category || r.category_id === category), [rows, category]);
  const visible = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? inCategory.filter((r) => r.name.toLowerCase().includes(t) || r.sku.toLowerCase().includes(t)) : inCategory;
  }, [inCategory, q]);
  const selected = inCategory.filter((r) => !excluded.has(r.id));
  const pct = amount.trim() === "" ? NaN : (direction === "up" ? 1 : -1) * Number(amount.replace(/,/g, ""));
  const valid = isValidPriceChange(pct);
  const allTicked = visible.every((r) => !excluded.has(r.id));

  const toggle = (id: string) => { tap(); setExcluded((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; }); };
  const toggleAll = () => { tap(); setExcluded((cur) => { const n = new Set(cur); for (const r of visible) { if (allTicked) n.add(r.id); else n.delete(r.id); } return n; }); };
  const stop = () => { setEditing(false); setAmount(""); setExcluded(new Set()); };

  const apply = () => {
    if (!org || !valid || !selected.length) return;
    const label = `${pct > 0 ? "+" : ""}${pct}%`;
    Alert.alert("Change prices?", `${label} on ${selected.length} product${selected.length === 1 ? "" : "s"}. Strip and box prices change too.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Apply", onPress: async () => {
          setBusy(true);
          const { data, error: e } = await supabase.rpc("bulk_adjust_prices", { p_org: org.id, p_request_id: requestId, p_pct: pct, p_product_ids: selected.map((r) => r.id), p_category: category || undefined });
          setBusy(false);
          if (e) { failure(); Alert.alert("Prices not changed", parseDbError(e).message); return; }
          success();
          const n = (data as { updated?: number } | null)?.updated ?? selected.length;
          Alert.alert("Prices changed", `${n} product${n === 1 ? "" : "s"} repriced.`);
          setRequestId(uuid());
          stop();
          void load();
        },
      },
    ]);
  };

  if (!canAnywhere("products.manage")) return <View style={{ padding: 16 }}><Banner text="Your role cannot change prices. Ask an administrator." /></View>;

  return (
    <View style={{ flex: 1, padding: spacing.screen, backgroundColor: colors.bg }}>
      {!online ? <Banner text="You are offline. Prices can be changed once you are back online." /> : null}
      {error ? <Banner text={error} tone="danger" /> : null}
      <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
        <Dropdown value={category} options={categories} onChange={(v) => { setCategory(v); setExcluded(new Set()); }} style={{ flex: 1 }} />
        {!editing ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Edit for all" disabled={!inCategory.length} onPress={() => { tap(); setEditing(true); }}
            style={{ height: 44, paddingHorizontal: 14, borderRadius: radius.sm, backgroundColor: colors.accent, justifyContent: "center", opacity: inCategory.length ? 1 : 0.5 }}>
            <Text style={{ color: colors.white, fontWeight: "700" }}>Edit for all</Text>
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={stop} style={{ height: 44, paddingHorizontal: 14, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.outline, justifyContent: "center" }}>
            <Text style={{ color: colors.fg, fontWeight: "600" }}>Cancel</Text>
          </Pressable>
        )}
      </View>
      <Input style={[s.input, { height: 42, borderRadius: 24, paddingHorizontal: 14, marginTop: 10 }]} placeholder="Search products" placeholderTextColor={colors.muted} value={q} onChangeText={setQ} accessibilityLabel="Search products" />

      {editing ? (
        <Card style={{ gap: 10, marginTop: 10 }}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {(["up", "down"] as const).map((d) => {
              const on = direction === d;
              const bg = d === "up" ? colors.accent : colors.danger;
              return (
                <Pressable key={d} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => { tap(); setDirection(d); }}
                  style={{ flex: 1, height: 40, borderRadius: 10, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: on ? bg : colors.outline, backgroundColor: on ? bg : "transparent" }}>
                  <Text style={{ color: on ? colors.white : colors.fg, fontWeight: "700" }}>{d === "up" ? "Increase" : "Decrease"}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Input style={[s.input, { flex: 1 }]} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="Percentage, e.g. 10" placeholderTextColor={colors.muted} accessibilityLabel="Percentage" autoFocus />
            <Text style={{ fontSize: 20, fontWeight: "700", color: colors.fg }}>%</Text>
          </View>
          {amount.trim() !== "" && !valid ? <Text style={{ color: colors.danger }}>{direction === "down" ? "A decrease must be less than 100%." : "Enter a percentage up to 1000%."}</Text> : null}
          <Pressable onPress={toggleAll} accessibilityRole="checkbox" accessibilityState={{ checked: allTicked }} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Tick on={allTicked} />
            <Text style={s.small}>{selected.length} of {inCategory.length} ticked. Untick any product the change should not affect.</Text>
          </Pressable>
          <Button title={`Apply to ${selected.length} product${selected.length === 1 ? "" : "s"}`} onPress={apply} loading={busy} disabled={!online || !valid || !selected.length} />
        </Card>
      ) : null}

      <FlatList
        style={{ marginTop: 8 }}
        data={visible}
        keyExtractor={(r) => r.id}
        refreshing={loading}
        onRefresh={() => void load()}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Card><Empty text={loading ? "Loading products…" : rows.length ? "No products match." : "No active products yet."} /></Card>}
        renderItem={({ item }) => {
          const on = !excluded.has(item.id);
          const show = editing && valid && on;
          const content = (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line, opacity: editing && !on ? 0.5 : 1 }}>
              {editing ? <Tick on={on} /> : null}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={{ fontWeight: "600", color: colors.fg, fontSize: 15 }}>{item.name}</Text>
                <Text numberOfLines={1} style={[s.small, { marginTop: 2, fontSize: 12.5 }]}>
                  {money(item.selling_price)} / {item.base_unit}{item.units.map((u) => ` · ${u.name} ${money(u.selling_price)}`).join("")}
                </Text>
                {show ? (
                  <Text numberOfLines={1} style={{ marginTop: 2, fontSize: 12.5, fontWeight: "700", color: pct > 0 ? colors.accent : colors.danger }}>
                    New: {money(adjustPrice(item.selling_price, pct, currency))}{item.units.map((u) => ` · ${u.name} ${money(adjustPrice(u.selling_price, pct, currency))}`).join("")}
                  </Text>
                ) : null}
              </View>
            </View>
          );
          return editing
            ? <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={item.name} onPress={() => toggle(item.id)}>{content}</Pressable>
            : content;
        }}
      />
      {loading && !rows.length ? <ActivityIndicator color={colors.accent} /> : null}
    </View>
  );
}
