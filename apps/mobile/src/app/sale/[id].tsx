import { useCallback, useEffect, useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { formatMoney, parseDbError } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { cacheList, cachePut, cacheDelete } from "@/lib/cache";
import { Banner, Button, Card, Empty, Pill, s } from "@/components/ui";
import { colors, spacing, fmtDate, fmtDateTime } from "@/lib/theme";
import { Input, LabelText } from "@/components/info";

type Sale = { id: string; branch_id: string; sale_number: string; sold_at: string; status: string; subtotal: number; tax_total: number; discount_total: number; total: number; refunded_total: number; customer_id: string | null; customers: { full_name: string; phone: string | null } | null; sale_items: { id: string; product_name: string; unit_name: string; quantity: number; base_qty: number; unit_factor: number; qty_refunded: number; unit_price: number; line_total: number }[]; payments: { method_kind: string; amount: number; reference: string | null; status: string }[]; refunds: { id: string; refund_number: string; kind: string; reason: string; total: number; created_at: string }[] };
type Method = { id: string; name: string; kind: string };
type PendingRefund = { key: string; orgId: string; branchId: string; saleId: string; request: Record<string, unknown> };
function uuid() { return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); }); }

export default function SaleDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { org, can, session } = useSession();
  const [sale, setSale] = useState<Sale | null>(null);
  const [methods, setMethods] = useState<Method[]>([]);
  const [methodId, setMethodId] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [kind, setKind] = useState<"refund" | "reversal">("refund");
  const [pending, setPending] = useState<PendingRefund | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!org || !id) return;
    setLoading(true); setError(null);
    const [{ data, error: e }, { data: paymentMethods }] = await Promise.all([
      supabase.from("sales").select("id, branch_id, sale_number, sold_at, status, subtotal, tax_total, discount_total, total, refunded_total, customer_id, customers(full_name, phone), sale_items(id, product_name, unit_name, quantity, base_qty, unit_factor, qty_refunded, unit_price, line_total), payments(method_kind, amount, reference, status), refunds(id, refund_number, kind, reason, total, created_at)").eq("id", id).single(),
      supabase.from("payment_methods").select("id, name, kind").eq("org_id", org.id).eq("status", "active"),
    ]);
    if (e) { setError(parseDbError(e).message); setSale(null); } else if (!can("sales.view", data.branch_id)) { setError("Your role cannot view sales in this branch."); setSale(null); } else setSale(data as unknown as Sale);
    const m = (paymentMethods ?? []) as Method[]; setMethods(m); setMethodId((current) => m.some((x) => x.id === current) ? current : m.find((x) => x.kind !== "credit")?.id ?? "");
    const { data: saleCashSession } = data && session ? await supabase.from("cash_sessions").select("id").eq("branch_id", data.branch_id).eq("opened_by", session.user.id).eq("status", "open").maybeSingle() : { data: null };
    setSessionId(saleCashSession?.id ?? null);
    const saved = await cacheList<PendingRefund>(`refund-outbox:${org.id}:${id}:`);
    setPending(saved[0]?.value ?? null);
    setLoading(false);
  }, [org, id, session?.user.id, can]);
  useEffect(() => { void load(); }, [load]);

  const submit = async () => {
    if (!sale || !org || !session) return;
    const requestKind = pending?.request.kind === "reversal" ? "reversal" : pending?.request.kind === "refund" ? "refund" : kind;
    const requiredPermission = requestKind === "refund" ? "sales.refund" : "sales.reverse";
    if (!can(requiredPermission, sale.branch_id)) { Alert.alert("Permission required", `Your role cannot ${kind === "refund" ? "refund" : "reverse"} sales in this branch.`); return; }
    if (!reason.trim() && !pending) { Alert.alert("Reason required", "Enter a reason for the refund or reversal."); return; }
    setBusy(true); setError(null);
    let request = pending?.request;
    if (!request) {
      const items = sale.sale_items.map((item) => ({ sale_item_id: item.id, base_qty: Math.max(0, Math.min(item.base_qty - item.qty_refunded, Math.floor(Number(quantities[item.id] ?? 0)))) })).filter((item) => item.base_qty > 0);
      if (!items.length) { setBusy(false); Alert.alert("Select quantity", "Enter a return quantity for at least one line."); return; }
      const key = uuid();
      request = { client_refund_id: key, sale_id: sale.id, kind, reason: reason.trim(), payment_method_id: methodId, cash_session_id: sessionId, items };
      const entry: PendingRefund = { key: `refund-outbox:${org.id}:${sale.id}:${key}`, orgId: org.id, branchId: sale.branch_id, saleId: sale.id, request };
      await cachePut(entry.key, entry); setPending(entry);
    }
    const { error: e } = await supabase.rpc("refund_sale", { p: request as never });
    setBusy(false);
    if (e) { setError(parseDbError(e).message); Alert.alert("Refund not confirmed", `${parseDbError(e).message}\n\nThe same request is saved on this device for a safe retry.`); return; }
    if (pending) await cacheDelete(pending.key);
    setPending(null); setReason(""); setQuantities({});
    Alert.alert(kind === "refund" ? "Refund recorded" : "Reversal recorded", "The server processed stock and financial updates.");
    await load();
  };
  const eligible = sale && sale.status !== "refunded" && sale.status !== "voided";
  const mayRefund = sale && can("sales.refund", sale.branch_id);
  const mayReverse = sale && can("sales.reverse", sale.branch_id);
  const method = methods.find((m) => m.id === methodId);
  return <ScrollView contentContainerStyle={{ padding: spacing.screen, paddingBottom: 40, gap: 12 }}>
    {error ? <Banner text={error} tone="danger"/> : null}
    {loading && !sale ? <Card><Empty text="Loading transaction…"/></Card> : sale ? <>
      <Card><View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><Text style={s.title}>{sale.sale_number}</Text><Pill tone={sale.status === "completed" ? "success" : sale.status === "partially_refunded" ? "warning" : "neutral"}>{sale.status.replace(/_/g, " ")}</Pill></View><Text style={s.small}>{fmtDateTime(sale.sold_at)}</Text><Text style={{ color: colors.fg, marginTop: 10 }}>{sale.customers?.full_name ?? "Walk-in customer"}{sale.customers?.phone ? ` · ${sale.customers.phone}` : ""}</Text>{sale.sale_items.map((line) => <View key={line.id} style={[s.row, { gap: 8 }]}><View style={{ flex: 1 }}><Text style={{ color: colors.fg, fontWeight: "600" }}>{line.product_name}</Text><Text style={s.small}>{line.quantity} {line.unit_name} × {formatMoney(line.unit_price, org?.currency_code ?? "UGX")}{line.qty_refunded ? ` · ${line.qty_refunded} returned` : ""}</Text></View><Text style={{ color: colors.fg, fontWeight: "700" }}>{formatMoney(line.line_total, org?.currency_code ?? "UGX")}</Text></View>)}<Text style={s.small}>Subtotal {formatMoney(sale.subtotal, org?.currency_code ?? "UGX")} · Tax {formatMoney(sale.tax_total, org?.currency_code ?? "UGX")} · Discounts {formatMoney(sale.discount_total, org?.currency_code ?? "UGX")}</Text><Text style={{ color: colors.fg, fontSize: 20, fontWeight: "800", marginTop: 8 }}>Total {formatMoney(sale.total, org?.currency_code ?? "UGX")}</Text>{sale.refunded_total > 0 ? <Text style={{ color: colors.warning }}>Refunded {formatMoney(sale.refunded_total, org?.currency_code ?? "UGX")}</Text> : null}</Card>
      <Card><LabelText style={s.sectionTitle}>Payments</LabelText>{sale.payments.length ? sale.payments.map((p, i) => <View key={`${p.method_kind}-${i}`} style={s.row}><Text style={{ color: colors.fg }}>{p.method_kind.replace(/_/g, " ")} · {p.status}{p.reference ? ` · ${p.reference}` : ""}</Text><Text style={{ color: colors.fg }}>{formatMoney(p.amount, org?.currency_code ?? "UGX")}</Text></View>) : <Empty text="No payment details."/>}</Card>
      <Card><LabelText style={s.sectionTitle}>Refunds and reversals</LabelText>{sale.refunds.length ? sale.refunds.map((r) => <View key={r.id} style={s.row}><View style={{ flex: 1 }}><Text style={{ color: colors.fg, fontWeight: "600" }}>{r.refund_number} · {r.kind}</Text><Text style={s.small}>{r.reason} · {fmtDate(r.created_at)}</Text></View><Text style={{ color: colors.fg }}>{formatMoney(r.total, org?.currency_code ?? "UGX")}</Text></View>) : <Empty text="No refunds recorded."/>}</Card>
      {eligible && (mayRefund || mayReverse) ? <Card><Text style={s.sectionTitle}>{pending ? "Pending refund retry" : "Return or correct this sale"}</Text><LabelText style={s.small}>Returned goods are quarantined by the server. Reversals restore original batch stock when goods never left the pharmacy.</LabelText>{pending ? <Banner text="This request was saved before its last attempt. Retry sends the same idempotency key." tone="warning"/> : <>
        <View style={{ flexDirection: "row", gap: 8, marginVertical: 10 }}>{mayRefund ? <View style={{ flex: 1 }}><Button title={kind === "refund" ? "Refund selected" : "Use refund"} variant={kind === "refund" ? "primary" : "secondary"} onPress={() => setKind("refund")}/></View> : null}{mayReverse ? <View style={{ flex: 1 }}><Button title={kind === "reversal" ? "Reverse selected" : "Use reversal"} variant={kind === "reversal" ? "primary" : "secondary"} onPress={() => setKind("reversal")}/></View> : null}</View>
        {sale.sale_items.filter((x) => x.base_qty > x.qty_refunded).map((line) => <View key={line.id} style={{ gap: 6, marginBottom: 10 }}><Text style={{ color: colors.fg }}>{line.product_name} · remaining {line.base_qty - line.qty_refunded} base units</Text><Input style={s.input} keyboardType="number-pad" placeholder="Quantity to return (base units)" placeholderTextColor={colors.muted} value={quantities[line.id] ?? ""} onChangeText={(value) => setQuantities((current) => ({ ...current, [line.id]: value }))}/></View>)}
        <Input style={s.input} placeholder="Reason" placeholderTextColor={colors.muted} value={reason} onChangeText={setReason}/>
        <Text style={[s.small, { marginVertical: 8 }]}>Refund payment method: {method?.name ?? "Select in POS payment settings"}. Cash requires an open drawer for this branch{sessionId ? " (open)" : " (none open)"}.</Text>
        {methods.filter((m) => m.kind !== "credit" || !!sale.customer_id).map((m) => <Text key={m.id} onPress={() => setMethodId(m.id)} style={{ color: m.id === methodId ? colors.accent : colors.fg, paddingVertical: 8 }}>{m.id === methodId ? "● " : "○ "}{m.name}</Text>)}
        </>}
        <Button title={pending ? "Retry refund" : busy ? "Submitting…" : kind === "refund" ? "Submit refund" : "Submit reversal"} onPress={() => void submit()} loading={busy} disabled={!pending && (!methodId || (kind === "refund" ? !mayRefund : !mayReverse))}/>
      </Card> : null}
    </> : <Card><Empty text="Transaction not found or inaccessible."/></Card>}
  </ScrollView>;
}
