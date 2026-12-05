import { useCallback, useEffect, useState } from "react";
import { useStable } from "@/lib/use-stable";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { formatMoney, parseDbError } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Banner, Button, Card, Empty, Pill, s } from "@/components/ui";
import { colors, spacing, fmtDate, fmtDateTime } from "@/lib/theme";
import { Input, LabelText } from "@/components/info";

type Customer = { id: string; full_name: string; phone: string | null; email: string | null; address: string | null; allow_credit: boolean; credit_limit: number; date_of_birth: string | null; sex: string | null; allergies: string | null; notes: string | null; status: string };
type Rx = { id: string; prescription_number: string; prescription_date: string; prescriber_name: string; status: string; prescription_items: { prescribed_text: string; qty_prescribed: number; qty_dispensed: number; dosage_instructions: string }[] };
type Entry = { id: string; created_at: string; entry_type: string; amount: number; reference: string | null };
type Method = { id: string; name: string; kind: string };

export default function CustomerDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { org, branch, branches, can, canAnywhere } = useSession();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [balance, setBalance] = useState(0);
  const [prescriptions, setPrescriptions] = useState<Rx[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [methods, setMethods] = useState<Method[]>([]);
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [methodId, setMethodId] = useState("");
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const scope = useStable(branch ? [branch.id] : branches.map((b) => b.id));
  const clinicalScope = scope.filter((branchId) => can("patients.view", branchId));
  const financeScope = scope.filter((branchId) => can("finance.view", branchId));
  const mayViewClinical = clinicalScope.length > 0;
  const mayViewFinance = financeScope.length > 0;
  const mayRecordCredit = scope.some((branchId) => can("sales.credit", branchId));
  const load = useCallback(async () => {
    if (!org || !id) return;
    if (!scope.some((branchId) => can("customers.view", branchId))) { setError("Your role cannot view customer records in this branch scope."); return; }
    setLoading(true); setError(null);
    const [{ data, error: e }, { data: bal }, { data: rx, error: rxError }, { data: ledger }, { data: paymentMethods }] = await Promise.all([
      supabase.from("customers").select(mayViewClinical ? "id, full_name, phone, email, address, allow_credit, credit_limit, date_of_birth, sex, allergies, notes, status" : "id, full_name, phone, email, address, allow_credit, credit_limit, status").eq("id", id).single(),
      mayViewFinance ? supabase.from("v_customer_balances").select("balance").eq("customer_id", id) : Promise.resolve({ data: [] }),
      mayViewClinical ? supabase.from("prescriptions").select("id, prescription_number, prescription_date, prescriber_name, status, prescription_items(prescribed_text, qty_prescribed, qty_dispensed, dosage_instructions)").eq("customer_id", id).in("branch_id", clinicalScope).order("created_at", { ascending: false }).limit(30) : Promise.resolve({ data: [], error: null }),
      mayViewFinance ? supabase.from("customer_account_entries").select("id, created_at, entry_type, amount, reference").eq("customer_id", id).in("branch_id", financeScope).order("created_at", { ascending: false }).limit(30) : Promise.resolve({ data: [] }),
      mayRecordCredit ? supabase.from("payment_methods").select("id, name, kind").eq("org_id", org.id).eq("status", "active").neq("kind", "credit") : Promise.resolve({ data: [] }),
    ]);
    if (e) { setError(parseDbError(e).message); setCustomer(null); } else setCustomer(data as unknown as Customer);
    if (rxError) setError((current) => current ?? parseDbError(rxError).message);
    setBalance(Number((bal ?? []).reduce((sum, row) => sum + Number(row.balance), 0)));
    setPrescriptions((rx ?? []) as unknown as Rx[]); setEntries((ledger ?? []) as Entry[]);
    const paymentRows = (paymentMethods ?? []) as Method[]; setMethods(paymentRows); setMethodId((current) => paymentRows.some((m) => m.id === current) ? current : paymentRows[0]?.id ?? "");
    setLoading(false);
  }, [org, id, scope.join(":"), clinicalScope.join(":"), financeScope.join(":"), mayViewClinical, mayViewFinance, mayRecordCredit, can]);
  useEffect(() => { void load(); }, [load]);
  const savePayment = async () => {
    if (!branch || !customer || !can("sales.credit", branch.id)) { Alert.alert("Permission required", "Select a branch where your role can record customer payments."); return; }
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0 || !methodId) { Alert.alert("Check payment", "Enter a positive amount and select a payment method."); return; }
    setBusy(true);
    const { error: e } = await supabase.rpc("record_customer_payment", { p_branch: branch.id, p_customer: customer.id, p_amount: value, p_payment_method: methodId, p_reference: reference.trim() || undefined });
    setBusy(false);
    if (e) { setError(parseDbError(e).message); return; }
    setPaymentOpen(false); setAmount(""); setReference(""); await load(); Alert.alert("Payment recorded", "The customer balance has been updated by the server.");
  };
  const mayPay = branch ? can("sales.credit", branch.id) : canAnywhere("sales.credit");
  return <ScrollView contentContainerStyle={{ padding: spacing.screen, paddingBottom: 40, gap: 12 }}>
    {error ? <Banner text={error} tone="danger"/> : null}
    {loading && !customer ? <Card><Empty text="Loading customer…"/></Card> : customer ? <>
      <Card><Text style={s.title}>{customer.full_name}</Text><Text style={s.small}>{[customer.phone, customer.email].filter(Boolean).join(" · ") || "No contact details"}</Text><View style={{ flexDirection: "row", gap: 7, marginVertical: 10 }}><Pill tone={customer.status === "active" ? "success" : "neutral"}>{customer.status}</Pill><Pill tone={customer.allow_credit ? "warning" : "neutral"}>{customer.allow_credit ? "Credit allowed" : "No credit"}</Pill></View><View style={s.row}><Text style={s.muted}>Outstanding balance</Text><Text style={{ color: colors.fg, fontWeight: "800" }}>{formatMoney(balance, org?.currency_code ?? "UGX")}</Text></View><View style={s.row}><Text style={s.muted}>Credit limit</Text><Text style={{ color: colors.fg }}>{formatMoney(customer.credit_limit, org?.currency_code ?? "UGX")}</Text></View><Text style={s.small}>{customer.address ?? "Address not recorded"}</Text>{mayPay && balance > 0 ? <View style={{ marginTop: 12 }}><Button title="Record payment" onPress={() => setPaymentOpen(true)}/></View> : null}</Card>
      {mayViewClinical ? <Card><LabelText style={s.sectionTitle}>Patient information</LabelText>{customer.date_of_birth ? <Text style={s.small}>Date of birth · {customer.date_of_birth}</Text> : null}{customer.sex ? <Text style={s.small}>Sex · {customer.sex}</Text> : null}<Text style={[s.small, { color: customer.allergies ? colors.warning : colors.muted }]}>Allergies · {customer.allergies || "None recorded"}</Text>{customer.notes ? <Text style={s.small}>Notes · {customer.notes}</Text> : null}</Card> : <Banner text="Clinical and prescription details are hidden because your role lacks patient access." tone="info"/>}
      {mayViewClinical ? <Card><View style={s.row}><LabelText style={s.sectionTitle}>Prescriptions</LabelText><Button title="View all" variant="secondary" onPress={() => router.push("/prescriptions")}/></View>{prescriptions.length ? prescriptions.map((rx) => <Pressable key={rx.id} accessibilityRole="button" onPress={() => router.push(`/prescription/${rx.id}`)} style={s.row}><View style={{ flex: 1 }}><Text style={{ color: colors.fg, fontWeight: "700" }}>{rx.prescription_number} · {rx.status.replace(/_/g, " ")}</Text><Text style={s.small}>{rx.prescriber_name} · {fmtDate(rx.prescription_date)} · {rx.prescription_items.reduce((n, item) => n + item.qty_dispensed, 0)}/{rx.prescription_items.reduce((n, item) => n + item.qty_prescribed, 0)} units</Text></View><Text style={{ color: colors.accent }}>›</Text></Pressable>) : <Empty text="No prescriptions recorded at your accessible branches."/>}</Card> : null}
      {mayViewFinance ? <Card><LabelText style={s.sectionTitle}>Account activity</LabelText>{entries.length ? entries.map((entry) => <View key={entry.id} style={s.row}><View style={{ flex: 1 }}><Text style={{ color: colors.fg }}>{entry.entry_type.replace(/_/g, " ")}</Text><Text style={s.small}>{fmtDateTime(entry.created_at)}{entry.reference ? ` · ${entry.reference}` : ""}</Text></View><Text style={{ color: Number(entry.amount) > 0 ? colors.warning : colors.success, fontWeight: "700" }}>{formatMoney(Math.abs(entry.amount), org?.currency_code ?? "UGX")}</Text></View>) : <Empty text="No customer account activity."/>}</Card> : null}
      {paymentOpen ? <Card><LabelText style={s.sectionTitle}>Record customer payment</LabelText><Input style={[s.input, { marginTop: 10 }]} keyboardType="decimal-pad" placeholder="Amount" placeholderTextColor={colors.muted} value={amount} onChangeText={setAmount}/><Input style={[s.input, { marginTop: 8 }]} placeholder="Reference (optional)" placeholderTextColor={colors.muted} value={reference} onChangeText={setReference}/><LabelText style={s.small}>Payment method</LabelText>{methods.map((method) => <Text key={method.id} onPress={() => setMethodId(method.id)} style={{ color: method.id === methodId ? colors.accent : colors.fg, paddingVertical: 8 }}>{method.id === methodId ? "● " : "○ "}{method.name}</Text>)}<View style={{ gap: 8, marginTop: 8 }}><Button title="Save payment" onPress={() => void savePayment()} loading={busy}/><Button title="Cancel" variant="secondary" onPress={() => setPaymentOpen(false)}/></View></Card> : null}
    </> : <Card><Empty text="Customer not found or inaccessible."/></Card>}
  </ScrollView>;
}
