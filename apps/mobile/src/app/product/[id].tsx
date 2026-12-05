import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { businessDate, expiryState, formatMoney, isSellable, parseDbError } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { fetchCached } from "@/lib/cache";
import { Banner, Button, Card, Empty, Pill, s } from "@/components/ui";
import { colors, spacing, fmtDate, fmtDateTime } from "@/lib/theme";
import { LabelText } from "@/components/info";

type Product = { id: string; name: string; sku: string; generic_name: string | null; strength: string | null; base_unit: string; selling_price: number; prescription_class: string; status: string; initial_batch_number: string | null; initial_expiry_date: string | null };
type Batch = { id: string; batch_number: string; expiry_date: string | null; qty_on_hand: number; status: "available" | "quarantined" | "recalled" | "damaged" | "disposed"; branch_id: string; received_at: string };
type Detail = { product: Product | null; batches: Batch[]; minDaysToExpiry: number };

export default function ProductScreen() {
  const { id, saved } = useLocalSearchParams<{ id: string; saved?: string }>();
  const { org, branches, branch, can, canAnywhere } = useSession();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [live, setLive] = useState(true);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const scope = useMemo(() => (branch ? [branch.id] : branches.map((x) => x.id)).filter((branchId) => can("inventory.view", branchId)), [branch, branches, can]);
  const load = useCallback(async () => {
    if (!org || !id) return;
    setLoading(true); setError(null);
    try {
      if (!scope.length) { setDetail(null); setError("Your role does not have inventory access at the selected branch."); return; }
      const result = await fetchCached(`product-v2:${org.id}:${scope.join(",")}:${id}`, async () => {
        const [p, b, settings] = await Promise.all([
          supabase.from("products").select("id, name, sku, generic_name, strength, base_unit, selling_price, prescription_class, status, initial_batch_number, initial_expiry_date").eq("org_id", org.id).eq("id", id).maybeSingle(),
          supabase.from("batches").select("id, batch_number, expiry_date, qty_on_hand, status, branch_id, received_at").eq("product_id", id).in("branch_id", scope).gt("qty_on_hand", 0).order("expiry_date", { ascending: true, nullsFirst: false }).order("received_at", { ascending: true }),
          supabase.from("organisation_settings").select("min_days_to_expiry_for_sale").eq("org_id", org.id).maybeSingle(),
        ]);
        if (p.error) throw p.error;
        if (b.error) throw b.error;
        if (settings.error) throw settings.error;
        return { product: p.data as Product | null, batches: (b.data ?? []) as Batch[], minDaysToExpiry: settings.data?.min_days_to_expiry_for_sale ?? 0 };
      });
      setDetail(result.value); setLive(result.live); setFetchedAt(result.fetchedAt);
    } catch (e) { setError(parseDbError(e).message); }
    finally { setLoading(false); }
  }, [id, org, scope]);
  useEffect(() => { void load(); }, [load]);
  const today = businessDate(new Date(), org?.timezone);
  const branchNames = new Map(branches.map((b) => [b.id, b.name]));
  if (loading && !detail) return <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center" }}><ActivityIndicator color={colors.accent}/><Text style={[s.muted, { marginTop: 12 }]}>Loading product and batch details…</Text></View>;
  if (!detail?.product) return <ScrollView contentContainerStyle={{ padding: spacing.screen, gap: 10, backgroundColor: colors.bg, flexGrow: 1 }}>{error ? <Banner text={error} tone="danger"/> : <Empty text="Product not found."/>}<Button title="Retry" onPress={() => void load()}/></ScrollView>;
  const p = detail.product;
  const sellable = detail.batches.filter((b) => isSellable(b, today, detail.minDaysToExpiry)).reduce((sum, b) => sum + b.qty_on_hand, 0);
  const restricted = detail.batches.filter((b) => !isSellable(b, today, detail.minDaysToExpiry)).reduce((sum, b) => sum + b.qty_on_hand, 0);
  const canManage = scope.some((branchId) => can("inventory.manage_batches", branchId));
  return <ScrollView contentContainerStyle={{ padding: spacing.screen, paddingBottom: 30, gap: 12 }}>
    {error ? <Banner text={error} tone="danger"/> : null}
    {saved ? <Banner text={saved} tone="info"/> : null}
    {canAnywhere("products.manage") ? <Button title="Edit product and stock" variant="secondary" onPress={() => router.push({ pathname: "/product/edit", params: { id: p.id } })}/> : null}
    {!live && fetchedAt ? <Banner text={`Offline · showing cached product and batch data from ${fmtDateTime(fetchedAt)}. Stock may have changed.`}/> : null}
    <Card style={{ backgroundColor: colors.cardSolid }}><Text style={s.title}>{p.name}</Text><Text style={s.small}>{[p.sku, p.generic_name, p.strength].filter(Boolean).join(" · ")}</Text><Text style={[s.value, { color: colors.accent, fontSize: 24 }]}>{formatMoney(p.selling_price, org?.currency_code ?? "UGX")} / {p.base_unit}</Text>{p.initial_batch_number || p.initial_expiry_date ? <Text style={[s.small, { marginTop: 6 }]}>{[p.initial_batch_number ? `Batch ${p.initial_batch_number}` : null, p.initial_expiry_date ? `Expiry ${fmtDate(p.initial_expiry_date)}` : null].filter(Boolean).join(" · ")}</Text> : null}{p.prescription_class !== "none" ? <View style={{ marginTop: 10, alignSelf: "flex-start" }}><Pill tone="warning">{p.prescription_class.replace(/_/g, " ")}</Pill></View> : null}</Card>
    <View style={{ flexDirection: "row", gap: 8 }}><Card style={{ flex: 1, padding: 13 }}><LabelText style={s.small}>Sellable</LabelText><Text style={[s.value, { color: colors.success }]}>{sellable}</Text></Card><Card style={{ flex: 1, padding: 13 }}><LabelText style={s.small}>Restricted</LabelText><Text style={[s.value, { color: restricted ? colors.warning : colors.muted }]}>{restricted}</Text></Card></View>
    <Card><View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><LabelText style={s.sectionTitle}>Batches · FEFO order</LabelText><Pressable accessibilityRole="button" onPress={() => void load()}><Text style={{ color: colors.accent }}>Refresh</Text></Pressable></View><LabelText style={[s.small, { marginBottom: 4 }]}>Expired, quarantined, recalled and damaged quantities are excluded from sale.</LabelText>{detail.batches.length ? detail.batches.map((b, index) => {
      const state = expiryState(b.expiry_date, today);
      const blocked = !isSellable(b, today, detail.minDaysToExpiry);
      const tone = blocked || state === "critical" ? "danger" : state === "approaching" ? "warning" : "success";
      const label = blocked ? (state === "expired" ? "Expired" : state === "critical" || state === "approaching" ? "Near expiry · blocked" : b.status) : state === "critical" ? "Expiring soon" : state === "approaching" ? "Expiring" : b.status;
      return <View key={b.id} style={s.row}><View style={{ flex: 1, gap: 4 }}><Text style={{ color: colors.fg, fontWeight: "700" }}>{b.batch_number}{index === 0 && !blocked ? " · Sell first" : ""}</Text><Text style={s.small}>{b.expiry_date ? `Expiry ${fmtDate(b.expiry_date)}` : "No expiry date"} · {branchNames.get(b.branch_id) ?? "Branch"}</Text></View><View style={{ alignItems: "flex-end", gap: 5 }}><Text style={{ color: blocked ? colors.muted : colors.fg, fontWeight: "800" }}>{b.qty_on_hand} {p.base_unit}</Text><Pill tone={tone}>{label}</Pill></View></View>;
    }) : <Empty text="No batches with stock in your accessible branches."/>}</Card>
    <View style={{ flexDirection: "row", gap: 8 }}><View style={{ flex: 1 }}><Button title="Back to inventory" variant="secondary" onPress={() => router.dismissTo("/(tabs)/inventory")}/></View><View style={{ flex: 1 }}><Button title="Scan another" onPress={() => router.replace("/scan")}/></View></View>
    {canManage ? <LabelText style={s.small}>Batch status changes require a reason and can be performed by authorised staff in the batch management workflow.</LabelText> : null}
  </ScrollView>;
}
