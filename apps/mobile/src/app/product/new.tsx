import { useEffect, useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { formatMoney, isAmountExpression, markupFromPrice, parseAmountExpression, parseDbError, priceFromMarkup } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Banner, Button, Card, FloatingError, s } from "@/components/ui";
import { DateField, Dropdown } from "@/components/pickers";
import { Icon } from "@/components/icons";
import { CategoryPicker } from "@/components/category-picker";
import { colors, radius } from "@/lib/theme";
import { Input, LabelText } from "@/components/info";

/** Common base units, offered as one-tap choices; any other word can be typed. */
const BASE_UNITS = ["tablet", "capsule", "bottle", "tube", "sachet", "vial", "piece"];

const RX = [
  { v: "none", l: "Unrestricted (general sale)" },
  { v: "pharmacy_only", l: "Pharmacy only" },
  { v: "prescription_only", l: "Prescription only (verified prescription)" },
  { v: "controlled", l: "Controlled (verified prescription)" },
] as const;
const KINDS = [
  { value: "medicine", label: "Medicine" },
  { value: "medical_device", label: "Medical device" },
  { value: "supplement", label: "Supplement" },
  { value: "cosmetic", label: "Cosmetic / personal care" },
  { value: "consumable", label: "Consumable" },
  { value: "other", label: "Other" },
] as const;
type Kind = (typeof KINDS)[number]["value"];

