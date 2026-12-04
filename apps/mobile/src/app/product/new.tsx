import { useEffect, useMemo, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { buildPackLadder, formatMoney, markupFromPrice, parseDbError, priceFromMarkup, toBaseQty } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Banner, Button, Card, s } from "@/components/ui";
import { DateField } from "@/components/pickers";
import { Icon } from "@/components/icons";
import { colors, radius } from "@/lib/theme";

const FORMS = [
  { unit: "tablet", label: "Tablets", packs: true },
  { unit: "capsule", label: "Capsules", packs: true },
  { unit: "sachet", label: "Sachets", packs: true },
  { unit: "bottle", label: "Bottle", packs: false },
  { unit: "tube", label: "Tube", packs: false },
  { unit: "vial", label: "Vial / ampoule", packs: true },
  { unit: "piece", label: "Piece / device", packs: false },
] as const;
const RX = [{ v: "none", l: "Over the counter" }, { v: "pharmacy_only", l: "Pharmacy only" }, { v: "prescription_only", l: "Prescription" }] as const;

const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(/,/g, "")));
const Label = ({ children }: { children: string }) => <Text style={{ color: colors.muted, fontSize: 13, fontWeight: "600", marginBottom: 6 }}>{children}</Text>;
function Chip({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={onPress}
      style={{ height: 36, paddingHorizontal: 14, borderRadius: 8, justifyContent: "center", borderWidth: 1, borderColor: on ? colors.accentSoft : colors.outline, backgroundColor: on ? colors.accentSoft : "transparent" }}>
      <Text style={{ color: on ? colors.onAccentSoft : colors.fg, fontWeight: "600", fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <View style={{ flex: 1, minWidth: 0 }}><Label>{label}</Label>{children}</View>;
}

/** Add a product with its pack sizes (Strip / Box), barcode and optional opening stock. */
export default function NewProduct() {
  const { org, branch, branches, can, canAnywhere } = useSession();
  const params = useLocalSearchParams<{ barcode?: string }>();
  const [name, setName] = useState("");
  const [generic, setGeneric] = useState("");
  const [strength, setStrength] = useState("");
  const [form, setForm] = useState<(typeof FORMS)[number]>(FORMS[0]);
  const [perStrip, setPerStrip] = useState("10");
  const [stripsPerBox, setStripsPerBox] = useState("10");
  const [price, setPrice] = useState("");
  const [priceMode, setPriceMode] = useState<"price" | "profit">("price");
  const [purchase, setPurchase] = useState("");
  const [profitPct, setProfitPct] = useState("");
  const [stripPrice, setStripPrice] = useState("");
  const [boxPrice, setBoxPrice] = useState("");
  const [barcode, setBarcode] = useState(params.barcode ?? "");
  const [rx, setRx] = useState<(typeof RX)[number]["v"]>("none");
  const [reorder, setReorder] = useState("");
  const [qty, setQty] = useState("");
  const [qtyUnit, setQtyUnit] = useState<"Box" | "Strip" | "base">("Box");
  const [batch, setBatch] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cost, setCost] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { if (params.barcode) setBarcode(params.barcode); }, [params.barcode]);

  const ladder = useMemo(() => (form.packs ? buildPackLadder({ perStrip: num(perStrip), stripsPerBox: num(stripsPerBox) }) : []), [form, perStrip, stripsPerBox]);
  const strip = ladder.find((u) => u.name === "Strip");
  const box = ladder.find((u) => u.name === "Box");
  const currency = org?.currency_code ?? "UGX";
  const seeCost = canAnywhere("inventory.view_costs");
  // Profit % mode: the selling price is the purchase price plus the profit percentage.
  const fromProfit = priceMode === "profit" ? priceFromMarkup(num(purchase) ?? NaN, num(profitPct) ?? NaN, currency) : null;
  const priceText = priceMode === "profit" ? (fromProfit != null ? String(fromProfit) : "") : price;
  const base = num(priceText) ?? 0;
  const profitNow = priceMode === "price" && purchase.trim() && price.trim() ? markupFromPrice(num(purchase) ?? NaN, base) : null;
  const money = (v: number) => formatMoney(v, org?.currency_code ?? "UGX");
  const suggest = (factor: number) => Math.round(base * factor);
  const stockBranch = branch ?? (branches.length === 1 ? branches[0] : null);
  const canStock = !!stockBranch && can("inventory.receive", stockBranch.id);
  const unitFactor = qtyUnit === "Box" ? box?.factor ?? 1 : qtyUnit === "Strip" ? strip?.factor ?? 1 : 1;
  const baseQty = toBaseQty(num(qty) ?? 0, unitFactor);

  if (!canAnywhere("products.manage")) {
    return <View style={{ padding: 16 }}><Banner text="Your role cannot add products. Ask an administrator." /></View>;
  }

  const save = async () => {
    if (!org) return;
    setError(null);
    if (name.trim().length < 2) return setError("Enter the product name.");
    if (priceMode === "profit" && fromProfit == null) return setError(`Enter the purchase price per ${form.unit} and the profit %.`);
    if (!(base >= 0) || priceText.trim() === "") return setError(`Enter the selling price per ${form.unit}.`);
    if (qty && (!batch.trim() || (!/^\d{4}-\d{2}-\d{2}$/.test(expiry) && form.unit !== "piece"))) return setError("For opening stock, enter the batch number and choose the expiry date.");
    setBusy(true);
    const units = ladder.map((u) => ({ name: u.name, factor: u.factor, selling_price: u.name === "Strip" ? num(stripPrice) ?? suggest(u.factor) : num(boxPrice) ?? suggest(u.factor) }));
    const { data: id, error: e } = await supabase.rpc("create_product", {
      p_org: org.id,
      p_product: { name, generic_name: generic, strength, dosage_form: form.label, base_unit: form.unit, prescription_class: rx, selling_price: base, default_purchase_price: seeCost ? num(purchase) : null, reorder_level: num(reorder) ?? 0, barcode: barcode.trim() || null, requires_expiry: form.unit !== "piece" },
      p_units: units,
    });
    if (e || !id) { setBusy(false); return setError(parseDbError(e).message); }
    if (baseQty > 0 && stockBranch) {
      const perBaseCost = num(cost) != null ? (num(cost) ?? 0) / unitFactor : seeCost ? num(purchase) ?? 0 : 0;
      const { error: se } = await supabase.rpc("post_opening_stock", { p_branch: stockBranch.id, p_lines: [{ product_id: id, batch_number: batch.trim(), expiry_date: expiry || null, qty: baseQty, unit_cost: Math.round(perBaseCost * 100) / 100 }] });
      if (se) { setBusy(false); Alert.alert("Product saved, stock not added", parseDbError(se).message); router.replace(`/product/${id}`); return; }
    }
    setBusy(false);
    router.replace(`/product/${id}`);
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        {error ? <Banner text={error} tone="danger" /> : null}
        <Card style={{ gap: 12 }}>
          <Field label="Product name *"><TextInput style={s.input} value={name} onChangeText={setName} placeholder="e.g. Panadol Extra" placeholderTextColor={colors.muted} accessibilityLabel="Product name" /></Field>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Field label="Generic name"><TextInput style={s.input} value={generic} onChangeText={setGeneric} placeholder="Paracetamol" placeholderTextColor={colors.muted} /></Field>
            <Field label="Strength"><TextInput style={s.input} value={strength} onChangeText={setStrength} placeholder="500mg" placeholderTextColor={colors.muted} /></Field>
          </View>
          <View>
            <Label>Barcode</Label>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TextInput style={[s.input, { flex: 1, fontFamily: "monospace" }]} value={barcode} onChangeText={setBarcode} placeholder="Scan or type" placeholderTextColor={colors.muted} keyboardType="number-pad" accessibilityLabel="Barcode" />
              <Pressable accessibilityRole="button" accessibilityLabel="Scan barcode" onPress={() => router.push("/scan?mode=capture")} style={{ width: 52, height: 52, borderRadius: radius.sm, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" }}>
                <Icon name="scan" color={colors.onAccentSoft} size={24} />
              </Pressable>
            </View>
          </View>
        </Card>

        <Card style={{ gap: 12 }}>
          <Text style={[s.sectionTitle, { fontSize: 16 }]}>How is it sold?</Text>
          <Text style={s.small}>Stock is counted in the smallest unit. Larger packs are worked out for you at the till.</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {FORMS.map((f) => <Chip key={f.unit} on={form.unit === f.unit} label={f.label} onPress={() => setForm(f)} />)}
          </View>
          {form.packs ? (
            <>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Field label={`${form.label} per strip`}><TextInput style={s.input} value={perStrip} onChangeText={setPerStrip} keyboardType="number-pad" accessibilityLabel={`${form.label} per strip`} /></Field>
                <Field label="Strips per box"><TextInput style={s.input} value={stripsPerBox} onChangeText={setStripsPerBox} keyboardType="number-pad" accessibilityLabel="Strips per box" /></Field>
              </View>
              <View style={{ backgroundColor: colors.accentSoft, borderRadius: 12, padding: 12 }}>
                <Text style={{ color: colors.onAccentSoft, fontWeight: "600" }}>
                  {box && strip ? `1 Box = ${box.factor / strip.factor} Strips = ${box.factor} ${form.unit}s` : strip ? `1 Strip = ${strip.factor} ${form.unit}s` : `Sold per ${form.unit} only`}
                </Text>
                <Text style={{ color: colors.onAccentSoft, fontSize: 12, marginTop: 2 }}>Leave a field empty if it isn't packed that way.</Text>
              </View>
            </>
          ) : null}
          {seeCost ? (
            <View>
              <Label>Set the selling price by</Label>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Chip on={priceMode === "price"} label="Typing the price" onPress={() => { if (priceMode === "profit" && fromProfit != null) setPrice(String(fromProfit)); setPriceMode("price"); }} />
                <Chip on={priceMode === "profit"} label="Profit %" onPress={() => { if (profitNow != null && profitNow >= 0) setProfitPct(String(profitNow)); setPriceMode("profit"); }} />
              </View>
            </View>
          ) : null}
          {seeCost ? (
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Field label={`Purchase price per ${form.unit}${priceMode === "profit" ? " *" : ""}`}><TextInput style={s.input} value={purchase} onChangeText={setPurchase} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={colors.muted} accessibilityLabel={`Purchase price per ${form.unit}`} /></Field>
              {priceMode === "profit" ? <Field label="Profit % *"><TextInput style={s.input} value={profitPct} onChangeText={setProfitPct} keyboardType="decimal-pad" placeholder="e.g. 30" placeholderTextColor={colors.muted} accessibilityLabel="Profit percentage" /></Field> : null}
            </View>
          ) : null}
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Field label={`Price per ${form.unit} *`}><TextInput style={[s.input, priceMode === "profit" ? { backgroundColor: colors.accentSoft, color: colors.onAccentSoft, fontWeight: "700" } : null]} value={priceText} onChangeText={setPrice} editable={priceMode === "price"} keyboardType="decimal-pad" placeholder={priceMode === "profit" ? "auto" : "0"} placeholderTextColor={colors.muted} accessibilityLabel={`Price per ${form.unit}`} /></Field>
            {strip ? <Field label="Price per strip"><TextInput style={s.input} value={stripPrice} onChangeText={setStripPrice} keyboardType="decimal-pad" placeholder={base ? String(suggest(strip.factor)) : "auto"} placeholderTextColor={colors.muted} /></Field> : null}
            {box ? <Field label="Price per box"><TextInput style={s.input} value={boxPrice} onChangeText={setBoxPrice} keyboardType="decimal-pad" placeholder={base ? String(suggest(box.factor)) : "auto"} placeholderTextColor={colors.muted} /></Field> : null}
          </View>
          {priceMode === "profit" && fromProfit != null ? <Text style={{ color: colors.accent, fontWeight: "600" }}>{money(num(purchase) ?? 0)} + {num(profitPct)}% profit = {money(fromProfit)} per {form.unit}</Text> : null}
          {profitNow != null ? <Text style={s.small}>Profit {profitNow}% on the purchase price.</Text> : null}
          {ladder.length && base ? <Text style={s.small}>Empty pack prices default to {ladder.map((u) => `${u.name} ${money(suggest(u.factor))}`).join(" · ")}. Set a lower pack price to give a bulk discount.</Text> : null}
          <View>
            <Label>Dispensing</Label>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{RX.map((r) => <Chip key={r.v} on={rx === r.v} label={r.l} onPress={() => setRx(r.v)} />)}</View>
          </View>
          <Field label={`Low-stock alert at (${form.unit}s)`}><TextInput style={s.input} value={reorder} onChangeText={setReorder} keyboardType="number-pad" placeholder={box ? String(box.factor) : "e.g. 20"} placeholderTextColor={colors.muted} /></Field>
        </Card>

        {canStock ? (
          <Card style={{ gap: 12 }}>
            <Text style={[s.sectionTitle, { fontSize: 16 }]}>Stock on hand (optional)</Text>
            <Text style={s.small}>Adds opening stock at {stockBranch?.name}. For new deliveries from a supplier, receive a purchase order instead.</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {box ? <Chip on={qtyUnit === "Box"} label="Boxes" onPress={() => setQtyUnit("Box")} /> : null}
              {strip ? <Chip on={qtyUnit === "Strip"} label="Strips" onPress={() => setQtyUnit("Strip")} /> : null}
              <Chip on={qtyUnit === "base" || (!box && !strip)} label={`${form.unit}s`} onPress={() => setQtyUnit("base")} />
            </View>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Field label="Quantity"><TextInput style={s.input} value={qty} onChangeText={setQty} keyboardType="number-pad" placeholder="0" placeholderTextColor={colors.muted} accessibilityLabel="Opening quantity" /></Field>
              <Field label={`Cost per ${qtyUnit === "base" ? form.unit : qtyUnit.toLowerCase()}`}><TextInput style={s.input} value={cost} onChangeText={setCost} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={colors.muted} /></Field>
            </View>
            {baseQty > 0 ? <Text style={{ color: colors.accent, fontWeight: "600" }}>= {baseQty} {form.unit}s in stock</Text> : null}
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Field label="Batch number"><TextInput style={[s.input, { fontFamily: "monospace" }]} value={batch} onChangeText={setBatch} autoCapitalize="characters" placeholderTextColor={colors.muted} /></Field>
              <Field label="Expiry date"><DateField value={expiry} onChange={setExpiry} minimumDate={new Date()} clearable accessibilityLabel="Expiry date" /></Field>
            </View>
          </Card>
        ) : null}

        <Button title="Save product" onPress={save} loading={busy} disabled={!name.trim() || priceText.trim() === ""} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
