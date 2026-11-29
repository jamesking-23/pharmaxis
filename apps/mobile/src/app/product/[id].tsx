import { useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { businessDate, expiryState, formatMoney } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { fetchCached } from "@/lib/cache";
import { Banner, Card, Empty, s } from "@/components/ui";
import { colors } from "@/lib/theme";

type Detail = { product: { name: string; sku: string; generic_name: string | null; strength: string | null; base_unit: string; selling_price: number; prescription_class: string } | null; batches: { id: string; batch_number: string; expiry_date: string | null; qty_on_hand: number; status: string; branch_id: string }[] };

export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { org, branches } = useSession();
  const [d, setD] = useState<{ value: Detail; live: boolean; fetchedAt: string } | null>(null);
  useEffect(() => {
    if (!org || !id) return;
    fetchCached(`product:${id}`, async () => {
      const [p, b] = await Promise.all([
        supabase.from("products").select("name, sku, generic_name, strength, base_unit, selling_price, prescription_class").eq("id", id).maybeSingle(),
        supabase.from("batches").select("id, batch_number, expiry_date, qty_on_hand, status, branch_id").eq("product_id", id).gt("qty_on_hand", 0).order("expiry_date"),
      ]);
      if (p.error) throw p.error;
      return { product: p.data, batches: b.data ?? [] } as Detail;
    }).then(setD).catch(() => setD(null));
  }, [id, org]);
  if (!d) return <Empty text="Loading…" />;
  const p = d.value.product;
  if (!p) return <Empty text="Product not found" />;
  const today = businessDate(new Date(), org?.timezone);
  const bn = new Map(branches.map((b) => [b.id, b.name]));
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      {!d.live ? <Banner text={`Offline — cached ${new Date(d.fetchedAt).toLocaleString("en-GB")}`} /> : null}
      <Card>
        <Text style={{ fontSize: 18, fontWeight: "700", color: colors.ink }}>{p.name}</Text>
        <Text style={s.small}>{[p.sku, p.generic_name, p.strength].filter(Boolean).join(" · ")}</Text>
        <Text style={[s.value, { fontSize: 18 }]}>{formatMoney(p.selling_price, org?.currency_code ?? "UGX")} / {p.base_unit}</Text>
        {p.prescription_class !== "none" ? <Text style={[s.small, { color: colors.warning }]}>{p.prescription_class.replace(/_/g, " ")}</Text> : null}
      </Card>
      <Card>
        <Text style={s.title}>Batches (first expiry first)</Text>
        {d.value.batches.length === 0 ? <Empty text="No stock" /> : d.value.batches.map((b) => {
          const st = expiryState(b.expiry_date, today);
          const blocked = b.status !== "available" || st === "expired";
          return (
            <View key={b.id} style={s.row}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "600" }}>{b.batch_number}</Text>
                <Text style={[s.small, { color: st === "expired" || st === "critical" ? colors.danger : st === "approaching" ? colors.warning : colors.muted }]}>Exp {b.expiry_date ?? "—"} · {bn.get(b.branch_id) ?? ""}{blocked ? ` · ${b.status === "available" ? "expired" : b.status}` : ""}</Text>
              </View>
              <Text style={{ fontWeight: "600", color: blocked ? colors.muted : colors.ink }}>{b.qty_on_hand}</Text>
            </View>
          );
        })}
      </Card>
    </ScrollView>
  );
}