const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(/,/g, "")));
const Label = ({ children }: { children: string }) => <View style={{ marginBottom: 6 }}><LabelText style={{ color: colors.muted, fontSize: 13, fontWeight: "600" }}>{children}</LabelText></View>;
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
  const { org, canAnywhere, can, branch, branches } = useSession();
  const params = useLocalSearchParams<{ barcode?: string }>();
  const [name, setName] = useState("");
  const [generic, setGeneric] = useState("");
  const [strength, setStrength] = useState("");
  const [dosageForm, setDosageForm] = useState("");
  const [baseUnit, setBaseUnit] = useState("tablet");
  const [sku, setSku] = useState("");
  const [ingredients, setIngredients] = useState("");
  const [kind, setKind] = useState<Kind>("medicine");
  const [brand, setBrand] = useState("");
  const [brands, setBrands] = useState<{ value: string; label: string }[]>([{ value: "", label: "—" }]);
  const [taxRate, setTaxRate] = useState("");
  const [taxRates, setTaxRates] = useState<{ value: string; label: string }[]>([{ value: "", label: "No tax" }]);
  const [reorderQty, setReorderQty] = useState("");
  const [notes, setNotes] = useState("");
  const [requiresExpiry, setRequiresExpiry] = useState(true);
  const [price, setPrice] = useState("");
  const [priceMode, setPriceMode] = useState<"price" | "profit">("price");
  const [purchase, setPurchase] = useState("");
  const [profitPct, setProfitPct] = useState("");
  const [barcode, setBarcode] = useState(params.barcode ?? "");
  const [rx, setRx] = useState<(typeof RX)[number]["v"]>("none");
  const [reorder, setReorder] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [batch, setBatch] = useState("");
  const [expiry, setExpiry] = useState("");
  const [category, setCategory] = useState("");
  const [stockQty, setStockQty] = useState("");
  const stockBranches = useMemo(() => branches.filter((b) => can("inventory.receive", b.id)), [branches, can]);
  const [stockBranch, setStockBranch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { if (params.barcode) setBarcode(params.barcode); }, [params.barcode]);
  useEffect(() => {
    if (!org) return;
    void supabase.from("product_brands").select("id, name").eq("org_id", org.id).order("name").then(({ data }) => {
      if (data) setBrands([{ value: "", label: "—" }, ...data.map((c) => ({ value: c.id, label: c.name }))]);
    });
    void supabase.from("tax_rates").select("id, name, rate_pct").eq("org_id", org.id).eq("status", "active").then(({ data }) => {
      if (data) setTaxRates([{ value: "", label: "No tax" }, ...data.map((t) => ({ value: t.id, label: `${t.name} (${t.rate_pct}%)` }))]);
    });
  }, [org]);

  // New products are counted and sold per single base unit (tablet, bottle, tube …); strips and boxes can be
  // added later under Pack units on the web.
  const unit = baseUnit.trim().toLowerCase() || "unit";
  const units = /s$/.test(unit) ? unit : `${unit}s`;
  const branchForStock = stockBranch || (branch && stockBranches.some((b) => b.id === branch.id) ? branch.id : stockBranches[0]?.id ?? "");
  const qtyN = num(stockQty);
  const baseQty = qtyN != null && Number.isInteger(qtyN) && qtyN > 0 ? qtyN : 0;
  const currency = org?.currency_code ?? "UGX";
  const seeCost = canAnywhere("inventory.view_costs");
  // Profit % mode: the selling price is the purchase price plus the profit percentage.
  const fromProfit = priceMode === "profit" ? priceFromMarkup(parseAmountExpression(purchase) ?? NaN, num(profitPct) ?? NaN, currency) : null;
  const priceText = priceMode === "profit" ? (fromProfit != null ? String(fromProfit) : "") : price;
  const base = num(priceText) ?? 0;
  const profitNow = priceMode === "price" && purchase.trim() && price.trim() ? markupFromPrice(parseAmountExpression(purchase) ?? NaN, base) : null;
  const money = (v: number) => formatMoney(v, org?.currency_code ?? "UGX");

  if (!canAnywhere("products.manage")) {
    return <View style={{ padding: 16 }}><Banner text="Your role cannot add products. Ask an administrator." /></View>;
  }

  const save = async () => {
    if (!org) return;
    setError(null);
    if (name.trim().length < 2) return setError("Enter the product name.");
    if (seeCost && purchase.trim() && parseAmountExpression(purchase) == null) return setError("Purchase price: enter a number, or box price / units per box (e.g. 22000/12).");
    if (!category) return setError("Choose a category. Not listed? Pick “+ New category…” in the Category list.");
    if (priceMode === "profit" && fromProfit == null) return setError(`Enter the purchase price and the profit %.`);
    if (!(base >= 0) || priceText.trim() === "") return setError(`Enter the selling price.`);
    if (stockQty.trim() !== "" && (qtyN == null || !Number.isInteger(qtyN) || qtyN < 0)) return setError("Enter the stock quantity as a whole number.");
    if (baseQty > 0 && !branchForStock) return setError("Choose the branch the stock is in.");
    setBusy(true);
    const { data: id, error: e } = await supabase.rpc("create_product_with_stock", {
      p_org: org.id,
      p_product: {
        name, sku: sku.trim() || null, generic_name: generic, active_ingredients: ingredients.trim() || null, kind, strength,
        base_unit: unit, dosage_form: dosageForm.trim() || null, prescription_class: rx, selling_price: base,
        category_id: category || null, brand_id: brand || null, tax_rate_id: taxRate || null, notes: notes.trim() || null,
        initial_batch_number: batch.trim() || null, initial_expiry_date: expiry || null, default_purchase_price: seeCost ? parseAmountExpression(purchase) : null, min_selling_price: num(minPrice),
        reorder_level: num(reorder) ?? 0, reorder_quantity: num(reorderQty) ?? 0, barcode: barcode.trim() || null, requires_expiry: requiresExpiry,
      },
      p_units: [],
      p_stock: baseQty > 0 ? { branch_id: branchForStock, qty: baseQty } : null,
    });
    if (e || !id) { setBusy(false); return setError(parseDbError(e).message); }
    setBusy(false);
    router.replace(`/product/${id}`);
  };

  return (
    <KeyboardAvoidingView behavior={undefined} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        <Card style={{ gap: 12 }}>
          <LabelText style={[s.sectionTitle, { fontSize: 16 }]}>Identification</LabelText>
          <Field label="Product name *"><Input style={s.input} value={name} onChangeText={setName} placeholder="e.g. Panadol Extra" placeholderTextColor={colors.muted} accessibilityLabel="Product name" /></Field>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Field label="Product code (SKU)"><Input style={[s.input, { fontFamily: "monospace" }]} value={sku} onChangeText={setSku} autoCapitalize="characters" placeholder="Automatic" placeholderTextColor={colors.muted} accessibilityLabel="Product code" /></Field>
            <View style={{ flex: 1, minWidth: 0 }}><Dropdown label="Product type" value={kind} options={[...KINDS]} onChange={setKind} /></View>
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Field label="Generic name"><Input style={s.input} value={generic} onChangeText={setGeneric} placeholder="Paracetamol" placeholderTextColor={colors.muted} /></Field>
            <Field label="Strength"><Input style={s.input} value={strength} onChangeText={setStrength} placeholder="500mg" placeholderTextColor={colors.muted} /></Field>
            <Field label="Dosage form"><Input style={s.input} value={dosageForm} onChangeText={setDosageForm} placeholder="Tablet, Syrup, Cream" placeholderTextColor={colors.muted} accessibilityLabel="Dosage form" /></Field>
            <Field label="Base unit (smallest unit sold)">
              <Input style={s.input} value={baseUnit} onChangeText={setBaseUnit} autoCapitalize="none" placeholder="tablet" placeholderTextColor={colors.muted} accessibilityLabel="Base unit" testID="base-unit" />
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                {BASE_UNITS.map((u) => (
                  <Pressable key={u} onPress={() => setBaseUnit(u)} accessibilityRole="button" accessibilityLabel={`Base unit ${u}`}
                    style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, borderWidth: 1, borderColor: unit === u ? colors.accent : colors.line, backgroundColor: unit === u ? colors.accentSoft : "transparent" }}>
                    <Text style={{ color: unit === u ? colors.onAccentSoft : colors.fg, fontSize: 12 }}>{u}</Text>
                  </Pressable>
                ))}
              </View>
            </Field>
          </View>
          <Field label="Active ingredients"><Input style={s.input} value={ingredients} onChangeText={setIngredients} placeholder="e.g. Paracetamol 500mg, Caffeine 65mg" placeholderTextColor={colors.muted} accessibilityLabel="Active ingredients" /></Field>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1, minWidth: 0 }}><CategoryPicker value={category} onChange={setCategory} /></View>
            <View style={{ flex: 1, minWidth: 0 }}><Dropdown label="Brand" value={brand} options={brands} onChange={setBrand} /></View>
          </View>
          <View>
            <Label>Barcode</Label>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Input style={[s.input, { flex: 1, fontFamily: "monospace" }]} value={barcode} onChangeText={setBarcode} placeholder="Scan or type" placeholderTextColor={colors.muted} keyboardType="number-pad" accessibilityLabel="Barcode" />
              <Pressable accessibilityRole="button" accessibilityLabel="Scan barcode" onPress={() => router.push("/scan?mode=capture")} style={{ width: 52, height: 52, borderRadius: radius.sm, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" }}>
                <Icon name="scan" color={colors.onAccentSoft} size={24} />
              </Pressable>
            </View>
          </View>
        </Card>

        <Card style={{ gap: 12 }}>
          <LabelText style={[s.sectionTitle, { fontSize: 16 }]}>Pricing</LabelText>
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
              <Field label={`Default purchase price${priceMode === "profit" ? " *" : ""}`}><Input style={s.input} value={purchase} onChangeText={setPurchase} autoCapitalize="none" autoCorrect={false} placeholder="e.g. 1500 or 22000/12" placeholderTextColor={colors.muted} accessibilityLabel="Default purchase price" />{isAmountExpression(purchase) ? <Text style={{ color: colors.accent, fontSize: 12, fontWeight: "600" }}>= {formatMoney(parseAmountExpression(purchase) ?? 0, currency)} per base unit</Text> : purchase.trim() && parseAmountExpression(purchase) == null ? <Text style={{ color: colors.danger, fontSize: 12 }}>Enter a number, or box price / units (e.g. 22000/12)</Text> : <Text style={s.small}>Or box price / units per box, e.g. 22000/12</Text>}</Field>
              {priceMode === "profit" ? <Field label="Profit % *"><Input style={s.input} value={profitPct} onChangeText={setProfitPct} keyboardType="decimal-pad" placeholder="e.g. 30" placeholderTextColor={colors.muted} accessibilityLabel="Profit percentage" /></Field> : null}
            </View>
          ) : null}
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Field label="Selling price per base unit *"><Input style={[s.input, priceMode === "profit" ? { backgroundColor: colors.accentSoft, color: colors.onAccentSoft, fontWeight: "700" } : null]} value={priceText} onChangeText={setPrice} editable={priceMode === "price"} keyboardType="decimal-pad" placeholder={priceMode === "profit" ? "auto" : "0"} placeholderTextColor={colors.muted} accessibilityLabel="Selling price per base unit" /></Field>
          </View>
          {priceMode === "profit" && fromProfit != null ? <Text style={{ color: colors.accent, fontWeight: "600" }}>{money(parseAmountExpression(purchase) ?? 0)} + {num(profitPct)}% profit = {money(fromProfit)} per base unit</Text> : null}
          {profitNow != null ? <Text style={s.small}>Profit {profitNow}% on the purchase price.</Text> : null}
