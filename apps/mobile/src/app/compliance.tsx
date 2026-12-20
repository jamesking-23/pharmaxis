import { useCallback, useEffect, useState } from "react";
import { useStable } from "@/lib/use-stable";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { Modal } from "@/components/keyboard-modal";
import { businessDate, parseDbError } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Banner, Button, Card, Empty, Pill, s, FloatingError } from "@/components/ui";
import { DateField } from "@/components/pickers";
import { colors, spacing } from "@/lib/theme";
import { Input, LabelText } from "@/components/info";

type Register = "requirements" | "inspections" | "dispensing" | "controlled" | "prescriptions" | "disposals" | "audit";
type Row = Record<string, unknown>;
const tabs: { id: Register; title: string; permission: "compliance.view" | "patients.view" | "inventory.view" | "audit.view" }[] = [
  { id: "requirements", title: "Requirements", permission: "compliance.view" }, { id: "inspections", title: "Inspections", permission: "compliance.view" },
  { id: "dispensing", title: "Dispensing", permission: "patients.view" }, { id: "controlled", title: "Controlled", permission: "patients.view" },
  { id: "prescriptions", title: "Prescription log", permission: "patients.view" }, { id: "disposals", title: "Disposals", permission: "inventory.view" }, { id: "audit", title: "Audit trail", permission: "audit.view" },
];

