import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { businessDate, formatMoney, parseDbError } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Banner, Button, Card, Empty, Pill, s } from "@/components/ui";
import { DateField, toIsoDate } from "@/components/pickers";
import { colors, spacing, fmtDate } from "@/lib/theme";
import { Input, LabelText } from "@/components/info";

type Line = { id: string; product_id: string; qty_ordered: number; qty_received: number; unit_cost_estimate: number; products: { name: string; sku: string; base_unit: string; requires_expiry: boolean; initial_batch_number: string | null; initial_expiry_date: string | null } };
type Order = { id: string; org_id: string; branch_id: string; supplier_id: string; po_number: string; status: string; order_date: string; expected_date: string | null; notes: string | null; created_by: string; suppliers: { name: string; payment_terms_days: number } | null; purchase_order_lines: Line[] };
type ReceiveLine = { line: Line; batch: string; expiry: string; quantity: string; cost: string };

export default function PurchaseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { org, branches, can, session } = useSession();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receiving, setReceiving] = useState(false);
  const [draftReceiptId, setDraftReceiptId] = useState<string | null>(null);
  const [receiveLines, setReceiveLines] = useState<ReceiveLine[]>([]);
  const [invoice, setInvoice] = useState("");
  const [invoiceDate, setInvoiceDate] = useState("");
  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true); setError(null);
    const { data, error: e } = await supabase.from("purchase_orders").select("id, org_id, branch_id, supplier_id, po_number, status, order_date, expected_date, notes, created_by, suppliers(name, payment_terms_days), purchase_order_lines(id, product_id, qty_ordered, qty_received, unit_cost_estimate, products(name, sku, base_unit, requires_expiry, initial_batch_number, initial_expiry_date))").eq("id", id).maybeSingle();
    if (e) setError(e.message); else setOrder(data as unknown as Order | null);
    setLoading(false);
  }, [id]);
  useEffect(() => { void load(); }, [load]);
  const act = async (action: "approve" | "reject") => {
    if (!order) return;
    setBusy(true);
    const { error: e } = await supabase.rpc("decide_purchase_order", { p_id: order.id, p_approve: action === "approve" });
    setBusy(false);
    if (e) Alert.alert("Decision not completed", parseDbError(e).message); else Alert.alert("Purchase order updated", action === "approve" ? "Order approved." : "Order returned to draft.");
    await load();
  };
  const beginReceive = () => {
    if (!order) return;
    const remaining = order.purchase_order_lines.filter((l) => l.qty_received < l.qty_ordered);
    if (!remaining.length) { Alert.alert("Nothing outstanding", "All ordered quantities have already been received."); return; }
    setReceiveLines(remaining.map((line) => ({ line, batch: line.products.initial_batch_number ?? "", expiry: line.products.initial_expiry_date && line.products.initial_expiry_date > toIsoDate(new Date()) ? line.products.initial_expiry_date : "", quantity: String(line.qty_ordered - line.qty_received), cost: String(line.unit_cost_estimate) })));
    const today = businessDate(new Date(), org?.timezone ?? "Africa/Kampala");
    setInvoiceDate(today); setReceiving(true);
  };
  const postReceipt = async () => {
    if (!order || !org) return;
    if (receiveLines.some((l) => !l.batch.trim() || Number(l.quantity) <= 0 || !Number.isFinite(Number(l.cost)) || (l.line.products.requires_expiry && !l.expiry))) { Alert.alert("Complete receiving details", "Each line needs a batch number, positive received quantity, cost, and expiry date when the product requires expiry tracking."); return; }
    setBusy(true);
    try {
      const today = businessDate(new Date(), org.timezone);
      let receiptId = draftReceiptId;
      if (!receiptId) {
        const { data, error: saveError } = await supabase.rpc("save_goods_receipt", { p_id: null, p_branch: order.branch_id, p_supplier: order.supplier_id, p_po: order.id, p_invoice_number: invoice || null, p_invoice_date: invoiceDate || null, p_received_date: today, p_notes: null, p_lines: receiveLines.map((r) => ({ po_line_id: r.line.id, product_id: r.line.product_id, batch_number: r.batch.trim(), expiry_date: r.expiry || null, qty_received: Number(r.quantity), qty_free: 0, unit_cost: Number(r.cost) })) });
        if (saveError) throw saveError;
        if (!data) throw new Error("The server did not return a receipt ID. Check receipts before retrying.");
        receiptId = data;
        setDraftReceiptId(data);
      }
      const { error: postError } = await supabase.rpc("post_goods_receipt", { p_id: receiptId });
      if (postError) throw postError;
      setDraftReceiptId(null); setReceiving(false); Alert.alert("Goods received", "Receipt posted. Inventory batches and supplier payable were updated."); await load();
    } catch (e) {
      Alert.alert("Receipt not posted", parseDbError(e).message);
    } finally { setBusy(false); }
  };
  if (loading && !order) return <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.bg }}><ActivityIndicator color={colors.accent}/></View>;
  if (!order) return <View style={{ flex: 1, backgroundColor: colors.bg, padding: 16 }}><Banner text={error ?? "Purchase order not found or unavailable."} tone="danger"/><Button title="Retry" onPress={() => void load()}/></View>;
  const branchAllowed = branches.some((b) => b.id === order.branch_id);
  const canApprove = can("purchasing.approve_po", order.branch_id);
  const canReceive = can("inventory.receive", order.branch_id);
  return <ScrollView contentContainerStyle={{ padding: spacing.screen, paddingBottom: 36, gap: 12 }}>
    {error ? <Banner text={error} tone="danger"/> : null}
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><View style={{ flex: 1 }}><Text style={s.title}>{order.po_number}</Text><Text style={s.small}>{order.suppliers?.name} · {fmtDate(order.order_date)}</Text></View><Pill tone={order.status === "approved" || order.status === "received" ? "success" : order.status === "pending_approval" || order.status === "partially_received" ? "warning" : "neutral"}>{order.status.replace(/_/g, " ")}</Pill></View>
    {!branchAllowed ? <Banner text="This branch is outside your current access scope." tone="danger"/> : null}
    {order.status === "draft" && can("purchasing.create_po", order.branch_id) ? <Button title="Edit draft order" variant="secondary" onPress={() => router.push(`/purchase/new?id=${order.id}`)}/> : null}
    <Card><LabelText style={s.sectionTitle}>Order summary</LabelText><View style={s.row}><Text style={s.muted}>Supplier</Text><Text style={{ color: colors.fg }}>{order.suppliers?.name ?? "—"}</Text></View><View style={s.row}><Text style={s.muted}>Expected</Text><Text style={{ color: colors.fg }}>{order.expected_date ?? "Not set"}</Text></View>{order.notes ? <Text style={[s.small, { marginTop: 8 }]}>{order.notes}</Text> : null}</Card>
    <Card><LabelText style={s.sectionTitle}>Items · receive against batches</LabelText>{order.purchase_order_lines.map((line) => <View key={line.id} style={[s.row, { alignItems: "flex-start" }]}><View style={{ flex: 1 }}><Text style={{ color: colors.fg, fontWeight: "700" }}>{line.products.name}</Text><Text style={s.small}>{line.products.sku} · {formatMoney(line.unit_cost_estimate, org?.currency_code ?? "UGX")} / {line.products.base_unit}</Text></View><View style={{ alignItems: "flex-end" }}><Text style={{ color: colors.fg, fontWeight: "700" }}>{line.qty_received}/{line.qty_ordered} {line.products.base_unit}</Text><Text style={s.small}>{line.qty_ordered - line.qty_received} outstanding</Text></View></View>)}{order.purchase_order_lines.length === 0 ? <Empty text="No lines in this purchase order."/> : null}</Card>
    {order.status === "pending_approval" && canApprove && order.created_by !== session?.user.id ? <Card><LabelText style={s.sectionTitle}>Approval required</LabelText><LabelText style={s.small}>The server checks your approval permission and separation of duties.</LabelText><View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}><View style={{ flex: 1 }}><Button title="Return to draft" variant="secondary" onPress={() => void act("reject")} loading={busy}/></View><View style={{ flex: 1 }}><Button title="Approve order" onPress={() => void act("approve")} loading={busy}/></View></View></Card> : order.status === "pending_approval" ? <Banner text={order.created_by === session?.user.id ? "Another authorised approver must decide this order." : "You do not have approval permission for this order."}/> : null}
    {(order.status === "approved" || order.status === "partially_received") && canReceive && branchAllowed ? <Button title="Receive goods" onPress={beginReceive}/> : null}
    {receiving ? <Card><Text style={s.title}>{draftReceiptId ? "Post saved receipt" : "Receive goods"}</Text><Text style={s.small}>{draftReceiptId ? "A draft receipt is saved. Retry posting to update stock; it will not create another receipt." : "Posting records new batches and updates stock and payables atomically."}</Text>{!draftReceiptId ? <><Input style={[s.input, { marginTop: 12 }]} placeholder="Supplier invoice number (optional)" placeholderTextColor={colors.muted} value={invoice} onChangeText={setInvoice}/><DateField value={invoiceDate} onChange={setInvoiceDate} maximumDate={new Date()} placeholder="Invoice date · tap to choose" clearable accessibilityLabel="Invoice date" style={{ marginTop: 8 }}/>{receiveLines.map((item, index) => <View key={item.line.id} style={{ marginTop: 14, gap: 7 }}><Text style={{ color: colors.fg, fontWeight: "700" }}>{item.line.products.name} · {item.line.qty_ordered - item.line.qty_received} outstanding</Text><Input style={s.input} placeholder="Batch number" placeholderTextColor={colors.muted} value={item.batch} onChangeText={(v) => setReceiveLines((all) => all.map((r, i) => i === index ? { ...r, batch: v } : r))}/><DateField value={item.expiry} placeholder={item.line.products.requires_expiry ? "Expiry date (required) · tap to choose" : "Expiry date (optional) · tap to choose"} clearable={!item.line.products.requires_expiry} accessibilityLabel="Expiry date" onChange={(v) => setReceiveLines((all) => all.map((r, i) => i === index ? { ...r, expiry: v } : r))}/><View style={{ flexDirection: "row", gap: 8 }}><Input style={[s.input, { flex: 1 }]} keyboardType="number-pad" placeholder="Qty received" placeholderTextColor={colors.muted} value={item.quantity} onChangeText={(v) => setReceiveLines((all) => all.map((r, i) => i === index ? { ...r, quantity: v } : r))}/><Input style={[s.input, { flex: 1 }]} keyboardType="decimal-pad" placeholder="Unit cost" placeholderTextColor={colors.muted} value={item.cost} onChangeText={(v) => setReceiveLines((all) => all.map((r, i) => i === index ? { ...r, cost: v } : r))}/></View></View>)}</> : null}<View style={{ marginTop: 14, gap: 8 }}><Button title="Post goods receipt" onPress={() => void postReceipt()} loading={busy}/><Button title="Cancel" variant="secondary" onPress={() => setReceiving(false)}/></View></Card> : null}
  </ScrollView>;
}
