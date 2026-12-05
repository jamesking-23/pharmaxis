import { useCallback, useEffect, useMemo, useState } from "react";
import { useStable } from "@/lib/use-stable";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { businessDate, formatMoney, parseDbError } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Banner, Button, Card, Empty, Pill, s } from "@/components/ui";
import { colors, spacing, fmtDate } from "@/lib/theme";
import { Input, LabelText } from "@/components/info";

type Supplier = { id: string; name: string; contact_person: string | null; phone: string | null; email: string | null; address: string | null; payment_terms_days: number; license_number: string | null; status: string };
type Invoice = { id: string; branch_id: string; invoice_number: string | null; invoice_date: string; due_date: string; amount: number; amount_paid: number; amount_credited: number; status: string };
type Payment = { id: string; payment_number: string; payment_date: string; amount: number; reference: string | null };
type Method = { id: string; name: string; kind: string };

export default function SupplierDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { org, branch, branches, can } = useSession();
  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [methods, setMethods] = useState<Method[]>([]);
  const [selectedBranch, setSelectedBranch] = useState<string | null>(branch?.id ?? null);
  const [invoiceId, setInvoiceId] = useState<string | null>(null);
  const [methodId, setMethodId] = useState("");
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const viewBranches = useStable((branch ? [branch.id] : branches.map((b) => b.id)).filter((bid) => can("purchasing.view", bid)));
  const payBranches = useStable(branches.filter((b) => (!branch || branch.id === b.id) && can("purchasing.pay_suppliers", b.id)));
  const totalDue = useMemo(() => invoices.reduce((sum, invoice) => sum + Math.max(0, invoice.amount - invoice.amount_paid - invoice.amount_credited), 0), [invoices]);
  const load = useCallback(async () => {
    if (!org || !id) return;
    setLoading(true); setError(null);
    const [{ data, error: e }, { data: inv, error: ie }, { data: pay }, { data: paymentMethods }] = await Promise.all([
      supabase.from("suppliers").select("id, name, contact_person, phone, email, address, payment_terms_days, license_number, status").eq("id", id).single(),
      supabase.from("supplier_invoices").select("id, branch_id, invoice_number, invoice_date, due_date, amount, amount_paid, amount_credited, status").eq("supplier_id", id).in("branch_id", viewBranches).order("due_date", { ascending: true }).limit(100),
      supabase.from("supplier_payments").select("id, payment_number, payment_date, amount, reference").eq("supplier_id", id).in("branch_id", viewBranches).order("payment_date", { ascending: false }).limit(30),
      supabase.from("payment_methods").select("id, name, kind").eq("org_id", org.id).eq("status", "active").neq("kind", "credit"),
    ]);
    if (e) { setError(parseDbError(e).message); setSupplier(null); } else setSupplier(data as Supplier);
    if (ie) setError((current) => current ?? parseDbError(ie).message);
    setInvoices((inv ?? []) as Invoice[]); setPayments((pay ?? []) as Payment[]);
    const pm = (paymentMethods ?? []) as Method[]; setMethods(pm); setMethodId((current) => pm.some((m) => m.id === current) ? current : pm[0]?.id ?? "");
    setLoading(false);
  }, [org, id, viewBranches.join(":"), can]);
  useEffect(() => { void load(); }, [load]);
  const recordPayment = async () => {
    if (!id || !selectedBranch || !methodId || !payBranches.some((b) => b.id === selectedBranch)) return;
    const value = Number(amount); const invoice = invoices.find((item) => item.id === invoiceId);
    if (!Number.isFinite(value) || value <= 0) { Alert.alert("Enter payment amount", "The amount must be greater than zero."); return; }
    if (invoice && value > invoice.amount - invoice.amount_paid - invoice.amount_credited) { Alert.alert("Amount exceeds invoice balance", "Reduce the payment or choose a different invoice."); return; }
    setBusy(true); setError(null);
    const { error: e } = await supabase.rpc("record_supplier_payment", { p_branch: selectedBranch, p_supplier: id, p_amount: value, p_payment_method: methodId, p_payment_date: businessDate(new Date(), org?.timezone), p_reference: reference.trim() || undefined, p_invoice: invoiceId ?? undefined });
    setBusy(false);
    if (e) { setError(parseDbError(e).message); return; }
    setAmount(""); setReference(""); setInvoiceId(null); await load(); Alert.alert("Payment recorded", "The supplier ledger and journal were updated.");
  };
  return <ScrollView contentContainerStyle={{ padding: spacing.screen, paddingBottom: 40, gap: 12 }}>
    {error ? <Banner text={error} tone="danger"/> : null}
    {loading && !supplier ? <Card><Empty text="Loading supplier…"/></Card> : supplier ? <>
      <Card><View style={{ flexDirection: "row", justifyContent: "space-between" }}><Text style={s.title}>{supplier.name}</Text><Pill tone={supplier.status === "active" ? "success" : "neutral"}>{supplier.status}</Pill></View><Text style={s.small}>{[supplier.contact_person, supplier.phone, supplier.email].filter(Boolean).join(" · ") || "No contact details"}</Text><Text style={[s.small, { marginTop: 8 }]}>{supplier.address ?? "Address not recorded"}</Text>{supplier.license_number ? <Text style={s.small}>Licence · {supplier.license_number}</Text> : null}<View style={s.row}><Text style={s.muted}>Payment terms</Text><Text style={{ color: colors.fg }}>{supplier.payment_terms_days} days</Text></View><View style={s.row}><Text style={s.muted}>Outstanding invoices</Text><Text style={{ color: colors.warning, fontWeight: "800" }}>{formatMoney(totalDue, org?.currency_code ?? "UGX")}</Text></View></Card>
      {payBranches.length > 0 ? <Card><LabelText style={s.sectionTitle}>Record supplier payment</LabelText><LabelText style={s.small}>The server checks permission, method, invoice balance and journal posting.</LabelText><LabelText style={[s.small, { marginTop: 10 }]}>Pay from branch</LabelText><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 7 }}>{payBranches.map((b) => <Pressable key={b.id} onPress={() => setSelectedBranch(b.id)} style={{ padding: 9, borderRadius: 16, backgroundColor: selectedBranch === b.id ? colors.accent : colors.bgRaised }}><Text style={{ color: selectedBranch === b.id ? colors.onAccent : colors.fg }}>{b.name}</Text></Pressable>)}</View><LabelText style={[s.small, { marginTop: 10 }]}>Apply to invoice (optional)</LabelText><Pressable onPress={() => setInvoiceId(null)} style={s.row}><Text style={{ color: colors.fg }}>Unallocated supplier payment</Text><Text style={{ color: invoiceId === null ? colors.accent : colors.muted }}>{invoiceId === null ? "●" : "○"}</Text></Pressable>{invoices.filter((item) => item.branch_id === selectedBranch && item.amount - item.amount_paid - item.amount_credited > 0).map((item) => <Pressable key={item.id} onPress={() => setInvoiceId(item.id)} style={s.row}><Text style={{ color: colors.fg, flex: 1 }}>{item.invoice_number ?? "Invoice"} · due {fmtDate(item.due_date)}</Text><Text style={{ color: colors.fg }}>{formatMoney(item.amount - item.amount_paid - item.amount_credited, org?.currency_code ?? "UGX")}</Text><Text style={{ color: item.id === invoiceId ? colors.accent : colors.muted, marginLeft: 8 }}>{item.id === invoiceId ? "●" : "○"}</Text></Pressable>)}<Input style={[s.input, { marginTop: 10 }]} keyboardType="decimal-pad" placeholder="Amount" placeholderTextColor={colors.muted} value={amount} onChangeText={setAmount}/><Input style={s.input} placeholder="Payment reference (optional)" placeholderTextColor={colors.muted} value={reference} onChangeText={setReference}/><LabelText style={s.small}>Method</LabelText>{methods.map((m) => <Text key={m.id} onPress={() => setMethodId(m.id)} style={{ color: methodId === m.id ? colors.accent : colors.fg, paddingVertical: 7 }}>{methodId === m.id ? "● " : "○ "}{m.name}</Text>)}<View style={{ marginTop: 10 }}><Button title="Record payment" onPress={() => void recordPayment()} loading={busy} disabled={!selectedBranch || !methodId}/></View></Card> : null}
      <Card><View style={s.row}><LabelText style={s.sectionTitle}>Invoices</LabelText><Text style={s.small}>{invoices.length}</Text></View>{invoices.length ? invoices.map((item) => { const remain = item.amount - item.amount_paid - item.amount_credited; return <View key={item.id} style={s.row}><View style={{ flex: 1 }}><Text style={{ color: colors.fg, fontWeight: "700" }}>{item.invoice_number ?? "Supplier invoice"}</Text><Text style={s.small}>{fmtDate(item.invoice_date)} · due {fmtDate(item.due_date)} · {branches.find((b) => b.id === item.branch_id)?.name}</Text></View><View style={{ alignItems: "flex-end" }}><Text style={{ color: colors.fg }}>{formatMoney(item.amount, org?.currency_code ?? "UGX")}</Text><Text style={{ color: remain > 0 ? colors.warning : colors.success, fontSize: 11 }}>{item.status} · balance {formatMoney(remain, org?.currency_code ?? "UGX")}</Text></View></View>; }) : <Empty text="No supplier invoices in your accessible branches."/>}</Card>
      <Card><LabelText style={s.sectionTitle}>Recent payments</LabelText>{payments.length ? payments.map((item) => <View key={item.id} style={s.row}><View style={{ flex: 1 }}><Text style={{ color: colors.fg, fontWeight: "700" }}>{item.payment_number}</Text><Text style={s.small}>{fmtDate(item.payment_date)}{item.reference ? ` · ${item.reference}` : ""}</Text></View><Text style={{ color: colors.fg, fontWeight: "700" }}>{formatMoney(item.amount, org?.currency_code ?? "UGX")}</Text></View>) : <Empty text="No supplier payments recorded."/>}</Card>
    </> : <Card><Empty text="Supplier not found or inaccessible."/></Card>}
  </ScrollView>;
}
