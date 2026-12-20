import { useCallback, useEffect, useMemo, useState } from "react";
import { useStable } from "@/lib/use-stable";
import { ActivityIndicator, FlatList, Pressable, Text, View } from "react-native";
import { Modal } from "@/components/keyboard-modal";
import { router } from "expo-router";
import { formatMoney, parseDbError } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Banner, Button, Card, Empty, Pill, s, FloatingError } from "@/components/ui";
import { colors, spacing } from "@/lib/theme";
import { Input, LabelText } from "@/components/info";

type Customer = { id: string; full_name: string; phone: string | null; email: string | null; allow_credit: boolean; status: string; created_at: string };
type Balance = { customer_id: string; balance: number };

export default function Customers() {
  const { org, branches, branch, can } = useSession();
  const [rows, setRows] = useState<Customer[]>([]);
  const [balances, setBalances] = useState<Record<string, number>>({});
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const customerBranches = useStable(branches.filter((b) => (!branch || branch.id === b.id) && can("customers.view", b.id)));
  const mayCreate = branches.some((b) => (!branch || branch.id === b.id) && can("customers.manage", b.id));
  const load = useCallback(async () => {
    if (!org) return;
    if (!customerBranches.length) { setError("Your role does not have customer access in the selected branch scope."); return; }
    setLoading(true); setError(null);
    const q = query.trim().replace(/[,()*:%\\"']/g, " ");
    let request = supabase.from("customers").select("id, full_name, phone, email, allow_credit, status, created_at").eq("org_id", org.id).order("full_name").limit(200);
    if (q) request = request.or(`full_name.ilike.%${q}%,phone.ilike.%${q}%,email.ilike.%${q}%`);
    const [{ data, error: e }, { data: balanceRows, error: balanceError }] = await Promise.all([request, customerBranches.some((b) => can("finance.view", b.id)) ? supabase.from("v_customer_balances").select("customer_id, balance").eq("org_id", org.id).neq("balance", 0) : Promise.resolve({ data: [], error: null })]);
    if (e) setError(parseDbError(e).message); else setRows((data ?? []) as Customer[]);
    if (balanceError) setError((current) => current ?? parseDbError(balanceError).message);
    setBalances(Object.fromEntries(((balanceRows ?? []) as Balance[]).map((b) => [b.customer_id, Number(b.balance)])));
    setLoading(false);
  }, [org, query, customerBranches.map((b) => b.id).join(":"), can]);
  useEffect(() => { const timer = setTimeout(() => void load(), 180); return () => clearTimeout(timer); }, [load]);
  const totalOwed = useMemo(() => Object.values(balances).reduce((sum, value) => sum + value, 0), [balances]);
  const save = async () => {
    if (!org || !name.trim() || !mayCreate) return;
    setBusy(true); setError(null);
    const { error: e } = await supabase.from("customers").insert({ org_id: org.id, full_name: name.trim(), phone: phone.trim() || null, email: email.trim() || null });
    setBusy(false);
    if (e) { setError(parseDbError(e).message); return; }
    setName(""); setPhone(""); setEmail(""); setOpen(false); await load();
  };
  return <View style={{ flex: 1, padding: spacing.screen, paddingBottom: 88 }}>
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}><View><LabelText style={s.title}>Customers</LabelText><Text style={s.small}>Customer accounts · {rows.length} shown</Text></View>{mayCreate ? <Button title="Add" onPress={() => setOpen(true)}/> : null}</View>
    <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 10 }}><View style={{ flex: 1 }}><Text style={s.muted}>Outstanding receivables</Text><Text style={{ color: colors.fg, fontWeight: "800", fontSize: 19, marginTop: 3 }}>{formatMoney(totalOwed, org?.currency_code ?? "UGX")}</Text></View><Pill tone={totalOwed > 0 ? "warning" : "success"}>{rows.filter((row) => (balances[row.id] ?? 0) > 0).length} owing</Pill></Card>
    <Input style={s.input} placeholder="Search name, phone or email" placeholderTextColor={colors.muted} value={query} onChangeText={setQuery} accessibilityLabel="Search customers" returnKeyType="search"/>
    {error ? <Banner text={error} tone="danger"/> : null}
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginVertical: 10 }}><Text style={s.muted}>{rows.length} customer records</Text>{loading ? <ActivityIndicator color={colors.accent}/> : null}</View>
    <FlatList data={rows} keyExtractor={(row) => row.id} refreshing={loading} onRefresh={() => void load()} contentContainerStyle={{ gap: 8, paddingBottom: 14 }} ListEmptyComponent={<Card><Empty text={error ? "Customers could not be loaded. Pull to retry." : loading ? "Loading customers…" : "No customers match this search."}/></Card>} renderItem={({ item }) => <Pressable accessibilityRole="button" onPress={() => router.push(`/customer/${item.id}`)}><Card style={{ paddingVertical: 13 }}><View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}><View style={{ flex: 1 }}><Text style={{ color: colors.fg, fontWeight: "800", fontSize: 15 }}>{item.full_name}</Text><Text style={s.small}>{[item.phone, item.email].filter(Boolean).join(" · ") || "No contact details"}</Text></View>{balances[item.id] ? <Text style={{ color: colors.warning, fontWeight: "800" }}>{formatMoney(balances[item.id], org?.currency_code ?? "UGX")}</Text> : null}</View><View style={{ flexDirection: "row", gap: 7, marginTop: 9 }}>{item.allow_credit ? <Pill tone="warning">Credit account</Pill> : null}{item.status !== "active" ? <Pill tone="neutral">{item.status}</Pill> : null}{branches.some((b) => can("patients.view", b.id)) ? <Text style={{ color: colors.muted, fontSize: 11, alignSelf: "center" }}>Patient records available ›</Text> : null}</View></Card></Pressable>}/>
    <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}><Pressable onPress={() => setOpen(false)} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.64)" }}/><View style={{ backgroundColor: colors.cardSolid, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1, borderColor: colors.line, padding: 20, paddingBottom: 30, gap: 12 }}><LabelText style={s.title}>New customer</LabelText><Input style={s.input} placeholder="Full name" placeholderTextColor={colors.muted} value={name} onChangeText={setName} accessibilityLabel="Customer full name"/><Input style={s.input} placeholder="Phone (optional)" placeholderTextColor={colors.muted} keyboardType="phone-pad" value={phone} onChangeText={setPhone} accessibilityLabel="Customer phone"/><Input style={s.input} placeholder="Email (optional)" placeholderTextColor={colors.muted} keyboardType="email-address" autoCapitalize="none" value={email} onChangeText={setEmail} accessibilityLabel="Customer email"/><Button title="Save customer" onPress={() => void save()} loading={busy} disabled={!name.trim()}/><Button title="Cancel" variant="secondary" onPress={() => setOpen(false)}/></View><FloatingError text={error} onClose={() => setError(null)} /></Modal>
  </View>;
}
