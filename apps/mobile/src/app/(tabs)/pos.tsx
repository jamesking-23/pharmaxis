import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, FlatList, Modal, Pressable, ScrollView, Share, Text, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { businessDate, computeCart, formatMoney, parseDbError, validatePayments } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Banner, Button, Card, Empty, Pill, s } from "@/components/ui";
import { colors, spacing } from "@/lib/theme";
import { getSellableFefoBatches, resolveScannedProduct } from "@/lib/pos-workflow";

type Product = { id: string; sku: string; name: string; generic_name: string | null; strength: string | null; base_unit: string; selling_price: number; prescription_class: string; tax_rate_pct: number | null; tax_inclusive: boolean | null; status: string };
type Batch = { id: string; product_id: string; batch_number: string; expiry_date: string | null; qty_on_hand: number; status: "available" | "quarantined" | "recalled" | "damaged" | "disposed"; received_at: string | null };
type Unit = { id: string; product_id: string; name: string; factor: number; selling_price: number; is_default_sale_unit: boolean };
type Method = { id: string; code: string; name: string; kind: "cash" | "mobile_money" | "bank_transfer" | "card" | "credit" | "other"; requires_reference: boolean };
type Snapshot = { products: Product[]; units: Unit[]; batches: Batch[]; barcodes: { barcode: string; product_id: string; unit_id: string | null }[]; payment_methods: Method[]; settings: { min_days_to_expiry_for_sale?: number; max_discount_pct?: number } };
type Line = { key: string; product: Product; unitId: string | null; unitName: string; factor: number; unitPrice: number; quantity: number; discount: number };
type ReceiptLine = { name: string; quantity: number; unit: string; price: number; discount: number; total: number };
type SaleRequest = { clientTxnId: string; branchId: string; methodName: string; expectedTotal: number; lines: ReceiptLine[]; payload: { client_txn_id: string; branch_id: string; origin: "online"; items: { product_id: string; unit_id: string | null; quantity: number; unit_price: number; discount_amount: number }[]; payments: { payment_method_id: string; amount: number; tendered?: number; reference?: string }[] } };
type Receipt = { number: string; total: number; lines: ReceiptLine[]; method: string; status: string };

function uuid() { return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); }); }

