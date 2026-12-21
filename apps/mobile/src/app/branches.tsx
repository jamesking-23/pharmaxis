import { useCallback, useEffect, useState } from "react";
import { useStable } from "@/lib/use-stable";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { Modal } from "@/components/keyboard-modal";
import { businessDate, formatMoney, parseDbError } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Banner, Button, Card, Empty, Pill, s, FloatingError } from "@/components/ui";
import { colors, spacing } from "@/lib/theme";
import { Input, LabelText } from "@/components/info";

type BranchRow = { id: string; name: string; code: string; phone: string | null; address: string | null; license_number: string | null; superintendent_name: string | null; status: string };
type Draft = Omit<BranchRow, "id" | "status">;
const empty: Draft = { name: "", code: "", phone: "", address: "", license_number: "", superintendent_name: "" };

export default function Branches() {
  const { org, branch, branches, can, canAnywhere, setBranch } = useSession();
  const [rows, setRows] = useState<BranchRow[]>([]);
  const [performance, setPerformance] = useState<Record<string, { sales: number; transactions: number; items?: number }>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<BranchRow | null>(null);
  const [draft, setDraft] = useState<Draft>(empty);
  const mayManage = canAnywhere("branches.manage");
  const dashboardScope = useStable(branch ? [branch.id] : branches.filter((b) => can("dashboard.view", b.id)).map((b) => b.id));
  const load = useCallback(async () => {
    if (!org) return;
    setLoading(true); setError(null);
    const { data, error: e } = await supabase.from("branches").select("id, name, code, phone, address, license_number, superintendent_name, status").eq("org_id", org.id).order("name");
    if (e) setError(parseDbError(e).message); else {
      const list = (data ?? []) as BranchRow[]; setRows(list);
      if (dashboardScope.length) {
        const to = businessDate(new Date(), org.timezone); const prior = new Date(`${to}T00:00:00`); prior.setDate(prior.getDate() - 29); const from = businessDate(prior, org.timezone);
        const { data: summary } = await supabase.rpc("dashboard_summary", { p_org: org.id, p_branch: (branch?.id ?? null) as string, p_from: from, p_to: to });
        const group = (summary as unknown as { branches?: { branch_id: string; sales: number; transactions: number; items?: number }[] } | null)?.branches ?? [];
        setPerformance(Object.fromEntries(group.filter((r) => dashboardScope.includes(r.branch_id)).map((r) => [r.branch_id, { sales: r.sales, transactions: r.transactions, items: r.items }])));
      }
    }
    setLoading(false);
  }, [org, branch?.id, dashboardScope.join(":"), can]);
  useEffect(() => { void load(); }, [load]);
  const openForm = (item?: BranchRow) => { setEditing(item ?? null); setDraft(item ? { name: item.name, code: item.code, phone: item.phone ?? "", address: item.address ?? "", license_number: item.license_number ?? "", superintendent_name: item.superintendent_name ?? "" } : empty); setOpen(true); };
  const save = async () => {
    if (!org || !draft.name.trim() || !draft.code.trim() || !/^[A-Za-z0-9-]{1,12}$/.test(draft.code.trim())) { setError("Enter a branch name and a code using up to 12 letters, numbers or hyphens."); return; }
    setBusy(true); setError(null);
    const payload = { name: draft.name.trim(), code: draft.code.trim().toUpperCase(), phone: draft.phone?.trim() || null, address: draft.address?.trim() || null, license_number: draft.license_number?.trim() || null, superintendent_name: draft.superintendent_name?.trim() || null };
    const result = editing ? await supabase.from("branches").update(payload).eq("id", editing.id) : await supabase.from("branches").insert({ ...payload, org_id: org.id });
    setBusy(false); if (result.error) { setError(parseDbError(result.error).message); return; }
    setOpen(false); await load();
  };
  const toggle = async (item: BranchRow) => {
    const deactivate = item.status === "active";
    Alert.alert(`${deactivate ? "Deactivate" : "Reactivate"} branch?`, deactivate ? "This branch can no longer sell or receive stock. Its records remain." : undefined, [{ text: "Cancel", style: "cancel" }, { text: deactivate ? "Deactivate" : "Reactivate", style: deactivate ? "destructive" : "default", onPress: async () => { const { error: e } = await supabase.from("branches").update({ status: deactivate ? "inactive" : "active" }).eq("id", item.id); if (e) setError(parseDbError(e).message); else { if (deactivate && branch?.id === item.id) setBranch(null); await load(); } } }]);
  };
  const canSwitch = (item: BranchRow) => branches.some((b) => b.id === item.id);
  return <View style={{ flex: 1, padding: spacing.screen, paddingBottom: 88 }}>
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><View><LabelText style={s.title}>Branches</LabelText><LabelText style={s.small}>Locations, licence and operating status</LabelText></View>{org?.is_owner ? <Button title="Add" onPress={() => openForm()}/> : null}</View>
    {error ? <Banner text={error} tone="danger"/> : null}<View style={{ flexDirection: "row", justifyContent: "space-between", marginVertical: 10 }}><Text style={s.muted}>{rows.length} locations</Text>{loading ? <LabelText style={s.small}>Loading…</LabelText> : null}</View>
    <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 12 }}>{rows.length ? rows.map((item) => { const sales = performance[item.id]; return <Card key={item.id}><View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}><View style={{ flex: 1 }}><Text style={{ color: colors.fg, fontWeight: "800", fontSize: 16 }}>{item.name}</Text><Text style={s.small}>{item.code} · {item.phone ?? "No phone"}</Text></View><Pill tone={item.status === "active" ? "success" : "neutral"}>{item.status}</Pill></View><Text style={s.small}>{[item.address, item.license_number ? `Licence ${item.license_number}` : null, item.superintendent_name ? `Superintendent ${item.superintendent_name}` : null].filter(Boolean).join(" · ") || "No branch details"}</Text>{sales ? <View style={s.row}><Text style={s.muted}>Sales · last 30 days</Text><Text style={{ color: colors.fg, fontWeight: "700" }}>{formatMoney(sales.sales, org?.currency_code ?? "UGX")} · {Number(sales.items ?? sales.transactions).toLocaleString("en-UG")} products sold</Text></View> : null}<View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>{canSwitch(item) && item.status === "active" ? <View style={{ flex: 1 }}><Button title={branch?.id === item.id ? "Current branch" : "Switch to branch"} variant="secondary" disabled={branch?.id === item.id} onPress={() => setBranch(branches.find((b) => b.id === item.id) ?? null)}/></View> : null}{mayManage ? <View style={{ flex: 1 }}><Button title="Edit" variant="secondary" onPress={() => openForm(item)}/></View> : null}{mayManage ? <View style={{ flex: 1 }}><Button title={item.status === "active" ? "Deactivate" : "Reactivate"} variant={item.status === "active" ? "danger" : "primary"} onPress={() => toggle(item)}/></View> : null}</View></Card>; }) : <Card><Empty text={loading ? "Loading branches…" : "No branch records available."}/></Card>}</ScrollView>
    <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}><View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.65)" }}><View style={{ maxHeight: "87%", backgroundColor: colors.cardSolid, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, gap: 10 }}><Text style={s.title}>{editing ? "Edit branch" : "New branch"}</Text><ScrollView keyboardShouldPersistTaps="handled">{(["name", "code", "phone", "address", "license_number", "superintendent_name"] as const).map((key) => <Input key={key} style={[s.input, { marginTop: 8, minHeight: key === "address" ? 64 : 48 }]} placeholder={{ name: "Branch name", code: "Branch code · receipts", phone: "Phone", address: "Address", license_number: "Premises licence number", superintendent_name: "Superintendent pharmacist" }[key]} placeholderTextColor={colors.muted} value={draft[key] ?? ""} onChangeText={(value) => setDraft((current) => ({ ...current, [key]: value }))} autoCapitalize={key === "code" ? "characters" : "sentences"}/>)}</ScrollView><Button title="Save branch" onPress={() => void save()} loading={busy}/><Button title="Cancel" variant="secondary" onPress={() => setOpen(false)}/></View></View><FloatingError text={error} onClose={() => setError(null)} /></Modal>
  </View>;
}
