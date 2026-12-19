import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { formatMoney, isAmountExpression, parseAmountExpression, parseDbError } from "@pharmaxis/core";
import { CategoryPicker } from "@/components/category-picker";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Banner, Button, Card, FloatingError, s } from "@/components/ui";
import { DateField, Dropdown } from "@/components/pickers";
import { colors, radius } from "@/lib/theme";
import { Icon } from "@/components/icons";
import { Input, LabelText } from "@/components/info";
import { success, failure } from "@/lib/feedback";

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
type Rx = (typeof RX)[number]["v"];
type Unit = { id: string; name: string; factor: number; selling_price: number | null };
type BatchRow = { id: string; branch_id: string; batch_number: string; expiry_date: string | null; qty_on_hand: number; num: string; exp: string; qty: string };

const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(/,/g, "")));
const plural = (w: string) => (/s$/.test(w) ? w : `${w}s`);
const Label = ({ children }: { children: string }) => <View style={{ marginBottom: 6 }}><LabelText style={{ color: colors.muted, fontSize: 13, fontWeight: "600" }}>{children}</LabelText></View>;
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <View style={{ flex: 1, minWidth: 0 }}><Label>{label}</Label>{children}</View>;
}
function Chip({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={onPress}
      style={{ height: 36, paddingHorizontal: 14, borderRadius: 8, justifyContent: "center", borderWidth: 1, borderColor: on ? colors.accentSoft : colors.outline, backgroundColor: on ? colors.accentSoft : "transparent" }}>
      <Text style={{ color: on ? colors.onAccentSoft : colors.fg, fontWeight: "600", fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

/** Edit a saved product: details, prices, pack prices, barcode and its stock (quantities, batch numbers, expiry, more stock). */
export default function EditProduct() {
  const { id, barcode: scanned, scanId } = useLocalSearchParams<{ id: string; barcode?: string; scanId?: string }>();
  const { org, can, canAnywhere, branch, branches } = useSession();
  const seeCost = canAnywhere("inventory.view_costs");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [baseUnit, setBaseUnit] = useState("unit");
  const [requiresExpiry, setRequiresExpiry] = useState(true);
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [generic, setGeneric] = useState("");
  const [strength, setStrength] = useState("");
  const [category, setCategory] = useState("");
  const [rx, setRx] = useState<Rx>("none");
  const [kind, setKind] = useState<Kind>("medicine");
  const [ingredients, setIngredients] = useState("");
  const [dosageForm, setDosageForm] = useState("");
  const [brand, setBrand] = useState("");
  const [brands, setBrands] = useState<{ value: string; label: string }[]>([{ value: "", label: "—" }]);
  const [taxRate, setTaxRate] = useState("");
  const [taxRates, setTaxRates] = useState<{ value: string; label: string }[]>([{ value: "", label: "No tax" }]);
  const [reorderQty, setReorderQty] = useState("");
  const [notes, setNotes] = useState("");
  const [price, setPrice] = useState("");
  const [purchase, setPurchase] = useState("");
  const [reorder, setReorder] = useState("");
  const [batchDefault, setBatchDefault] = useState("");
  const [expiryDefault, setExpiryDefault] = useState("");
  const [units, setUnits] = useState<Unit[]>([]);
  const [unitPrices, setUnitPrices] = useState<Record<string, string>>({});
  const [barcode, setBarcode] = useState("");
  /** Saved barcodes: `value` is what the person typed (cleared = remove on save). */
  const [codes, setCodes] = useState<{ id: string; was: string; value: string; unit: string | null }[]>([]);
  const [minPrice, setMinPrice] = useState("");
  const [rows, setRows] = useState<BatchRow[]>([]);
  const [note, setNote] = useState("");
  const [addQty, setAddQty] = useState("");
  const [addUnit, setAddUnit] = useState("unit");
  const [addBatch, setAddBatch] = useState("");
  const [addExpiry, setAddExpiry] = useState("");
  const receiveBranches = useMemo(() => branches.filter((b) => can("inventory.receive", b.id)), [branches, can]);
  const [addBranch, setAddBranch] = useState("");
  const branchName = useMemo(() => new Map(branches.map((b) => [b.id, b.name])), [branches]);

  const load = useCallback(async () => {
    if (!org || !id) return;
    setLoading(true); setError(null);
    const editable = branches.filter((b) => can("inventory.adjust", b.id) || can("inventory.manage_batches", b.id)).map((b) => b.id);
    const [p, cost, u, b, cats, br, tx, bc] = await Promise.all([
      supabase.from("products").select("sku, name, generic_name, strength, base_unit, prescription_class, selling_price, reorder_level, category_id, requires_expiry, initial_batch_number, initial_expiry_date, kind, active_ingredients, dosage_form, brand_id, tax_rate_id, reorder_quantity, notes, min_selling_price").eq("org_id", org.id).eq("id", id).maybeSingle(),
      supabase.from("v_product_costs").select("default_purchase_price").eq("product_id", id).maybeSingle(),
      supabase.from("product_units").select("id, name, factor, selling_price").eq("product_id", id).gt("factor", 1).order("factor"),
      editable.length
        ? supabase.from("batches").select("id, branch_id, batch_number, expiry_date, qty_on_hand").eq("product_id", id).in("branch_id", editable).gt("qty_on_hand", 0).neq("status", "disposed").order("expiry_date", { ascending: true, nullsFirst: false }).order("received_at")
        : Promise.resolve({ data: [], error: null }),
      supabase.from("product_categories").select("id, name").eq("org_id", org.id).eq("status", "active").order("name"),
      supabase.from("product_brands").select("id, name").eq("org_id", org.id).order("name"),
      supabase.from("tax_rates").select("id, name, rate_pct").eq("org_id", org.id).eq("status", "active"),
      supabase.from("product_barcodes").select("id, barcode, unit:unit_id(name)").eq("product_id", id).order("created_at"),
    ]);
    setLoading(false);
    const err = p.error ?? u.error ?? b.error;
    if (err || !p.data) return setError(err ? parseDbError(err).message : "Product not found.");
    const d = p.data;
    setSku(d.sku); setName(d.name); setGeneric(d.generic_name ?? ""); setStrength(d.strength ?? ""); setBaseUnit(d.base_unit);
    setRx(d.prescription_class as Rx); setPrice(String(d.selling_price)); setReorder(String(d.reorder_level ?? 0)); setCategory(d.category_id ?? "");
    setRequiresExpiry(d.requires_expiry);
    setKind(d.kind as Kind); setIngredients(d.active_ingredients ?? ""); setDosageForm(d.dosage_form ?? ""); setBrand(d.brand_id ?? ""); setTaxRate(d.tax_rate_id ?? "");
    setReorderQty(String(d.reorder_quantity ?? 0)); setNotes(d.notes ?? "");
    setMinPrice(d.min_selling_price != null ? String(d.min_selling_price) : "");
    setCodes((bc.data ?? []).map((x) => ({ id: x.id, was: x.barcode, value: x.barcode, unit: (x.unit as { name: string } | null)?.name ?? null })));
    setBarcode("");
    if (br.data) setBrands([{ value: "", label: "—" }, ...br.data.map((c) => ({ value: c.id, label: c.name }))]);
    if (tx.data) setTaxRates([{ value: "", label: "No tax" }, ...tx.data.map((t) => ({ value: t.id, label: `${t.name} (${t.rate_pct}%)` }))]); setBatchDefault(d.initial_batch_number ?? ""); setExpiryDefault(d.initial_expiry_date ?? "");
    setPurchase(cost.data?.default_purchase_price != null ? String(cost.data.default_purchase_price) : "");
    const list = (u.data ?? []) as Unit[];
    setUnits(list); setUnitPrices(Object.fromEntries(list.map((x) => [x.id, x.selling_price != null ? String(x.selling_price) : ""])));
    setRows(((b.data ?? []) as Omit<BatchRow, "num" | "exp" | "qty">[]).map((x) => ({ ...x, num: x.batch_number, exp: x.expiry_date ?? "", qty: String(x.qty_on_hand) })));
  }, [org, id, branches, can]);
  useEffect(() => { void load(); }, [load]);
  // A barcode scanned with the camera (Scan button below) fills the "Add a barcode" field.
  useEffect(() => { if (scanned) setBarcode(scanned); }, [scanned, scanId]);

  const unitLabel = plural(baseUnit);
  const addFactor = addUnit === "unit" ? 1 : units.find((x) => x.name === addUnit)?.factor ?? 1;
  const addN = num(addQty);
  const addTotal = addN != null && Number.isInteger(addN) && addN > 0 ? addN * addFactor : 0;
  const branchForAdd = addBranch || (branch && receiveBranches.some((b) => b.id === branch.id) ? branch.id : receiveBranches[0]?.id ?? "");
  const setRow = (rid: string, patch: Partial<BatchRow>) => setRows((r) => r.map((x) => (x.id === rid ? { ...x, ...patch } : x)));

  if (!canAnywhere("products.manage")) return <View style={{ padding: 16 }}><Banner text="Your role cannot edit products. Ask an administrator." /></View>;
  if (loading) return <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center" }}><ActivityIndicator color={colors.accent} /></View>;

  const save = async () => {
    if (!org || !id) return;
    setError(null);
    if (name.trim().length < 2) return setError("Enter the product name.");
    if (seeCost && purchase.trim() && parseAmountExpression(purchase) == null) return setError("Purchase price: enter a number, or box price / units per box (e.g. 22000/12).");
    const sp = num(price);
    if (sp == null || !(sp >= 0)) return setError(`Enter the selling price per ${baseUnit}.`);
    const lines: Record<string, unknown>[] = [];
    for (const r of rows) {
      const line: Record<string, unknown> = { batch_id: r.id };
      if (can("inventory.adjust", r.branch_id)) {
        const q = num(r.qty);
        if (q == null || !Number.isInteger(q) || q < 0) return setError(`Batch ${r.batch_number}: enter the quantity as a whole number.`);
        if (q !== r.qty_on_hand) Object.assign(line, { qty: q, was: r.qty_on_hand });
      }
      if (can("inventory.manage_batches", r.branch_id)) {
        const n = r.num.trim().toUpperCase();
        if (n && n !== r.batch_number) line.batch_number = n;
        if (r.exp !== (r.expiry_date ?? "")) line.expiry_date = r.exp || null;
      }
      if (Object.keys(line).length > 1) lines.push(line);
    }
    if (!category) return setError("Choose a category. Not listed? Pick “+ New category…” in the Category list.");
    if (addQty.trim() !== "" && (addN == null || !Number.isInteger(addN) || addN < 0)) return setError("Enter the quantity to add as a whole number.");
    if (addTotal > 0 && !branchForAdd) return setError("Choose the branch the new stock is in.");
    if (addTotal > 0 && requiresExpiry && !addExpiry) return setError("Enter the expiry date of the stock being added.");
    setBusy(true);
    const { error: e1 } = await supabase.from("products").update({
      sku: sku.trim(), name: name.trim(), generic_name: generic.trim() || null, strength: strength.trim() || null, category_id: category || null,
      prescription_class: rx, selling_price: sp, reorder_level: num(reorder) ?? 0, reorder_quantity: num(reorderQty) ?? 0,
      kind, active_ingredients: ingredients.trim() || null, dosage_form: dosageForm.trim() || null, brand_id: brand || null, tax_rate_id: taxRate || null,
      notes: notes.trim() || null, requires_expiry: requiresExpiry, min_selling_price: num(minPrice),
      initial_batch_number: batchDefault.trim().toUpperCase() || null, initial_expiry_date: expiryDefault || null,
      ...(seeCost ? { default_purchase_price: parseAmountExpression(purchase) } : {}),
    }).eq("id", id).eq("org_id", org.id);
    if (e1) { setBusy(false); failure(); return setError(e1.code === "23505" ? "Another product already uses this product code." : parseDbError(e1).message); }
    for (const u of units) {
      const v = num(unitPrices[u.id] ?? "");
      if (v != null && v !== u.selling_price) {
        const { error: e } = await supabase.from("product_units").update({ selling_price: v }).eq("id", u.id);
        if (e) { setBusy(false); failure(); return setError(`Details saved, but the ${u.name.toLowerCase()} price was not: ${parseDbError(e).message}`); }
      }
    }
    // Barcode corrections: a changed value replaces the barcode, a cleared one removes it.
    for (const c of codes) {
      const v = c.value.trim();
      if (v === c.was) continue;
      const { error: e } = v === ""
        ? await supabase.from("product_barcodes").delete().eq("id", c.id).eq("org_id", org.id)
        : await supabase.from("product_barcodes").update({ barcode: v }).eq("id", c.id).eq("org_id", org.id);
      if (e) { setBusy(false); failure(); await load(); return setError(e.code === "23505" ? `Details saved, but barcode ${v} already belongs to another product.` : `Details saved, but a barcode was not changed: ${parseDbError(e).message}`); }
    }
    if (barcode.trim()) {
      const { error: e } = await supabase.from("product_barcodes").insert({ org_id: org.id, product_id: id, barcode: barcode.trim() });
      if (e) { setBusy(false); failure(); return setError(e.code === "23505" ? `Details saved, but barcode ${barcode.trim()} already belongs to a product.` : parseDbError(e).message); }
    }
    let message = "Product updated.";
    if (lines.length || addTotal > 0) {
      const { data, error: e2 } = await supabase.rpc("edit_product_stock", {
        p_product: id, p_batches: lines as never,
        p_add: addTotal > 0 ? { branch_id: branchForAdd, qty: addTotal, batch_number: addBatch.trim().toUpperCase() || null, expiry_date: addExpiry || null } : undefined,
        p_note: note.trim() || undefined,
      });
      if (e2) { setBusy(false); failure(); await load(); return setError(`Details saved, but the stock was not changed: ${parseDbError(e2).message}`); }
      const r = data as { posted: number; pending: number; details_changed: number; added: number };
      if (r.pending) message += " The quantity change was sent for approval.";
      if (r.added) message += ` ${r.added} ${unitLabel} added.`;
    }
    setBusy(false);
    success();
    router.replace({ pathname: "/product/[id]", params: { id, saved: message } });
  };

  return (
    <KeyboardAvoidingView behavior={undefined} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        <Card style={{ gap: 12 }}>
          <Field label="Product name *"><Input style={s.input} value={name} onChangeText={setName} accessibilityLabel="Product name" /></Field>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Field label="Generic name"><Input style={s.input} value={generic} onChangeText={setGeneric} /></Field>
            <Field label="Strength"><Input style={s.input} value={strength} onChangeText={setStrength} /></Field>
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Field label="Product code"><Input style={[s.input, { fontFamily: "monospace" }]} value={sku} onChangeText={setSku} autoCapitalize="characters" /></Field>
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1, minWidth: 0 }}><Dropdown label="Product type" value={kind} options={[...KINDS]} onChange={setKind} /></View>
            <Field label="Dosage form"><Input style={s.input} value={dosageForm} onChangeText={setDosageForm} placeholder="e.g. Tablet" placeholderTextColor={colors.muted} /></Field>
          </View>
          <Field label="Active ingredients"><Input style={s.input} value={ingredients} onChangeText={setIngredients} placeholder="e.g. Paracetamol 500mg" placeholderTextColor={colors.muted} /></Field>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1, minWidth: 0 }}><CategoryPicker value={category} onChange={setCategory} /></View>
            <View style={{ flex: 1, minWidth: 0 }}><Dropdown label="Brand" value={brand} options={brands} onChange={setBrand} /></View>
          </View>
        </Card>

        <Card style={{ gap: 12 }}>
          <LabelText style={[s.sectionTitle, { fontSize: 16 }]}>Barcodes</LabelText>
          <Text style={s.small}>Correct a barcode, clear it to remove it, or add a new one. Scanning any of them at the till finds this product.</Text>
          {codes.map((c) => (
            <Field key={c.id} label={c.unit ? `Barcode (${c.unit})` : "Barcode"}>
              <Input style={[s.input, { fontFamily: "monospace" }]} value={c.value} onChangeText={(t) => setCodes((all) => all.map((x) => (x.id === c.id ? { ...x, value: t } : x)))}
                placeholder="Cleared: removed on save" placeholderTextColor={colors.muted} accessibilityLabel={`Barcode ${c.was}`} />
            </Field>
          ))}
          <Field label="Add a barcode">
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Input style={[s.input, { flex: 1, fontFamily: "monospace" }]} value={barcode} onChangeText={setBarcode} placeholder="Scan or type the number" placeholderTextColor={colors.muted} accessibilityLabel="Add a barcode" />
              <Pressable accessibilityRole="button" accessibilityLabel="Scan barcode" onPress={() => router.push({ pathname: "/scan", params: { mode: "capture", returnTo: "edit", productId: id } })} style={{ width: 52, height: 52, borderRadius: radius.sm, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" }}>
                <Icon name="scan" color={colors.onAccentSoft} size={24} />
              </Pressable>
            </View>
          </Field>
        </Card>

        <Card style={{ gap: 12 }}>
          <LabelText style={[s.sectionTitle, { fontSize: 16 }]}>Prices</LabelText>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Field label={`Price per ${baseUnit} *`}><Input style={s.input} value={price} onChangeText={setPrice} keyboardType="decimal-pad" accessibilityLabel={`Price per ${baseUnit}`} /></Field>
            {seeCost ? <Field label={`Purchase price per ${baseUnit}`}><Input style={s.input} value={purchase} onChangeText={setPurchase} autoCapitalize="none" autoCorrect={false} placeholder="e.g. 1500 or 22000/12" placeholderTextColor={colors.muted} />{isAmountExpression(purchase) ? <Text style={{ color: colors.accent, fontSize: 12, fontWeight: "600" }}>= {formatMoney(parseAmountExpression(purchase) ?? 0, org?.currency_code ?? "UGX")} per {baseUnit}</Text> : purchase.trim() && parseAmountExpression(purchase) == null ? <Text style={{ color: colors.danger, fontSize: 12 }}>Enter a number, or box price / units (e.g. 22000/12)</Text> : <Text style={s.small}>Or box price / units per box, e.g. 22000/12</Text>}</Field> : null}
          </View>
          <Field label={`Lowest selling price per ${baseUnit}`}><Input style={s.input} value={minPrice} onChangeText={setMinPrice} keyboardType="decimal-pad" placeholder="Purchase cost" placeholderTextColor={colors.muted} accessibilityLabel="Lowest selling price" /></Field>
          <Text style={s.small}>Sellers can agree a lower price with a customer at the till, but never below this. Blank: the purchase cost is the limit. Owners are not limited.</Text>
          {units.length ? (
            <View style={{ flexDirection: "row", gap: 10 }}>
              {units.map((u) => <Field key={u.id} label={`Price per ${u.name.toLowerCase()} (${u.factor})`}><Input style={s.input} value={unitPrices[u.id] ?? ""} onChangeText={(t) => setUnitPrices((m) => ({ ...m, [u.id]: t }))} keyboardType="decimal-pad" placeholder="auto" placeholderTextColor={colors.muted} /></Field>)}
            </View>
          ) : null}
        </Card>

        <Card style={{ gap: 12 }}>
          <LabelText style={[s.sectionTitle, { fontSize: 16 }]}>Stock control</LabelText>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Field label={`Reorder level (${unitLabel})`}><Input style={s.input} value={reorder} onChangeText={setReorder} keyboardType="number-pad" /></Field>
            <Field label="Reorder quantity"><Input style={s.input} value={reorderQty} onChangeText={setReorderQty} keyboardType="number-pad" /></Field>
          </View>
          <Dropdown label="Tax rate" value={taxRate} options={taxRates} onChange={setTaxRate} />
        </Card>

        <Card style={{ gap: 12 }}>
          <LabelText style={[s.sectionTitle, { fontSize: 16 }]}>Dispensing controls</LabelText>
          <View style={{ gap: 8 }}>{RX.map((r) => <Chip key={r.v} on={rx === r.v} label={r.l} onPress={() => setRx(r.v)} />)}</View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ flex: 1 }}><Text style={{ color: colors.fg, fontWeight: "600" }}>Batches require an expiry date</Text></View>
            <Switch value={requiresExpiry} onValueChange={setRequiresExpiry} accessibilityLabel="Batches require an expiry date" trackColor={{ true: colors.accent, false: colors.outline }} />
          </View>
          <Field label="Notes"><Input style={[s.input, { height: 80, textAlignVertical: "top", paddingTop: 10 }]} value={notes} onChangeText={setNotes} multiline /></Field>
        </Card>

        <Card style={{ gap: 12 }}>
          <LabelText style={[s.sectionTitle, { fontSize: 16 }]}>Batch and expiry for new stock</LabelText>
          <Text style={s.small}>Filled in for you when this product's stock is received.</Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Field label="Batch number"><Input style={[s.input, { fontFamily: "monospace" }]} value={batchDefault} onChangeText={setBatchDefault} autoCapitalize="characters" /></Field>
            <Field label="Expiry date"><DateField value={expiryDefault} onChange={setExpiryDefault} clearable accessibilityLabel="Default expiry date" /></Field>
          </View>
        </Card>

        <Card style={{ gap: 12 }}>
          <LabelText style={[s.sectionTitle, { fontSize: 16 }]}>Stock</LabelText>
          <Text style={s.small}>Quantities are in {unitLabel}{units.length ? ` (${units.map((u) => `1 ${u.name.toLowerCase()} = ${u.factor}`).join(", ")})` : ""}. A changed quantity is saved as a stock adjustment, so the history stays correct.</Text>
          {rows.length ? rows.map((r) => {
            const canQty = can("inventory.adjust", r.branch_id);
            const canDetails = can("inventory.manage_batches", r.branch_id);
            return (
              <View key={r.id} style={{ gap: 8, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.outline }}>
                <Text style={s.small}>{branchName.get(r.branch_id) ?? "Branch"} · was {r.qty_on_hand} {unitLabel}</Text>
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <Field label="Batch number"><Input style={[s.input, { fontFamily: "monospace" }]} value={r.num} onChangeText={(t) => setRow(r.id, { num: t })} editable={canDetails} autoCapitalize="characters" accessibilityLabel={`Batch number of ${r.batch_number}`} /></Field>
                  <Field label={`Quantity (${unitLabel})`}><Input style={s.input} value={r.qty} onChangeText={(t) => setRow(r.id, { qty: t })} editable={canQty} keyboardType="number-pad" accessibilityLabel={`Quantity of ${r.batch_number}`} /></Field>
                </View>
                {canDetails ? <Field label="Expiry date"><DateField value={r.exp} onChange={(t) => setRow(r.id, { exp: t })} clearable={!requiresExpiry} accessibilityLabel={`Expiry date of ${r.batch_number}`} /></Field> : <Text style={s.small}>{r.exp ? `Expiry ${r.exp}` : "No expiry date"}</Text>}
              </View>
            );
          }) : <Text style={s.small}>No stock on hand in your branches.</Text>}
          {rows.length ? <Field label="Reason for the change"><Input style={s.input} value={note} onChangeText={setNote} placeholder="Optional, e.g. Recount on shelf" placeholderTextColor={colors.muted} /></Field> : null}
          {receiveBranches.length ? (
            <View style={{ gap: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.outline }}>
              <LabelText style={{ color: colors.fg, fontWeight: "700" }}>Add more stock</LabelText>
              <Field label="Quantity"><Input style={s.input} value={addQty} onChangeText={setAddQty} keyboardType="number-pad" placeholder="0" placeholderTextColor={colors.muted} accessibilityLabel="Quantity to add" /></Field>
              <View>
                <Label>Counted in</Label>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  <Chip on={addUnit === "unit"} label={unitLabel} onPress={() => setAddUnit("unit")} />
                  {units.map((u) => <Chip key={u.id} on={addUnit === u.name} label={`${u.name}s (${u.factor})`} onPress={() => setAddUnit(u.name)} />)}
                </View>
              </View>
              {receiveBranches.length > 1 ? <Dropdown label="Branch" value={branchForAdd} options={receiveBranches.map((b) => ({ value: b.id, label: b.name }))} onChange={setAddBranch} /> : null}
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Field label="Batch number"><Input style={[s.input, { fontFamily: "monospace" }]} value={addBatch} onChangeText={setAddBatch} autoCapitalize="characters" placeholder={batchDefault || "As on pack"} placeholderTextColor={colors.muted} /></Field>
                <Field label={`Expiry date${requiresExpiry && addTotal ? " *" : ""}`}><DateField value={addExpiry} onChange={setAddExpiry} minimumDate={new Date()} clearable accessibilityLabel="Expiry date of the stock being added" /></Field>
              </View>
              <Text style={{ color: addTotal ? colors.accent : colors.muted, fontWeight: "600" }}>{addTotal ? `Adds ${addTotal} ${unitLabel} as a new batch.` : "No new stock will be added."}</Text>
            </View>
          ) : null}
        </Card>

        <Button title="Save changes" onPress={save} loading={busy} disabled={!name.trim()} />
      </ScrollView>
      <FloatingError text={error} onClose={() => setError(null)} />
    </KeyboardAvoidingView>
  );
}