export default function Pos() {
  const { org, branch, can } = useSession();
  const { barcode, unitId } = useLocalSearchParams<{ barcode?: string; unitId?: string }>();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<Line[]>([]);
  const [chargeOpen, setChargeOpen] = useState(false);
  const [methodId, setMethodId] = useState("");
  const [tendered, setTendered] = useState("");
  const [reference, setReference] = useState("");
  const [discountProduct, setDiscountProduct] = useState<string | null>(null);
  const [discountDraft, setDiscountDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [retryRequest, setRetryRequest] = useState<SaleRequest | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const previousBranch = useRef(branch?.id ?? null);
  const currency = org?.currency_code ?? "UGX";
  const load = useCallback(async () => {
    if (!branch) { setSnapshot(null); return; }
    setLoading(true); setError(null);
    const { data, error: e } = await supabase.rpc("get_pos_snapshot", { p_branch: branch.id });
    if (e) { setError(parseDbError(e).message); setSnapshot(null); }
    else { const d = data as unknown as Snapshot; setSnapshot(d); setMethodId((current) => d.payment_methods.some((method) => method.id === current && method.kind !== "credit") ? current : d.payment_methods.find((method) => method.kind !== "credit")?.id || ""); }
    setLoading(false);
  }, [branch]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (previousBranch.current !== (branch?.id ?? null)) {
      setCart([]);
      setSuccess(null);
      if (!retryRequest) setChargeOpen(false);
      previousBranch.current = branch?.id ?? null;
    }
  }, [branch?.id, retryRequest]);
  const today = businessDate(new Date(), org?.timezone);
  const sellableBatches = useCallback((p: Product) => getSellableFefoBatches(snapshot?.batches ?? [], p.id, today, snapshot?.settings?.min_days_to_expiry_for_sale ?? 0), [snapshot, today]);
  const availability = useCallback((p: Product) => sellableBatches(p).reduce((sum, b) => sum + b.qty_on_hand, 0), [sellableBatches]);
  const add = useCallback((p: Product, scannedUnitId: string | null = null) => {
    if (p.prescription_class !== "none") { Alert.alert("Prescription required", "Prescription dispensing is not available in this mobile sales flow. Use the authorised dispensing workflow."); return; }
    const unit = scannedUnitId ? snapshot?.units.find((candidate) => candidate.id === scannedUnitId && candidate.product_id === p.id) : undefined;
    const factor = unit?.factor ?? 1;
    const key = `${p.id}:${unit?.id ?? "base"}`;
    if (availability(p) - cart.filter((l) => l.product.id === p.id).reduce((sum, l) => sum + l.quantity * l.factor, 0) < factor) { Alert.alert("No sellable stock in this snapshot", "Refresh stock or choose another product. The server rechecks available batches at payment."); return; }
    setCart((current) => { const found = current.find((l) => l.key === key); return found ? current.map((l) => l.key === key ? { ...l, quantity: l.quantity + 1 } : l) : [...current, { key, product: p, unitId: unit?.id ?? null, unitName: unit?.name ?? p.base_unit, factor, unitPrice: unit?.selling_price ?? p.selling_price, quantity: 1, discount: 0 }]; });
    setSuccess(null); setQuery("");
  }, [availability, cart, snapshot]);
  useEffect(() => {
    if (!barcode || !snapshot) return;
    const code = Array.isArray(barcode) ? barcode[0] : barcode;
    const barcodeEntry = snapshot.barcodes.find((item) => item.barcode === code);
    const found = resolveScannedProduct(snapshot.products, snapshot.barcodes, code);
    if (found) add(found, barcodeEntry?.unit_id ?? (Array.isArray(unitId) ? unitId[0] : unitId) ?? null); else setQuery(code);
    router.setParams({ barcode: undefined, unitId: undefined });
  }, [barcode, unitId, snapshot, add]);
  const matches = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!snapshot) return [];
    return snapshot.products.filter((p) => !term || `${p.name} ${p.generic_name ?? ""} ${p.strength ?? ""} ${p.sku}`.toLowerCase().includes(term) || snapshot.barcodes.some((b) => b.product_id === p.id && b.barcode.includes(term))).slice(0, 60);
  }, [snapshot, query]);
  const totals = useMemo(() => { try { return computeCart(cart.map((l) => ({ quantity: l.quantity, unitPrice: l.unitPrice, discountAmount: l.discount, taxRatePct: l.product.tax_rate_pct, taxInclusive: l.product.tax_inclusive }))); } catch { return null; } }, [cart]);
  const selectedMethod = snapshot?.payment_methods.find((m) => m.id === methodId);
  const sendSale = async () => {
    if (!branch || !snapshot) return;
    if (retryRequest && retryRequest.branchId !== branch.id) { setError("This unresolved sale belongs to a different branch. Switch back to that branch before retrying."); return; }
    if (!retryRequest && (!totals || !selectedMethod || cart.length === 0)) return;
    const cashTender = selectedMethod?.kind === "cash" ? (Number(tendered) || totals!.total) : totals?.total ?? 0;
    if (!retryRequest) {
      const paymentCheck = validatePayments(totals!.total, [{ kind: selectedMethod!.kind, amount: totals!.total, tendered: cashTender, reference, requiresReference: selectedMethod!.requires_reference }]);
      if (!paymentCheck.ok) { Alert.alert("Check payment", paymentCheck.errors.join("\n")); return; }
    }
    const clientTxnId = retryRequest?.clientTxnId ?? uuid();
    const requestBranchId = retryRequest?.branchId ?? branch.id;
    const lines = retryRequest?.lines ?? cart.map((l, i) => ({ name: l.product.name, quantity: l.quantity, unit: l.unitName, price: l.unitPrice, discount: l.discount, total: totals?.lines[i]?.lineTotal ?? 0 }));
    const requestMethodName = retryRequest?.methodName ?? selectedMethod!.name;
    const expectedTotal = retryRequest?.expectedTotal ?? totals!.total;
    const payload = retryRequest?.payload ?? {
      client_txn_id: clientTxnId,
      branch_id: branch.id,
      origin: "online" as const,
      items: cart.map((l) => ({ product_id: l.product.id, unit_id: l.unitId, quantity: l.quantity, unit_price: l.unitPrice, discount_amount: l.discount })),
      payments: [{ payment_method_id: selectedMethod!.id, amount: totals!.total, tendered: selectedMethod!.kind === "cash" ? cashTender : undefined, reference: reference || undefined }],
    };
    setRetryRequest({ clientTxnId, branchId: requestBranchId, methodName: requestMethodName, expectedTotal, lines, payload }); setBusy(true); setError(null);
    try {
      const { data, error: e } = await supabase.rpc("complete_sale", { p: payload });
      if (e) throw e;
      const result = data as { sale_number: string; status: string; total: number };
      setCart([]); setChargeOpen(false); setRetryRequest(null); setTendered(""); setReference(""); setSuccess(`${result.status === "duplicate" ? "Sale confirmed" : "Sale completed"} · ${result.sale_number} · ${formatMoney(result.total, currency)}`); setReceipt({ number: result.sale_number, total: result.total, lines, method: requestMethodName, status: result.status === "duplicate" ? "Confirmed after retry" : "Completed online" });
      void load();
    } catch (e) {
      const parsed = parseDbError(e);
      if (parsed.token !== "network" && !/network request failed|networkerror|failed to fetch|fetch failed|timeout|connection reset/i.test(`${parsed.message} ${String(e)}`)) setRetryRequest(null);
      setError(`Sale not confirmed: ${parsed.message}. Your cart is retained. Retry uses the same transaction key.`);
    } finally { setBusy(false); }
  };
  return <View style={{ flex: 1, padding: spacing.screen, paddingBottom: 92, gap: 10 }}>
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}><Text style={s.title}>Point of sale</Text><Pressable disabled={!!retryRequest} onPress={() => router.push("/(tabs)/scan?mode=pos")} accessibilityRole="button" accessibilityLabel="Scan a product barcode" style={{ paddingHorizontal: 14, minHeight: 40, borderRadius: 14, backgroundColor: colors.cardSolid, borderColor: colors.line, borderWidth: 1, justifyContent: "center", opacity: retryRequest ? 0.5 : 1 }}><Text style={{ color: colors.accent, fontWeight: "700" }}>⌁ Scan</Text></Pressable></View>
    {retryRequest ? <Banner text="A previous charge has an uncertain network result. Cart and payment details are locked. Retry sends the exact same transaction with the same idempotency key." tone="warning"/> : null}
    {!branch ? <Banner text="Choose one branch in More before making a sale." /> : null}
    {error ? <Banner text={error} tone="danger" /> : null}{success ? <Banner text={success} tone="info" /> : null}
    <View style={{ flexDirection: "row", gap: 8 }}><TextInput style={[s.input, { flex: 1 }]} placeholder="Search product, SKU or barcode" placeholderTextColor={colors.muted} value={query} onChangeText={setQuery} autoCapitalize="none" editable={!retryRequest} accessibilityLabel="Find a product to sell" returnKeyType="search"/><Pressable accessibilityRole="button" accessibilityLabel="Refresh live stock" onPress={() => void load()} style={{ width: 48, height: 48, borderRadius: 14, borderColor: colors.line, borderWidth: 1, backgroundColor: colors.cardSolid, alignItems: "center", justifyContent: "center" }}><Text style={{ color: colors.accent }}>↻</Text></Pressable></View>
    <View style={{ flex: 1, minHeight: 120 }}><FlatList data={matches} keyExtractor={(p) => p.id} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 7, paddingBottom: 10 }} ListEmptyComponent={<Card><Empty text={loading ? "Loading products and sellable batches…" : snapshot ? "Search for a product to add to the sale." : "POS snapshot unavailable. Reconnect and retry."} /></Card>} renderItem={({ item }) => { const batches = sellableBatches(item); const free = batches.reduce((n, b) => n + b.qty_on_hand, 0); const inCart = cart.filter((l) => l.product.id === item.id).reduce((sum, l) => sum + l.quantity * l.factor, 0); const sellable = item.prescription_class === "none" && free > inCart; const fefo = batches[0]; return <Pressable disabled={!sellable} onPress={() => add(item)}><Card style={{ paddingVertical: 11, opacity: sellable ? 1 : 0.58 }}><View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><View style={{ flex: 1 }}><Text style={{ color: colors.fg, fontWeight: "700" }}>{item.name}</Text><Text style={s.small}>{item.sku} · {formatMoney(item.selling_price, currency)} / {item.base_unit}</Text><Text style={[s.small, { color: fefo ? colors.accent : colors.muted }]}>{fefo ? `FEFO ${fefo.batch_number}${fefo.expiry_date ? ` · exp ${fefo.expiry_date}` : " · no expiry"}` : "No sellable batch"}</Text></View><Pill tone={sellable ? "success" : "warning"}>{item.prescription_class !== "none" ? "Prescription" : free > 0 ? `${free - inCart} base units available` : "Out of stock"}</Pill><Text style={{ color: colors.accent, fontSize: 22, fontWeight: "700" }}>＋</Text></View></Card></Pressable>; }} /></View>
    {can("sales.create") && branch ? <Card style={{ maxHeight: 260, paddingVertical: 10 }}><View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 5 }}><Text style={s.sectionTitle}>Current sale · {cart.reduce((n, l) => n + l.quantity, 0)} items</Text><Pressable disabled={busy || !!retryRequest} onPress={() => setCart([])}><Text style={{ color: colors.danger, fontSize: 12 }}>Clear</Text></Pressable></View><ScrollView keyboardShouldPersistTaps="handled">{cart.length ? cart.map((l) => <View key={l.key} style={[s.row, { gap: 8 }]}><View style={{ flex: 1 }}><Text style={{ color: colors.fg, fontWeight: "600" }}>{l.product.name} · {l.unitName}</Text><Text style={s.small}>{formatMoney(l.unitPrice, currency)} each{l.discount ? ` · discount ${formatMoney(l.discount, currency)}` : ""}</Text></View><Pressable disabled={busy || !!retryRequest} onPress={() => setCart((c) => c.map((x) => x.key === l.key ? { ...x, quantity: Math.max(1, x.quantity - 1) } : x))} style={{ padding: 9, minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}><Text style={{ color: colors.fg }}>−</Text></Pressable><Text style={{ color: colors.fg, fontWeight: "700" }}>{l.quantity}</Text><Pressable disabled={busy || !!retryRequest || cart.filter((x) => x.product.id === l.product.id).reduce((sum, x) => sum + x.quantity * x.factor, 0) + l.factor > availability(l.product)} onPress={() => setCart((c) => c.map((x) => x.key === l.key ? { ...x, quantity: x.quantity + 1 } : x))} style={{ padding: 9, minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}><Text style={{ color: colors.accent }}>＋</Text></Pressable>{can("sales.discount") ? <Pressable disabled={busy || !!retryRequest} onPress={() => { setDiscountProduct(l.key); setDiscountDraft(String(l.discount)); }}><Text style={{ color: colors.warning, fontSize: 11 }}>Disc.</Text></Pressable> : null}<Pressable disabled={busy || !!retryRequest} onPress={() => setCart((c) => c.filter((x) => x.key !== l.key))}><Text style={{ color: colors.danger, padding: 6 }}>×</Text></Pressable></View>) : <Empty text="No items yet. Search above or scan a barcode."/>}</ScrollView><View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 10 }}><View><Text style={s.small}>Sale total · server verified</Text><Text style={{ color: colors.fg, fontSize: 20, fontWeight: "800" }}>{formatMoney(totals?.total ?? 0, currency)}</Text></View><View style={{ minWidth: 120 }}><Button title={retryRequest ? "Retry pending sale" : "Charge"} onPress={() => { setChargeOpen(true); if (!retryRequest) setTendered(String(totals?.total ?? "")); }} disabled={retryRequest ? retryRequest.branchId !== branch?.id || !snapshot : !cart.length || !branch || !snapshot || !totals}/></View></View></Card> : <Banner text="This account does not have permission to create sales at the selected branch." tone="warning"/>}
    <Modal visible={discountProduct !== null} transparent animationType="slide" onRequestClose={() => setDiscountProduct(null)}><Pressable onPress={() => setDiscountProduct(null)} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.64)" }}/><View style={{ backgroundColor: colors.cardSolid, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 20, gap: 12 }}><Text style={s.title}>Line discount</Text><TextInput style={s.input} keyboardType="decimal-pad" placeholder="Discount amount" placeholderTextColor={colors.muted} value={discountDraft} onChangeText={setDiscountDraft} accessibilityLabel="Discount amount"/><Text style={s.small}>The server checks your discount permission and configured maximum before posting.</Text><Button title="Apply discount" onPress={() => { const line = cart.find((l) => l.key === discountProduct); const value = Number(discountDraft); if (!line || !Number.isFinite(value) || value < 0 || value > line.unitPrice * line.quantity) { Alert.alert("Invalid discount", "Enter an amount between zero and this line’s gross total."); return; } setCart((c) => c.map((l) => l.key === discountProduct ? { ...l, discount: value } : l)); setDiscountProduct(null); }}/><Button title="Cancel" variant="secondary" onPress={() => setDiscountProduct(null)}/></View></Modal>
    <Modal visible={chargeOpen} transparent animationType="slide" onRequestClose={() => { if (!retryRequest) setChargeOpen(false); }}><Pressable onPress={() => { if (!retryRequest) setChargeOpen(false); }} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.64)" }}/><View style={{ backgroundColor: colors.cardSolid, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderColor: colors.line, borderWidth: 1, padding: 20, paddingBottom: 28, gap: 12 }}><Text style={s.title}>Confirm sale</Text><Text style={{ color: colors.fg, fontSize: 24, fontWeight: "800" }}>{formatMoney(retryRequest?.expectedTotal ?? totals?.total ?? 0, currency)}</Text><Text style={s.small}>{retryRequest ? `Payment method · ${retryRequest.methodName}` : "Payment method"}</Text><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{!retryRequest ? snapshot?.payment_methods.filter((m) => m.kind !== "credit").map((m) => <Pressable key={m.id} disabled={!!retryRequest} onPress={() => setMethodId(m.id)} style={{ padding: 10, minHeight: 44, justifyContent: "center", borderRadius: 16, backgroundColor: methodId === m.id ? colors.accent : colors.bgRaised }}><Text style={{ color: methodId === m.id ? colors.onAccent : colors.fg }}>{m.name}</Text></Pressable>) : null}</View>{!retryRequest && selectedMethod?.kind === "cash" ? <TextInput style={s.input} keyboardType="decimal-pad" placeholder="Cash tendered" placeholderTextColor={colors.muted} value={tendered} editable={!retryRequest} onChangeText={setTendered} accessibilityLabel="Cash tendered"/> : null}{!retryRequest && selectedMethod?.requires_reference ? <TextInput style={s.input} placeholder="Payment reference" placeholderTextColor={colors.muted} value={reference} editable={!retryRequest} onChangeText={setReference} accessibilityLabel="Payment reference"/> : null}<Banner text="The server rechecks permissions, discount limits, batch eligibility and FEFO allocation before posting. If the connection drops, this sale remains in the cart." tone="info"/><Button title={busy ? "Confirming…" : retryRequest ? "Retry pending sale" : "Confirm payment"} onPress={() => void sendSale()} loading={busy} disabled={retryRequest ? retryRequest.branchId !== branch?.id : !selectedMethod}/><Button title="Back to cart" variant="secondary" onPress={() => { if (!retryRequest) setChargeOpen(false); }} disabled={!!retryRequest}/></View></Modal>
    <Modal visible={!!receipt} transparent animationType="fade" onRequestClose={() => setReceipt(null)}><View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.68)", justifyContent: "center", padding: 18 }}><Card style={{ backgroundColor: colors.cardSolid, gap: 12 }}><View style={{ alignItems: "center", gap: 5 }}><Pill>{receipt?.status ?? "Completed online"}</Pill><Text style={s.title}>Sale complete</Text><Text style={s.muted}>Receipt {receipt?.number}</Text><Text style={{ color: colors.fg, fontSize: 25, fontWeight: "800" }}>{formatMoney(receipt?.total ?? 0, currency)}</Text></View><View style={{ borderTopWidth: 1, borderTopColor: colors.line, borderBottomWidth: 1, borderBottomColor: colors.line }}>{receipt?.lines.map((line, i) => <View key={`${line.name}-${i}`} style={s.row}><Text style={{ color: colors.fg, flex: 1 }}>{line.name} · {line.unit} × {line.quantity}</Text><Text style={{ color: colors.fg, fontVariant: ["tabular-nums"] }}>{formatMoney(line.total, currency)}</Text></View>)}</View><Text style={s.small}>Payment recorded · {receipt?.method} · server confirmed</Text><Button title="Share receipt" variant="secondary" onPress={() => { if (!receipt) return; const body = [`PharmAxis · ${org?.name ?? "Pharmacy"}`, branch?.name ?? "", `Receipt ${receipt.number}`, ...receipt.lines.map((l) => `${l.name} · ${l.unit} × ${l.quantity} — ${formatMoney(l.total, currency)}`), `Total ${formatMoney(receipt.total, currency)}`, `Paid by ${receipt.method}`, receipt.status].filter(Boolean).join("\n"); void Share.share({ message: body }); }}/><Button title="Done" onPress={() => setReceipt(null)}/></Card></View></Modal>
  </View>;
}