</Card>

        <Card style={{ gap: 12 }}>
          <LabelText style={[s.sectionTitle, { fontSize: 16 }]}>Stock control</LabelText>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Field label={`Reorder level (${units})`}><Input style={s.input} value={reorder} onChangeText={setReorder} keyboardType="number-pad" placeholder="e.g. 20" placeholderTextColor={colors.muted} accessibilityLabel="Reorder level" /></Field>
            <Field label="Reorder quantity"><Input style={s.input} value={reorderQty} onChangeText={setReorderQty} keyboardType="number-pad" placeholder="0" placeholderTextColor={colors.muted} accessibilityLabel="Reorder quantity" /></Field>
          </View>
          <Field label="Lowest selling price per base unit"><Input style={s.input} value={minPrice} onChangeText={setMinPrice} keyboardType="decimal-pad" placeholder="Purchase cost" placeholderTextColor={colors.muted} accessibilityLabel="Lowest selling price" /></Field>
          <Text style={s.small}>Sellers can agree a lower price with a customer at the till, but never below this. Blank: the purchase cost is the limit.</Text>
          <Text style={s.small}>You are alerted when sellable stock falls to the reorder level.</Text>
          <Dropdown label={taxRates.length > 1 ? "Tax rate" : "Tax rate (none set up yet)"} value={taxRate} options={taxRates} onChange={setTaxRate} />
        </Card>

        <Card style={{ gap: 12 }}>
          <LabelText style={[s.sectionTitle, { fontSize: 16 }]}>Dispensing controls</LabelText>
          <Text style={s.small}>Classifications are business configuration. Confirm legal classifications against current NDA guidance.</Text>
          <View style={{ gap: 8 }}>{RX.map((r) => <Chip key={r.v} on={rx === r.v} label={r.l} onPress={() => setRx(r.v)} />)}</View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.fg, fontWeight: "600" }}>Batches require an expiry date</Text>
              <Text style={s.small}>Recommended for all medicines; devices usually have none.</Text>
            </View>
            <Switch value={requiresExpiry} onValueChange={setRequiresExpiry} accessibilityLabel="Batches require an expiry date" trackColor={{ true: colors.accent, false: colors.outline }} />
          </View>
          <Field label="Notes"><Input style={[s.input, { height: 80, textAlignVertical: "top", paddingTop: 10 }]} value={notes} onChangeText={setNotes} multiline accessibilityLabel="Notes" /></Field>
        </Card>

        <Card style={{ gap: 12 }}>
          <LabelText style={[s.sectionTitle, { fontSize: 16 }]}>Batch and expiry</LabelText>
          <Text style={s.small}>As printed on the pack. They are filled in for you when this product's stock is received.</Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Field label="Batch number"><Input style={[s.input, { fontFamily: "monospace" }]} value={batch} onChangeText={setBatch} autoCapitalize="characters" placeholder="e.g. BN2025-118" placeholderTextColor={colors.muted} accessibilityLabel="Batch number" /></Field>
            <Field label="Expiry date (optional)"><DateField value={expiry} onChange={setExpiry} minimumDate={new Date()} clearable accessibilityLabel="Expiry date" /></Field>
          </View>
        </Card>

        {stockBranches.length ? (
          <Card style={{ gap: 12 }}>
            <LabelText style={[s.sectionTitle, { fontSize: 16 }]}>Stock being added</LabelText>
            <Text style={s.small}>How much of this product you have now. Leave empty to add stock later.</Text>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Field label="Quantity"><Input style={s.input} value={stockQty} onChangeText={setStockQty} keyboardType="number-pad" placeholder="0" placeholderTextColor={colors.muted} accessibilityLabel="Stock quantity" /></Field>
            </View>
            {stockBranches.length > 1 ? <Dropdown label="Branch" value={branchForStock} options={stockBranches.map((b) => ({ value: b.id, label: b.name }))} onChange={setStockBranch} /> : null}
            <Text style={{ color: baseQty ? colors.accent : colors.muted, fontWeight: "600" }}>
              {baseQty ? `Adds ${baseQty} ${units} to stock${requiresExpiry ? ", using the batch and expiry above" : ""}.` : "No stock will be added now."}
            </Text>
          </Card>
        ) : null}

        <Button title="Save product" onPress={save} loading={busy} disabled={!name.trim() || priceText.trim() === ""} />
      </ScrollView>
      <FloatingError text={error} onClose={() => setError(null)} />
    </KeyboardAvoidingView>
  );
}
