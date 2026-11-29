import { useEffect, useState } from "react";
import { FlatList, Pressable, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { fetchCached } from "@/lib/cache";
import { Banner, Empty, s } from "@/components/ui";
import { colors } from "@/lib/theme";

type Row = { product_id: string; name: string; sku: string; generic_name: string | null; base_unit: string; qty_sellable: number; qty_restricted: number; reorder_level: number; next_expiry: string | null };

export default function Inventory() {
  const { org, branch, branches } = useSession();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [meta, setMeta] = useState<{ live: boolean; fetchedAt: string } | null>(null);
  useEffect(() => {
    if (!org) return;
    const t = setTimeout(async () => {
      const term = q.replace(/[,()*:%\\"']/g, " ").trim();
      const scope = branch ? [branch.id] : branches.map((b) => b.id);
      try {
        const res = await fetchCached(`inv:${org.id}:${scope.join(",")}:${term}`, async () => {
          let query = supabase.from("v_stock_levels").select("product_id, name, sku, generic_name, base_unit, qty_sellable, qty_restricted, reorder_level, next_expiry").eq("org_id", org.id).in("branch_id", scope).order("name").limit(100);
          if (term) query = query.or(`name.ilike.%${term}%,sku.ilike.%${term}%,generic_name.ilike.%${term}%`);
          const { data, error } = await query;
          if (error) throw error;
          return (data ?? []) as Row[];
        });
        setRows(res.value);
        setMeta(res);
      } catch {
        setRows([]);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [q, org, branch, branches]);
  return (
    <View style={{ flex: 1, padding: 16 }}>
      <TextInput style={s.input} placeholder="Search medicine, generic or code" value={q} onChangeText={setQ} accessibilityLabel="Search inventory" />
      {meta && !meta.live ? <View style={{ marginTop: 10 }}><Banner text={`Offline — cached ${new Date(meta.fetchedAt).toLocaleString("en-GB")}. Not live stock.`} /></View> : null}
      <FlatList
        style={{ marginTop: 12 }}
        data={rows}
        keyExtractor={(r) => r.product_id + (r.next_expiry ?? "")}
        ListEmptyComponent={<Empty text="No products found" />}
        renderItem={({ item }) => (
          <Pressable onPress={() => router.push(`/product/${item.product_id}`)} style={[s.row, { backgroundColor: colors.white, paddingHorizontal: 12 }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: "600", color: colors.ink }}>{item.name}</Text>
              <Text style={s.small}>{[item.sku, item.generic_name].filter(Boolean).join(" · ")}</Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={{ fontWeight: "600", color: item.qty_sellable === 0 ? colors.danger : item.reorder_level && item.qty_sellable <= item.reorder_level ? colors.warning : colors.ink }}>{item.qty_sellable} {item.base_unit}</Text>
              {item.qty_restricted ? <Text style={[s.small, { color: colors.warning }]}>{item.qty_restricted} blocked</Text> : null}
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}
