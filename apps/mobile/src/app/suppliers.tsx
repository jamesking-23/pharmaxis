import { useCallback, useEffect, useState } from "react";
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

type Supplier = { id: string; name: string; contact_person: string | null; phone: string | null; email: string | null; payment_terms_days: number; status: string };
type Balance = { supplier_id: string; balance_due: number | null; oldest_due_date: string | null };

export default function Suppliers() {
  const { org, branch, branches, can, canAnywhere } = useSession();
  const [rows, setRows] = useState<Supplier[]>([]);
  const [balances, setBalances] = useState<Record<string, Balance>>({});
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [phone, setPhone] = useState("");
  const [terms, setTerms] = useState("30");
  const mayCreate = canAnywhere("suppliers.manage");
  const permittedBranches = useStable(branches.filter((b) => (!branch || branch.id === b.id) && (can("purchasing.view", b.id) || can("inventory.view", b.id))));
  const load = useCallback(async () => {
    if (!org || !permittedBranches.length) { setError("Your role does not have supplier access in the selected branch scope."); return; }
    setLoading(true); setError(null);
    const q = query.trim().replace(/[,()*:%\\"']/g, " "); let request = supabase.from("suppliers").select("id, name, contact_person, phone, email, payment_terms_days, status").eq("org_id", org.id).order("name").limit(300);
    if (q) request = request.or(`name.ilike.%${q}%,contact_person.ilike.%${q}%,phone.ilike.%${q}%`);
    const [{ data, error: e }, { data: due, error: be }] = await Promise.all([request, supabase.from("v_supplier_balances").select("supplier_id, balance_due, oldest_due_date").eq("org_id", org.id)]);
    if (e) setError(parseDbError(e).message); else setRows((data ?? []) as Supplier[]);
    if (be) setError((current) => current ?? parseDbError(be).message);
    setBalances(Object.fromEntries(((due ?? []) as Balance[]).map((item) => [item.supplier_id, item])));
    setLoading(false);
  }, [org, query, branch?.id, permittedBranches.map((b) => b.id).join(":"), canAnywhere]);
  useEffect(() => { const t = setTimeout(() => void load(), 180); return () => clearTimeout(t); }, [load]);
  const add = async () => {
    if (!org || !name.trim()) return;
    setBusy(true); setError(null);
    const { error: e } = await supabase.from("suppliers").insert({ org_id: org.id, name: name.trim(), contact_person: contact.trim() || null, phone: phone.trim() || null, payment_terms_days: Math.max(0, Math.floor(Number(terms) || 0)) });
    setBusy(false); if (e) { setError(parseDbError(e).message); return; }
    setName(""); setPhone(""); setContact(""); setTerms("30"); setOpen(false); await load();
  };
  return <View style={{ flex: 1, padding: spacing.screen, paddingBottom: 88 }}>
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}><View><LabelText style={s.title}>Suppliers</LabelText><LabelText style={s.small}>Purchasing partners and balances</LabelText></View>{mayCreate ? <Button title="Add" onPress={() => setOpen(true)}/> : null}</View>
    <Input style={s.input} placeholder="Search supplier or contact" placeholderTextColor={colors.muted} value={query} onChangeText={setQuery}/>{error ? <Banner text={error} tone="danger"/> : null}
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginVertical: 10 }}><Text style={s.muted}>{rows.length} suppliers</Text>{loading ? <ActivityIndicator color={colors.accent}/> : null}</View>
    <FlatList data={rows} keyExtractor={(item) => item.id} refreshing={loading} onRefresh={() => void load()} contentContainerStyle={{ gap: 8, paddingBottom: 12 }} ListEmptyComponent={<Card><Empty text={loading ? "Loading suppliers…" : error ? "Suppliers could not be loaded. Pull to retry." : "No suppliers match this search."}/></Card>} renderItem={({ item }) => { const due = Number(balances[item.id]?.balance_due ?? 0); return <Pressable accessibilityRole="button" onPress={() => router.push(`/supplier/${item.id}`)}><Card style={{ paddingVertical: 13 }}><View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}><View style={{ flex: 1 }}><Text style={{ color: colors.fg, fontSize: 15, fontWeight: "800" }}>{item.name}</Text><Text style={s.small}>{[item.contact_person, item.phone].filter(Boolean).join(" · ") || `${item.payment_terms_days} day terms`}</Text></View><View style={{ alignItems: "flex-end" }}><Text style={{ color: due > 0 ? colors.warning : colors.fg, fontWeight: "800" }}>{formatMoney(due, org?.currency_code ?? "UGX")}</Text><Pill tone={item.status === "active" ? "success" : "neutral"}>{item.status}</Pill></View></View>{balances[item.id]?.oldest_due_date ? <Text style={[s.small, { color: colors.warning }]}>Oldest due · {balances[item.id]?.oldest_due_date}</Text> : null}</Card></Pressable>; }}/>
    <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}><Pressable onPress={() => setOpen(false)} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.64)" }}/><View style={{ backgroundColor: colors.cardSolid, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1, borderColor: colors.line, padding: 20, paddingBottom: 30, gap: 12 }}><LabelText style={s.title}>Add supplier</LabelText><Input style={s.input} placeholder="Supplier name" placeholderTextColor={colors.muted} value={name} onChangeText={setName}/><Input style={s.input} placeholder="Contact person" placeholderTextColor={colors.muted} value={contact} onChangeText={setContact}/><Input style={s.input} placeholder="Phone" placeholderTextColor={colors.muted} keyboardType="phone-pad" value={phone} onChangeText={setPhone}/><Input style={s.input} placeholder="Payment terms · days" placeholderTextColor={colors.muted} keyboardType="number-pad" value={terms} onChangeText={setTerms}/><Button title="Save supplier" onPress={() => void add()} loading={busy} disabled={!name.trim()}/><Button title="Cancel" variant="secondary" onPress={() => setOpen(false)}/></View><FloatingError text={error} onClose={() => setError(null)} /></Modal>
  </View>;
}
