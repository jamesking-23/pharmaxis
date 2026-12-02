import { useCallback, useEffect, useMemo, useState } from "react";
import { useStable } from "@/lib/use-stable";
import { ActivityIndicator, FlatList, Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { businessDate, parseDbError } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Banner, Button, Card, Empty, Pill, s } from "@/components/ui";
import { colors, spacing } from "@/lib/theme";

type Rx = { id: string; prescription_number: string; prescription_date: string; prescriber_name: string; prescriber_facility: string | null; branch_id: string; status: string; customers: { full_name: string } | null; prescription_items: { qty_prescribed: number; qty_dispensed: number }[] };
type Customer = { id: string; full_name: string; phone: string | null };
type RxItem = { prescribed_text: string; dosage_instructions: string; strength: string; duration: string; qty_prescribed: string };

const STATUSES = ["all", "received", "verified", "partially_dispensed", "dispensed", "closed"] as const;
const blankItem = (): RxItem => ({ prescribed_text: "", dosage_instructions: "", strength: "", duration: "", qty_prescribed: "1" });

export default function Prescriptions() {
  const { org, branch, branches, can, canAnywhere } = useSession();
  const [rows, setRows] = useState<Rx[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerQuery, setCustomerQuery] = useState("");
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [prescriber, setPrescriber] = useState("");
  const [registration, setRegistration] = useState("");
  const [facility, setFacility] = useState("");
  const [rxDate, setRxDate] = useState("");
  const [items, setItems] = useState<RxItem[]>([blankItem()]);
  const [filter, setFilter] = useState<(typeof STATUSES)[number]>("all");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scope = useStable((branch ? [branch.id] : branches.map((b) => b.id)).filter((id) => can("patients.view", id)));
  const mayCreate = branches.some((b) => (!branch || branch.id === b.id) && can("prescriptions.manage", b.id));
  const load = useCallback(async () => {
    if (!org) return;
    if (!scope.length) { setRows([]); setError("Your role does not have patient record access at the selected branch."); return; }
    setLoading(true); setError(null);
    let request = supabase.from("prescriptions").select("id, prescription_number, prescription_date, prescriber_name, prescriber_facility, branch_id, status, customers(full_name), prescription_items(qty_prescribed, qty_dispensed)").eq("org_id", org.id).in("branch_id", scope).order("created_at", { ascending: false }).limit(200);
    if (filter !== "all") request = request.eq("status", filter);
    const { data, error: e } = await request;
    if (e) setError(parseDbError(e).message); else setRows((data ?? []) as unknown as Rx[]);
    setLoading(false);
  }, [org, scope.join(":"), filter]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!open || !org || !scope.some((branchId) => can("customers.view", branchId))) return;
    const timer = setTimeout(async () => {
      const q = customerQuery.trim().replace(/[,()*:%\\"']/g, " ");
      let request = supabase.from("customers").select("id, full_name, phone").eq("org_id", org.id).eq("status", "active").order("full_name").limit(30);
      if (q) request = request.or(`full_name.ilike.%${q}%,phone.ilike.%${q}%`);
      const { data } = await request; setCustomers((data ?? []) as Customer[]);
    }, 160);
    return () => clearTimeout(timer);
  }, [open, org, customerQuery, scope.join(":"), can]);
  const today = businessDate(new Date(), org?.timezone);
  const shown = useMemo(() => rows, [rows]);
  const record = async () => {
    if (!org || !customer || !branch || !can("prescriptions.manage", branch.id)) return;
    const date = rxDate || today;
    if (!prescriber.trim() || !date || date > today || !items.length || items.some((item) => !item.prescribed_text.trim() || !item.dosage_instructions.trim() || Number(item.qty_prescribed) < 1)) { setError("Check the patient, prescriber, prescription date and each item's directions and quantity."); return; }
    setBusy(true); setError(null);
    const payload = { branch_id: branch.id, customer_id: customer.id, prescriber_name: prescriber.trim(), prescriber_registration_no: registration.trim() || null, prescriber_facility: facility.trim() || null, prescription_date: date, items: items.map((item) => ({ prescribed_text: item.prescribed_text.trim(), dosage_instructions: item.dosage_instructions.trim(), strength: item.strength.trim() || null, duration: item.duration.trim() || null, qty_prescribed: Math.floor(Number(item.qty_prescribed)) })) };
    const { data, error: e } = await supabase.rpc("create_prescription", { p: payload as never });
    setBusy(false);
    if (e) { setError(parseDbError(e).message); return; }
    setOpen(false); setCustomer(null); setPrescriber(""); setRegistration(""); setFacility(""); setItems([blankItem()]); setRxDate(""); await load();
    if (data) router.push(`/prescription/${data}`);
  };
  return <View style={{ flex: 1, padding: spacing.screen, paddingBottom: 90 }}>
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}><View><Text style={s.title}>Prescriptions</Text><Text style={s.small}>Verified prescriptions can be dispensed at the POS.</Text></View>{mayCreate ? <Button title="Record" onPress={() => { setRxDate(today); setOpen(true); }}/>:null}</View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7, paddingBottom: 10 }}>{STATUSES.map((status) => <Pressable key={status} onPress={() => setFilter(status)} accessibilityRole="button" accessibilityState={{ selected: filter === status }} style={{ borderRadius: 999, minHeight: 42, justifyContent: "center", paddingHorizontal: 13, backgroundColor: filter === status ? colors.accent : colors.cardSolid, borderWidth: 1, borderColor: filter === status ? colors.accent : colors.line }}><Text style={{ color: filter === status ? colors.onAccent : colors.muted, fontWeight: "700", fontSize: 11 }}>{status.replace(/_/g, " ")}</Text></Pressable>)}</ScrollView>
    {error ? <Banner text={error} tone="danger"/> : null}<View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 8 }}><Text style={s.muted}>{rows.length} prescriptions · {branch?.name ?? "All permitted branches"}</Text>{loading ? <ActivityIndicator color={colors.accent}/> : null}</View>
    <FlatList data={shown} keyExtractor={(item) => item.id} refreshing={loading} onRefresh={() => void load()} contentContainerStyle={{ gap: 8, paddingBottom: 12 }} ListEmptyComponent={<Card><Empty text={loading ? "Loading prescriptions…" : error ? "Prescriptions could not be loaded. Pull to retry." : "No prescriptions match this status."}/></Card>} renderItem={({ item }) => { const prescribed = item.prescription_items.reduce((sum, line) => sum + line.qty_prescribed, 0); const dispensed = item.prescription_items.reduce((sum, line) => sum + line.qty_dispensed, 0); return <Pressable accessibilityRole="button" onPress={() => router.push(`/prescription/${item.id}`)}><Card style={{ paddingVertical: 13 }}><View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}><Text style={{ color: colors.fg, fontWeight: "800", fontSize: 15 }}>{item.prescription_number}</Text><Pill tone={item.status === "verified" || item.status === "dispensed" ? "success" : item.status === "received" ? "warning" : "neutral"}>{item.status.replace(/_/g, " ")}</Pill></View><Text style={{ color: colors.fg, marginTop: 7 }}>{item.customers?.full_name ?? "Patient record"}</Text><Text style={s.small}>{item.prescriber_name}{item.prescriber_facility ? ` · ${item.prescriber_facility}` : ""} · {item.prescription_date}</Text><View style={{ marginTop: 8, flexDirection: "row", justifyContent: "space-between" }}><Text style={s.small}>Dispensed {dispensed} / {prescribed} prescribed</Text><Text style={s.small}>{branches.find((b) => b.id === item.branch_id)?.name}</Text></View></Card></Pressable>; }}/>
    <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}><View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.65)" }}><View style={{ maxHeight: "92%", backgroundColor: colors.cardSolid, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, paddingBottom: 28, gap: 10 }}><Text style={s.title}>Record prescription</Text><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 9, paddingBottom: 14 }}>
      <Text style={s.small}>Branch · {branch?.name ?? "Select a branch first"}</Text>
      {customer ? <View style={[s.row, { justifyContent: "flex-start", gap: 12 }]}><Text style={{ color: colors.fg, flex: 1 }}>{customer.full_name} · {customer.phone ?? ""}</Text><Text onPress={() => setCustomer(null)} style={{ color: colors.accent }}>Change</Text></View> : <><TextInput style={s.input} placeholder="Find patient by name or phone" placeholderTextColor={colors.muted} value={customerQuery} onChangeText={setCustomerQuery}/>{customers.map((item) => <Pressable key={item.id} onPress={() => { setCustomer(item); setCustomerQuery(""); }} style={s.row}><Text style={{ color: colors.fg }}>{item.full_name}</Text><Text style={s.small}>{item.phone}</Text></Pressable>)}</>}
      <TextInput style={s.input} placeholder="Prescriber name · required" placeholderTextColor={colors.muted} value={prescriber} onChangeText={setPrescriber}/><TextInput style={s.input} placeholder="Registration number (optional)" placeholderTextColor={colors.muted} value={registration} onChangeText={setRegistration}/><TextInput style={s.input} placeholder="Facility (optional)" placeholderTextColor={colors.muted} value={facility} onChangeText={setFacility}/><TextInput style={s.input} placeholder="Prescription date · YYYY-MM-DD" placeholderTextColor={colors.muted} value={rxDate} onChangeText={setRxDate}/>
      {items.map((item, index) => <Card key={index}><Text style={s.sectionTitle}>Item {index + 1} · unlinked until mapped to catalogue</Text><TextInput style={[s.input, { marginTop: 9 }]} placeholder="Medicine as written" placeholderTextColor={colors.muted} value={item.prescribed_text} onChangeText={(v) => setItems((all) => all.map((x, i) => i === index ? { ...x, prescribed_text: v } : x))}/><TextInput style={[s.input, { marginTop: 8 }]} placeholder="Dosage instructions · required" placeholderTextColor={colors.muted} value={item.dosage_instructions} onChangeText={(v) => setItems((all) => all.map((x, i) => i === index ? { ...x, dosage_instructions: v } : x))}/><View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}><TextInput style={[s.input, { flex: 1 }]} placeholder="Strength" placeholderTextColor={colors.muted} value={item.strength} onChangeText={(v) => setItems((all) => all.map((x, i) => i === index ? { ...x, strength: v } : x))}/><TextInput style={[s.input, { flex: 1 }]} keyboardType="number-pad" placeholder="Qty" placeholderTextColor={colors.muted} value={item.qty_prescribed} onChangeText={(v) => setItems((all) => all.map((x, i) => i === index ? { ...x, qty_prescribed: v } : x))}/></View><TextInput style={[s.input, { marginTop: 8 }]} placeholder="Duration (optional)" placeholderTextColor={colors.muted} value={item.duration} onChangeText={(v) => setItems((all) => all.map((x, i) => i === index ? { ...x, duration: v } : x))}/>{items.length > 1 ? <Text onPress={() => setItems((all) => all.filter((_, i) => i !== index))} style={{ color: colors.danger, paddingTop: 8 }}>Remove item</Text> : null}</Card>)}
      <Button title="Add item" variant="secondary" onPress={() => setItems((all) => [...all, blankItem()])}/>
    </ScrollView><Button title="Save prescription" onPress={() => void record()} loading={busy} disabled={!customer || !prescriber.trim() || !branch}/><Button title="Cancel" variant="secondary" onPress={() => setOpen(false)}/></View></View></Modal>
  </View>;
}