export default function Compliance() {
  const { org, branch, branches, can, canAnywhere, session } = useSession();
  const [tab, setTab] = useState<Register>("requirements");
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState(""); const [title, setTitle] = useState(""); const [description, setDescription] = useState(""); const [source, setSource] = useState("");
  const [authority, setAuthority] = useState(""); const [outcome, setOutcome] = useState("pending"); const [findings, setFindings] = useState(""); const [corrective, setCorrective] = useState(""); const [followUp, setFollowUp] = useState("");
  const [selectedBranch, setSelectedBranch] = useState(branch?.id ?? ""); const [search, setSearch] = useState("");
  const permittedBranches = useStable(branches.filter((b) => can("compliance.manage", b.id)));
  const requirementsAccess = canAnywhere("compliance.view");
  const scope = useStable((branch ? [branch.id] : branches.map((b) => b.id)).filter((id) => can(tabs.find((x) => x.id === tab)?.permission ?? "compliance.view", id)));
  const load = useCallback(async () => {
    if (!org) return;
    if (tab === "requirements" ? !requirementsAccess : !scope.length) { setRows([]); setError("Your role cannot view this register in the selected branch scope."); return; }
    setLoading(true); setError(null);
    let response: { data: unknown; error: unknown };
    if (tab === "requirements") response = await supabase.from("regulatory_requirements").select("id, code, title, description, classification, source_reference, verified_at").eq("org_id", org.id).order("code");
    else if (tab === "inspections") response = await supabase.from("inspection_records").select("id, authority, inspection_date, inspection_type, outcome, findings, corrective_actions, follow_up_date, branches(name)").eq("org_id", org.id).in("branch_id", scope).order("inspection_date", { ascending: false }).limit(100);
    else if (tab === "dispensing" || tab === "controlled") response = await supabase.from("dispensing_records").select("id, qty, batch_numbers, dispensed_at, products(name, prescription_class), prescriptions(prescription_number, prescriber_name, customers(full_name)), sales(sale_number)").eq("org_id", org.id).in("branch_id", scope).order("dispensed_at", { ascending: false }).limit(100);
    else if (tab === "prescriptions") response = await supabase.from("prescriptions").select("id, prescription_number, prescription_date, prescriber_name, status, customers(full_name), prescription_items(qty_prescribed, qty_dispensed)").eq("org_id", org.id).in("branch_id", scope).order("created_at", { ascending: false }).limit(100);
    else if (tab === "disposals") response = await supabase.from("disposal_records").select("id, disposal_number, qty, reason, method, witness_name, authority_reference, disposed_at, products(name), batches(batch_number)").eq("org_id", org.id).in("branch_id", scope).order("disposed_at", { ascending: false }).limit(100);
    else response = await supabase.from("audit_events").select("id, action, entity_type, entity_id, detail, created_at, branches(name), profiles:actor_id(full_name)").eq("org_id", org.id).in("branch_id", scope).order("created_at", { ascending: false }).limit(100);
    if (response.error) setError(parseDbError(response.error).message); else setRows((response.data ?? []) as Row[]);
    setLoading(false);
  }, [org, tab, scope.join(":"), requirementsAccess]);
  useEffect(() => { void load(); }, [load]);
  const submit = async () => {
    if (!org || !session) return;
    setBusy(true); setError(null); let e: { message: string } | null = null;
    if (tab === "requirements") {
      if (!canAnywhere("compliance.manage") || !code.trim() || !title.trim() || !description.trim()) { setBusy(false); setError("Enter a requirement code, title and description."); return; }
      const result = await supabase.from("regulatory_requirements").insert({ org_id: org.id, code: code.trim(), title: title.trim(), description: description.trim(), classification: "awaiting_verification", source_reference: source.trim() || null }); e = result.error;
    } else {
      const date = businessDate(new Date(), org.timezone);
      if (tab !== "inspections" || !selectedBranch || !permittedBranches.some((b) => b.id === selectedBranch) || !authority.trim()) { setBusy(false); setError("Choose an accessible branch and enter the inspecting authority."); return; }
      const result = await supabase.from("inspection_records").insert({ org_id: org.id, branch_id: selectedBranch, authority: authority.trim(), inspection_date: date, inspection_type: "routine", outcome, findings: findings.trim() || null, corrective_actions: corrective.trim() || null, follow_up_date: followUp || null, created_by: session.user.id }); e = result.error;
    }
    setBusy(false); if (e) { setError(parseDbError(e).message); return; }
    setOpen(false); setCode(""); setTitle(""); setDescription(""); setSource(""); setAuthority(""); setFindings(""); setCorrective(""); setFollowUp(""); await load();
  };
  const visible = rows.filter((row) => !search.trim() || JSON.stringify(row).toLowerCase().includes(search.trim().toLowerCase()));
  const canAdd = tab === "requirements" ? canAnywhere("compliance.manage") : tab === "inspections" && permittedBranches.some((b) => !branch || b.id === branch.id);
  const line = (row: Row, ...keys: string[]) => keys.map((key) => row[key]).filter((value) => value != null && value !== "").join(" · ");
  return <View style={{ flex: 1, padding: spacing.screen, paddingBottom: 90 }}>
    <LabelText style={s.title}>Compliance</LabelText><LabelText style={s.small}>Operational registers · PharmAxis does not certify regulatory compliance.</LabelText>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ gap: 7, paddingVertical: 10 }}>{tabs.filter((item) => item.id === "requirements" ? requirementsAccess : branches.some((b) => (!branch || b.id === branch.id) && can(item.permission, b.id))).map((item) => <Pressable key={item.id} onPress={() => setTab(item.id)} style={{ minHeight: 42, justifyContent: "center", paddingHorizontal: 12, borderRadius: 999, backgroundColor: item.id === tab ? colors.accent : colors.cardSolid }}><Text style={{ color: item.id === tab ? colors.onAccent : colors.muted, fontWeight: "700", fontSize: 11 }}>{item.title}</Text></Pressable>)}</ScrollView>
    <Card style={{ marginBottom: 10 }}><Text style={s.sectionTitle}>{tabs.find((item) => item.id === tab)?.title}</Text><Text style={s.small}>{tab === "requirements" ? "Classifications are not legal validation. Verify sources with an appropriate regulator or adviser." : "Records are read from the permitted branch scope."}</Text>{canAdd ? <View style={{ marginTop: 10 }}><Button title={tab === "requirements" ? "Add requirement" : "Record inspection"} onPress={() => setOpen(true)}/></View> : null}</Card>
    <Input style={s.input} placeholder="Filter this register" placeholderTextColor={colors.muted} value={search} onChangeText={setSearch}/>{error ? <Banner text={error} tone="danger"/> : null}<View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginVertical: 8 }}><Text style={s.muted}>{visible.length} records</Text>{loading ? <ActivityIndicator color={colors.accent}/> : null}</View>
    <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 12 }}>{visible.length ? visible.map((row, index) => <Card key={String(row.id ?? index)} style={{ paddingVertical: 12 }}>
      {tab === "requirements" ? <><View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}><Text style={{ color: colors.fg, fontWeight: "800", flex: 1 }}>{String(row.code)} · {String(row.title)}</Text><Pill tone={row.classification === "confirmed_legal" ? "warning" : "neutral"}>{String(row.classification).replace(/_/g, " ")}</Pill></View><Text style={s.small}>{String(row.description)}</Text>{row.source_reference ? <Text style={s.small}>Source · {String(row.source_reference)}</Text> : null}</>
      : tab === "inspections" ? <><View style={{ flexDirection: "row", justifyContent: "space-between" }}><Text style={{ color: colors.fg, fontWeight: "800" }}>{String(row.authority)}</Text><Pill tone={row.outcome === "compliant" ? "success" : row.outcome === "major_findings" ? "danger" : "warning"}>{String(row.outcome).replace(/_/g, " ")}</Pill></View><Text style={s.small}>{line(row, "inspection_date", "inspection_type")} · {(row.branches as { name?: string } | null)?.name ?? "Branch"}</Text>{row.findings ? <Text style={s.small}>Findings · {String(row.findings)}</Text> : null}{row.corrective_actions ? <Text style={s.small}>Corrective actions · {String(row.corrective_actions)}</Text> : null}{row.follow_up_date ? <Text style={{ color: colors.warning, fontSize: 12 }}>Follow-up · {String(row.follow_up_date)}</Text> : null}</>
      : tab === "dispensing" || tab === "controlled" ? <><Text style={{ color: colors.fg, fontWeight: "800" }}>{(row.products as { name?: string; prescription_class?: string } | null)?.name ?? "Medicine"}{(row.products as { prescription_class?: string } | null)?.prescription_class === "controlled" ? " · CONTROLLED" : ""}</Text><Text style={s.small}>{line(row, "batch_numbers", "dispensed_at")} · Qty {String(row.qty)}</Text><Text style={s.small}>{((row.prescriptions as { prescription_number?: string; prescriber_name?: string; customers?: { full_name?: string } } | null)?.prescription_number ?? "Prescription")} · {(row.prescriptions as { prescriber_name?: string } | null)?.prescriber_name ?? ""} · {(row.prescriptions as { customers?: { full_name?: string } } | null)?.customers?.full_name ?? "Patient"}</Text></>
      : tab === "prescriptions" ? <><View style={{ flexDirection: "row", justifyContent: "space-between" }}><Text style={{ color: colors.fg, fontWeight: "800" }}>{String(row.prescription_number)}</Text><Pill>{String(row.status).replace(/_/g, " ")}</Pill></View><Text style={s.small}>{(row.customers as { full_name?: string } | null)?.full_name} · {line(row, "prescriber_name", "prescription_date")}</Text></>
      : tab === "disposals" ? <><Text style={{ color: colors.fg, fontWeight: "800" }}>{String(row.disposal_number)} · {(row.products as { name?: string } | null)?.name}</Text><Text style={s.small}>{(row.batches as { batch_number?: string } | null)?.batch_number} · Qty {String(row.qty)} · {line(row, "reason", "method")}</Text><Text style={s.small}>{line(row, "witness_name", "authority_reference")}</Text></>
      : <><Text style={{ color: colors.fg, fontWeight: "800" }}>{String(row.action).replace(/\./g, " ")}</Text><Text style={s.small}>{line(row, "entity_type", "entity_id", "created_at")}</Text><Text style={s.small}>{(row.profiles as { full_name?: string } | null)?.full_name ?? "Staff member"} · {(row.branches as { name?: string } | null)?.name ?? "Organisation"}{row.detail ? ` · ${String(row.detail)}` : ""}</Text></>}
    </Card>) : <Card><Empty text={loading ? "Loading register…" : error ? "Could not load register. Retry or refresh." : "No records in this register."}/></Card>}</ScrollView>
    <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}><View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.65)" }}><View style={{ maxHeight: "87%", backgroundColor: colors.cardSolid, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, gap: 10 }}><Text style={s.title}>{tab === "requirements" ? "Add requirement" : "Record inspection"}</Text><ScrollView keyboardShouldPersistTaps="handled">{tab === "requirements" ? <><Input style={s.input} placeholder="Code" placeholderTextColor={colors.muted} value={code} onChangeText={setCode}/><Input style={s.input} placeholder="Title" placeholderTextColor={colors.muted} value={title} onChangeText={setTitle}/><Input style={[s.input, { height: 80 }]} multiline placeholder="Description" placeholderTextColor={colors.muted} value={description} onChangeText={setDescription}/><Input style={s.input} placeholder="Source reference (optional)" placeholderTextColor={colors.muted} value={source} onChangeText={setSource}/><Banner text="New entries are saved as awaiting verification. The mobile screen does not certify legal requirements." tone="info"/></> : <><LabelText style={s.small}>Branch</LabelText>{permittedBranches.filter((b) => !branch || branch.id === b.id).map((b) => <Pressable key={b.id} onPress={() => setSelectedBranch(b.id)} style={s.row}><Text style={{ color: colors.fg }}>{b.name}</Text><Text style={{ color: selectedBranch === b.id ? colors.accent : colors.muted }}>{selectedBranch === b.id ? "●" : "○"}</Text></Pressable>)}<Input style={s.input} placeholder="Inspecting authority" placeholderTextColor={colors.muted} value={authority} onChangeText={setAuthority}/><LabelText style={s.small}>Outcome</LabelText>{["compliant", "minor_findings", "major_findings", "pending"].map((value) => <Text key={value} onPress={() => setOutcome(value)} style={{ color: outcome === value ? colors.accent : colors.fg, paddingVertical: 8 }}>{outcome === value ? "● " : "○ "}{value.replace(/_/g, " ")}</Text>)}<Input style={[s.input, { height: 75 }]} multiline placeholder="Findings" placeholderTextColor={colors.muted} value={findings} onChangeText={setFindings}/><Input style={[s.input, { height: 75 }]} multiline placeholder="Corrective actions" placeholderTextColor={colors.muted} value={corrective} onChangeText={setCorrective}/><DateField value={followUp} onChange={setFollowUp} minimumDate={new Date()} placeholder="Follow-up date · tap to choose" clearable accessibilityLabel="Follow-up date"/></>}</ScrollView><Button title="Save record" onPress={() => void submit()} loading={busy}/><Button title="Cancel" variant="secondary" onPress={() => setOpen(false)}/></View></View><FloatingError text={error} onClose={() => setError(null)} /></Modal>
  </View>;
}
