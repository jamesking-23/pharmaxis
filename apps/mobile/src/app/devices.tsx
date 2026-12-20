import { useCallback, useEffect, useState } from "react";
import { useStable } from "@/lib/use-stable";
import { Alert, ScrollView, Text, View } from "react-native";
import { Modal } from "@/components/keyboard-modal";
import { parseDbError } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Banner, Button, Card, Empty, Pill, s, FloatingError } from "@/components/ui";
import { colors, spacing, fmtDateTime } from "@/lib/theme";
import { Input, LabelText } from "@/components/info";

type Device = { id: string; branch_id: string; code: string; name: string; platform: string; offline_allocation_pct: number; last_seen_at: string | null; last_sync_at: string | null; status: string; created_at: string };
type ConflictCount = { device_id: string | null; count: number };

export default function Devices() {
  const { org, branch, branches, can } = useSession();
  const [devices, setDevices] = useState<Device[]>([]);
  const [conflicts, setConflicts] = useState<Record<string, number>>({});
  const [selected, setSelected] = useState<Device | null>(null);
  const [name, setName] = useState("");
  const [allocation, setAllocation] = useState("100");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scope = useStable((branch ? [branch.id] : branches.map((b) => b.id)).filter((id) => can("devices.manage", id)));
  const load = useCallback(async () => {
    if (!org) return;
    if (!scope.length) { setError("Your role does not have device management access in this branch."); return; }
    setLoading(true); setError(null);
    const [{ data, error: e }, { data: conflictRows, error: ce }] = await Promise.all([
      supabase.from("devices").select("id, branch_id, code, name, platform, offline_allocation_pct, last_seen_at, last_sync_at, status, created_at").eq("org_id", org.id).in("branch_id", scope).order("created_at", { ascending: false }),
      supabase.from("sync_conflicts").select("device_id").eq("org_id", org.id).in("branch_id", scope).eq("status", "pending"),
    ]);
    if (e) setError(parseDbError(e).message); else setDevices((data ?? []) as Device[]);
    if (ce) setError((current) => current ?? parseDbError(ce).message);
    const counts: Record<string, number> = {}; for (const row of (conflictRows ?? []) as { device_id: string | null }[]) if (row.device_id) counts[row.device_id] = (counts[row.device_id] ?? 0) + 1; setConflicts(counts);
    setLoading(false);
  }, [org, scope.join(":"), can]);
  useEffect(() => { void load(); }, [load]);
  const edit = (device: Device) => { setSelected(device); setName(device.name); setAllocation(String(device.offline_allocation_pct)); };
  const save = async () => {
    if (!selected) return;
    const pct = Number(allocation); if (!name.trim() || !Number.isFinite(pct) || pct < 0 || pct > 100) { setError("Name is required and offline allocation must be between 0 and 100%."); return; }
    setBusy(true); const { error: e } = await supabase.rpc("set_device_allocation", { p_device: selected.id, p_pct: pct, p_name: name.trim() }); setBusy(false);
    if (e) { setError(parseDbError(e).message); return; } setSelected(null); await load();
  };
  const revoke = (device: Device) => Alert.alert(`Revoke ${device.name}?`, "Unsynchronised offline sales from this terminal will be rejected when it reconnects. Sync it first if possible.", [{ text: "Cancel", style: "cancel" }, { text: "Revoke", style: "destructive", onPress: async () => { const { error: e } = await supabase.rpc("revoke_device", { p_device: device.id }); if (e) setError(parseDbError(e).message); else await load(); } }]);
  return <View style={{ flex: 1, padding: spacing.screen, paddingBottom: 88 }}>
    <LabelText style={s.title}>Devices</LabelText><LabelText style={s.small}>Registered terminals · offline stock shares must be planned per branch.</LabelText>
    <Card style={{ marginTop: 10, marginBottom: 10 }}><Text style={{ color: colors.warning, fontWeight: "700" }}>Offline allocation</Text><LabelText style={s.small}>The share limits each terminal’s local stock estimate while disconnected. Keep the combined allocations for a branch at or below 100%.</LabelText></Card>
    {error ? <Banner text={error} tone="danger"/> : null}<View style={{ flexDirection: "row", justifyContent: "space-between", marginVertical: 8 }}><Text style={s.muted}>{devices.length} registered devices</Text>{loading ? <LabelText style={s.small}>Loading…</LabelText> : null}</View>
    <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 12 }}>{devices.length ? devices.map((device) => <Card key={device.id}><View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}><View style={{ flex: 1 }}><Text style={{ color: colors.fg, fontWeight: "800" }}>{device.name}</Text><Text style={s.small}>{device.code} · {device.platform} · {branches.find((b) => b.id === device.branch_id)?.name ?? "Branch"}</Text></View><Pill tone={device.status === "active" ? "success" : "danger"}>{device.status}</Pill></View><View style={s.row}><Text style={s.muted}>Offline share</Text><Text style={{ color: colors.fg, fontWeight: "700" }}>{device.offline_allocation_pct}%</Text></View><Text style={s.small}>Last seen · {device.last_seen_at ? fmtDateTime(device.last_seen_at) : "Never"}</Text><Text style={s.small}>Last sync · {device.last_sync_at ? fmtDateTime(device.last_sync_at) : "Never"}</Text>{conflicts[device.id] ? <Text style={{ color: colors.danger, marginTop: 7 }}>{conflicts[device.id]} unresolved sync conflict(s)</Text> : null}{device.status === "active" ? <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}><View style={{ flex: 1 }}><Button title="Edit" variant="secondary" onPress={() => edit(device)}/></View><View style={{ flex: 1 }}><Button title="Revoke" variant="danger" onPress={() => revoke(device)}/></View></View> : null}</Card>) : <Card><Empty text={loading ? "Loading devices…" : "No registered devices in this branch."}/></Card>}</ScrollView>
    <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => setSelected(null)}><View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.65)" }}><View style={{ backgroundColor: colors.cardSolid, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, gap: 10 }}><LabelText style={s.title}>Edit device</LabelText><Input style={s.input} placeholder="Device name" placeholderTextColor={colors.muted} value={name} onChangeText={setName}/><Input style={s.input} keyboardType="decimal-pad" placeholder="Offline allocation · %" placeholderTextColor={colors.muted} value={allocation} onChangeText={setAllocation}/><Button title="Save" onPress={() => void save()} loading={busy}/><Button title="Cancel" variant="secondary" onPress={() => setSelected(null)}/></View></View><FloatingError text={error} onClose={() => setError(null)} /></Modal>
  </View>;
}
