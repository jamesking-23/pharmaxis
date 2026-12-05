import { useCallback, useEffect, useMemo, useState } from "react";
import { useStable } from "@/lib/use-stable";
import { ActivityIndicator, FlatList, Text, View } from "react-native";
import { formatMoney, parseDbError } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Banner, Card, Empty, s } from "@/components/ui";
import { colors, spacing, fmtDate } from "@/lib/theme";
import { Input, LabelText } from "@/components/info";

type Entry = { id: string; entry_type: string; amount: number; reference: string | null; created_at: string; customer_id: string; customers: { full_name: string; phone: string | null } | null; branches: { name: string } | null };

export default function Receivables() {
  const { org, branch, branches, can, canAnywhere } = useSession();
  const [rows, setRows] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const scope = useStable((branch ? [branch.id] : branches.map((b) => b.id)).filter((id) => can("finance.view", id)));
  const load = useCallback(async () => {
    if (!org || !scope.length) { setError("Your role does not have finance access in the selected branch scope."); return; }
    if (!scope.length) { setError("No accessible branches are selected."); return; }
    setLoading(true); setError(null);
    const { data, error: e } = await supabase.from("customer_account_entries").select("id, entry_type, amount, reference, created_at, customer_id, customers(full_name, phone), branches(name)").eq("org_id", org.id).in("branch_id", scope).order("created_at", { ascending: false }).limit(250);
    if (e) setError(parseDbError(e).message); else setRows((data ?? []) as unknown as Entry[]);
    setLoading(false);
  }, [org, scope.join(":"), can]);
  useEffect(() => { void load(); }, [load]);
  const needle = query.trim().toLocaleLowerCase();
  const filtered = rows.filter((r) => !needle || `${r.customers?.full_name ?? ""} ${r.customers?.phone ?? ""} ${r.reference ?? ""}`.toLocaleLowerCase().includes(needle));
  const balance = useMemo(() => {
    const totals = new Map<string, number>();
    for (const row of rows) totals.set(row.customer_id, (totals.get(row.customer_id) ?? 0) + Number(row.amount));
    return [...totals.values()].reduce((sum, amount) => sum + amount, 0);
  }, [rows]);
  return <View style={{ flex: 1, padding: spacing.screen, paddingBottom: 90 }}>
    <LabelText style={s.title}>Receivables</LabelText><Text style={s.small}>Customer account ledger · {branch?.name ?? "permitted branches"}</Text>
    {error ? <Banner text={error} tone="danger"/> : null}
    <Card style={{ marginVertical: 10 }}><Text style={s.muted}>Net outstanding</Text><Text style={s.value}>{formatMoney(balance, org?.currency_code ?? "UGX")}</Text><LabelText style={s.small}>Calculated from the account entries available to your role.</LabelText></Card>
    <Input style={s.input} placeholder="Search customer, phone or reference" placeholderTextColor={colors.muted} value={query} onChangeText={setQuery}/>
    <View style={[s.row, { marginVertical: 10 }]}><Text style={s.muted}>{filtered.length} ledger entries</Text>{loading ? <ActivityIndicator color={colors.accent}/> : null}</View>
    <FlatList data={filtered} keyExtractor={(item) => item.id} onRefresh={() => void load()} refreshing={loading} contentContainerStyle={{ gap: 8, paddingBottom: 12 }} ListEmptyComponent={<Card><Empty text={loading ? "Loading receivables…" : error ? "Receivables could not be loaded. Pull to retry." : "No customer account activity."}/></Card>} renderItem={({ item }) => <Card><View style={s.row}><View style={{ flex: 1 }}><Text style={{ color: colors.fg, fontWeight: "800" }}>{item.customers?.full_name ?? "Customer"}</Text><Text style={s.small}>{item.customers?.phone ?? "No phone"} · {item.branches?.name ?? "Branch"}</Text><Text style={s.small}>{fmtDate(item.created_at)} · {item.entry_type}{item.reference ? ` · ${item.reference}` : ""}</Text></View><Text style={{ color: Number(item.amount) > 0 ? colors.warning : colors.success, fontWeight: "800" }}>{formatMoney(item.amount, org?.currency_code ?? "UGX")}</Text></View></Card>}/>
  </View>;
}
