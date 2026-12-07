import { useCallback, useEffect, useMemo, useState } from "react";
import { useStable } from "@/lib/use-stable";
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, View } from "react-native";
import { Modal } from "@/components/keyboard-modal";
import { router } from "expo-router";
import { businessDate, formatMoney, parseDbError } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Banner, Button, Card, Empty, Pill, s } from "@/components/ui";
import { DateField } from "@/components/pickers";
import { colors, spacing, fmtDate } from "@/lib/theme";
import { Input, LabelText } from "@/components/info";

type PlRow = { section: string; account_code: string; account_name: string; amount: number };
type Expense = { id: string; expense_number: string; expense_date: string; description: string; amount: number; status: string; payee: string | null; accounts: { code: string; name: string } | null };
type Account = { id: string; code: string; name: string };
type Method = { id: string; name: string; kind: string };

export default function Finance() {
  const { org, branch, branches, can, canAnywhere } = useSession();
  const [pl, setPl] = useState<PlRow[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [methods, setMethods] = useState<Method[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [payee, setPayee] = useState("");
  const [reference, setReference] = useState("");
  const [accountId, setAccountId] = useState("");
  const [methodId, setMethodId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const today = businessDate(new Date(), org?.timezone);
  const visibleBranches = useStable((branch ? [branch.id] : branches.map((b) => b.id)).filter((bid) => can("finance.view", bid)));
  const expenseBranches = useStable(branches.filter((b) => (!branch || branch.id === b.id) && can("finance.manage_expenses", b.id)));
  useEffect(() => { if (!to) { setTo(today); const d = new Date(`${today}T00:00:00`); d.setDate(d.getDate() - 29); setFrom(businessDate(d, org?.timezone)); } }, [today, to, org?.timezone]);
  const load = useCallback(async () => {
    if (!org || !visibleBranches.length) { setError("Your role does not have finance access in the selected branch scope."); return; }
    setLoading(true); setError(null);
    const [{ data, error: e }, { data: expenseRows, error: ee }, { data: expenseAccounts }, { data: paymentMethods }] = await Promise.all([
      supabase.rpc("report_profit_and_loss", { p_org: org.id, p_branch: (branch?.id ?? null) as string, p_from: from || today, p_to: to || today }),
      supabase.from("expenses").select("id, expense_number, expense_date, description, amount, status, payee, accounts(code, name)").eq("org_id", org.id).in("branch_id", visibleBranches).order("expense_date", { ascending: false }).limit(40),
      expenseBranches.length ? supabase.from("accounts").select("id, code, name").eq("org_id", org.id).eq("account_type", "expense").eq("status", "active").order("code") : Promise.resolve({ data: [] }),
      expenseBranches.length ? supabase.from("payment_methods").select("id, name, kind").eq("org_id", org.id).eq("status", "active").neq("kind", "credit") : Promise.resolve({ data: [] }),
    ]);
    if (e) setError(parseDbError(e).message); else setPl((data ?? []) as PlRow[]);
    if (ee) setError((current) => current ?? parseDbError(ee).message); else setExpenses((expenseRows ?? []) as unknown as Expense[]);
    const ac = (expenseAccounts ?? []) as Account[]; setAccounts(ac); setAccountId((current) => ac.some((a) => a.id === current) ? current : ac[0]?.id ?? "");
    const pm = (paymentMethods ?? []) as Method[]; setMethods(pm); setMethodId((current) => pm.some((m) => m.id === current) ? current : pm[0]?.id ?? "");
    setBranchId((current) => expenseBranches.some((b) => b.id === current) ? current : expenseBranches[0]?.id ?? "");
    setLoading(false);
  }, [org, branch?.id, visibleBranches.join(":"), expenseBranches.map((b) => b.id).join(":"), from, to, today]);
  useEffect(() => { if (from && to) void load(); }, [load, from, to]);
  const sections = useMemo(() => ({ revenue: pl.filter((r) => r.section === "1_revenue").reduce((s, r) => s + Number(r.amount), 0), cogs: pl.filter((r) => r.section === "2_cost_of_sales").reduce((s, r) => s + Number(r.amount), 0), expenses: pl.filter((r) => r.section === "3_expenses").reduce((s, r) => s + Number(r.amount), 0) }), [pl]);
  const saveExpense = async () => {
    const value = Number(amount);
    if (!branchId || !accountId || !methodId || !Number.isFinite(value) || value <= 0 || !description.trim()) { setError("Enter the branch, expense category, payment method, amount and description."); return; }
    setBusy(true); setError(null);
    const { error: e } = await supabase.rpc("record_expense", { p_branch: branchId, p_expense_date: today, p_account: accountId, p_amount: value, p_payment_method: methodId, p_description: description.trim(), p_payee: payee.trim() || undefined, p_reference: reference.trim() || undefined });
    setBusy(false); if (e) { setError(parseDbError(e).message); return; }
    setOpen(false); setAmount(""); setDescription(""); setPayee(""); setReference(""); await load();
  };
  const canSee = visibleBranches.length > 0;
  return <View style={{ flex: 1, padding: spacing.screen, paddingBottom: 92 }}>
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}><View><LabelText style={s.title}>Finance</LabelText><Text style={s.small}>Journal-based results · {branch?.name ?? "All permitted branches"}</Text></View>{expenseBranches.length ? <Button title="Expense" onPress={() => setOpen(true)}/> : null}</View>
    <DateField label="From" value={from} onChange={setFrom} maximumDate={new Date()} accessibilityLabel="Finance report start date"/><DateField label="To" value={to} onChange={setTo} maximumDate={new Date()} accessibilityLabel="Finance report end date"/>
    {error ? <Banner text={error} tone="danger"/> : null}
    {!canSee ? <Card><Empty text="Your role does not have finance access at the selected branch."/></Card> : <>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginVertical: 10 }}><Card style={{ minWidth: "47%", flex: 1 }}><Text style={s.muted}>Revenue</Text><Text style={s.value}>{formatMoney(sections.revenue, org?.currency_code ?? "UGX")}</Text></Card><Card style={{ minWidth: "47%", flex: 1 }}><Text style={s.muted}>Cost of sales</Text><Text style={s.value}>{formatMoney(sections.cogs, org?.currency_code ?? "UGX")}</Text></Card><Card style={{ minWidth: "47%", flex: 1 }}><Text style={s.muted}>Expenses</Text><Text style={s.value}>{formatMoney(sections.expenses, org?.currency_code ?? "UGX")}</Text></Card><Card style={{ minWidth: "47%", flex: 1 }}><Text style={s.muted}>Net result</Text><Text style={[s.value, { color: sections.revenue - sections.cogs - sections.expenses < 0 ? colors.danger : colors.success }]}>{formatMoney(sections.revenue - sections.cogs - sections.expenses, org?.currency_code ?? "UGX")}</Text></Card></View>
      <Card><View style={s.row}><LabelText style={s.sectionTitle}>Profit & loss detail</LabelText><Pill>{`${from || today} → ${to || today}`}</Pill></View>{loading ? <ActivityIndicator color={colors.accent}/> : pl.length ? pl.map((row) => <View key={`${row.section}:${row.account_code}`} style={s.row}><View style={{ flex: 1 }}><Text style={{ color: colors.fg }}>{row.account_code} · {row.account_name}</Text><Text style={s.small}>{row.section === "1_revenue" ? "Revenue" : row.section === "2_cost_of_sales" ? "Cost of sales" : "Expense"}</Text></View><Text style={{ color: colors.fg, fontWeight: "700" }}>{formatMoney(row.amount, org?.currency_code ?? "UGX")}</Text></View>) : <Empty text="No journal activity in this period."/>}</Card>
      <View style={{ flexDirection: "row", gap: 8 }}><View style={{ flex: 1 }}><Button title="All reports" variant="secondary" onPress={() => router.push("/reports")}/></View><View style={{ flex: 1 }}><Button title="Receivables" variant="secondary" onPress={() => router.push("/receivables")}/></View></View>
      <Card><LabelText style={s.sectionTitle}>Recent expenses</LabelText><FlatList data={expenses} scrollEnabled={false} keyExtractor={(item) => item.id} ListEmptyComponent={<Empty text="No expenses in permitted branches."/>} renderItem={({ item }) => <View style={s.row}><View style={{ flex: 1 }}><Text style={{ color: colors.fg, fontWeight: "700" }}>{item.description}</Text><Text style={s.small}>{item.expense_number} · {fmtDate(item.expense_date)} · {item.accounts?.code} {item.accounts?.name}</Text></View><View style={{ alignItems: "flex-end" }}><Text style={{ color: colors.fg, fontWeight: "700" }}>{formatMoney(item.amount, org?.currency_code ?? "UGX")}</Text><Pill tone={item.status === "posted" ? "success" : "neutral"}>{item.status}</Pill></View></View>}/></Card>
    </>}
    <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}><View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.66)" }}><View style={{ maxHeight: "85%", backgroundColor: colors.cardSolid, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, gap: 10 }}><LabelText style={s.title}>Record expense</LabelText><LabelText style={s.small}>The server posts this transaction to the journal immediately. Corrections use a reversing entry.</LabelText><ScrollView keyboardShouldPersistTaps="handled"><LabelText style={s.small}>Branch</LabelText>{expenseBranches.map((b) => <Pressable key={b.id} onPress={() => setBranchId(b.id)} style={s.row}><Text style={{ color: colors.fg }}>{b.name}</Text><Text style={{ color: branchId === b.id ? colors.accent : colors.muted }}>{branchId === b.id ? "●" : "○"}</Text></Pressable>)}<Input style={[s.input, { marginTop: 9 }]} keyboardType="decimal-pad" placeholder="Amount" placeholderTextColor={colors.muted} value={amount} onChangeText={setAmount}/><Input style={[s.input, { marginTop: 8 }]} placeholder="Description" placeholderTextColor={colors.muted} value={description} onChangeText={setDescription}/><Input style={[s.input, { marginTop: 8 }]} placeholder="Payee (optional)" placeholderTextColor={colors.muted} value={payee} onChangeText={setPayee}/><Input style={[s.input, { marginTop: 8 }]} placeholder="Receipt/reference (optional)" placeholderTextColor={colors.muted} value={reference} onChangeText={setReference}/><LabelText style={[s.small, { marginTop: 10 }]}>Expense category</LabelText>{accounts.map((a) => <Text key={a.id} onPress={() => setAccountId(a.id)} style={{ color: accountId === a.id ? colors.accent : colors.fg, paddingVertical: 8 }}>{accountId === a.id ? "● " : "○ "}{a.code} · {a.name}</Text>)}<LabelText style={s.small}>Paid from</LabelText>{methods.map((m) => <Text key={m.id} onPress={() => setMethodId(m.id)} style={{ color: methodId === m.id ? colors.accent : colors.fg, paddingVertical: 8 }}>{methodId === m.id ? "● " : "○ "}{m.name}</Text>)}</ScrollView><Button title="Save expense" onPress={() => void saveExpense()} loading={busy}/><Button title="Cancel" variant="secondary" onPress={() => setOpen(false)}/></View></View></Modal>
  </View>;
}
