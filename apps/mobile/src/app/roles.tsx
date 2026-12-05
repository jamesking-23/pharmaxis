import { useCallback, useEffect, useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { PERMISSIONS, parseDbError } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Banner, Button, Card, Empty, s } from "@/components/ui";
import { colors, spacing } from "@/lib/theme";
import { Input, LabelText } from "@/components/info";

type Role = { id: string; name: string; description: string | null; is_system: boolean; template_code: string | null; role_permissions: { permission_code: string }[] };
const permissions = Object.entries(PERMISSIONS).map(([code, value]) => ({ code, module: value.module, label: value.label }));

export default function Roles() {
  const { org, canAnywhere } = useSession();
  const [roles, setRoles] = useState<Role[]>([]);
  const [selected, setSelected] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedPermissions, setSelectedPermissions] = useState<Set<string>>(new Set());
  const [isNew, setIsNew] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canEdit = canAnywhere("roles.manage");
  const role = roles.find((item) => item.id === selected);
  const modules = useMemo(() => [...new Set(permissions.map((item) => item.module))], []);
  const load = useCallback(async () => {
    if (!org || !canAnywhere("staff.view")) { setError("Your role cannot view role definitions."); return; }
    setLoading(true); setError(null);
    const { data, error: e } = await supabase.from("roles").select("id, name, description, is_system, template_code, role_permissions(permission_code)").eq("org_id", org.id).order("name");
    if (e) setError(parseDbError(e).message); else {
      const list = (data ?? []) as unknown as Role[]; setRoles(list);
      const current = list.find((item) => item.id === selected) ?? list.find((item) => !item.is_system) ?? list[0];
      if (current) { setSelected(current.id); setName(current.name); setDescription(current.description ?? ""); setSelectedPermissions(new Set(current.role_permissions.map((p) => p.permission_code))); setIsNew(false); }
    }
    setLoading(false);
  }, [org, canAnywhere, selected]);
  useEffect(() => { void load(); }, [load]);
  const choose = (next: Role) => { setSelected(next.id); setName(next.name); setDescription(next.description ?? ""); setSelectedPermissions(new Set(next.role_permissions.map((p) => p.permission_code))); setIsNew(false); };
  const newRole = () => { setSelected(""); setName(""); setDescription(""); setSelectedPermissions(new Set()); setIsNew(true); };
  const toggle = (code: string) => setSelectedPermissions((all) => { const next = new Set(all); if (next.has(code)) next.delete(code); else next.add(code); return next; });
  const save = async () => {
    if (!org || !canEdit || name.trim().length < 2) { setError("Enter a role name of at least two characters."); return; }
    if (role?.is_system) { setError("System roles cannot be edited."); return; }
    setBusy(true); setError(null);
    let id = selected;
    if (isNew) {
      const { data, error: e } = await supabase.from("roles").insert({ org_id: org.id, name: name.trim(), description: description.trim() || null }).select("id").single();
      if (e) { setBusy(false); setError(parseDbError(e).message); return; } id = data.id;
    } else {
      const { error: e } = await supabase.from("roles").update({ name: name.trim(), description: description.trim() || null }).eq("id", selected);
      if (e) { setBusy(false); setError(parseDbError(e).message); return; }
      const { error: de } = await supabase.from("role_permissions").delete().eq("role_id", selected);
      if (de) { setBusy(false); setError(parseDbError(de).message); return; }
    }
    if (selectedPermissions.size) {
      const { error: pe } = await supabase.from("role_permissions").insert([...selectedPermissions].map((permission_code) => ({ role_id: id, permission_code })));
      if (pe) { setBusy(false); setError(`Role details saved, but permissions could not be written: ${parseDbError(pe).message}`); await load(); return; }
    }
    setBusy(false); await load();
  };
  return <View style={{ flex: 1, padding: spacing.screen, paddingBottom: 90 }}>
    <LabelText style={s.title}>Roles & permissions</LabelText><LabelText style={s.small}>Permissions are enforced by the server. Changes affect every member assigned this role.</LabelText>
    {error ? <Banner text={error} tone="danger"/> : null}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7, paddingVertical: 10 }}>{roles.map((item) => <Text key={item.id} onPress={() => choose(item)} style={{ color: selected === item.id ? colors.onAccent : colors.fg, backgroundColor: selected === item.id ? colors.accent : colors.cardSolid, paddingHorizontal: 12, paddingVertical: 11, borderRadius: 18, overflow: "hidden", fontWeight: "700" }}>{item.name}{item.is_system ? " · System" : ""}</Text>)}{canEdit ? <Text onPress={newRole} style={{ color: colors.accent, backgroundColor: colors.cardSolid, paddingHorizontal: 12, paddingVertical: 11, borderRadius: 18, overflow: "hidden", fontWeight: "700" }}>+ New role</Text> : null}</ScrollView>
    <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 16 }}>{loading && !role ? <Card><Empty text="Loading roles…"/></Card> : !role && !isNew ? <Card><Empty text="No roles are configured."/></Card> : <>
      <Card><Text style={s.sectionTitle}>{isNew ? "Create custom role" : role?.name}{role?.is_system ? " · Locked system role" : ""}</Text><Text style={s.small}>{role?.is_system ? "System roles, including Owner, cannot be changed." : `${selectedPermissions.size} selected permission(s)`}</Text><Input style={[s.input, { marginTop: 10 }]} editable={canEdit && !role?.is_system} placeholder="Role name" placeholderTextColor={colors.muted} value={name} onChangeText={setName}/><Input style={[s.input, { marginTop: 8 }]} editable={canEdit && !role?.is_system} placeholder="Description (optional)" placeholderTextColor={colors.muted} value={description} onChangeText={setDescription}/>{canEdit && !role?.is_system ? <View style={{ marginTop: 10 }}><Button title={busy ? "Saving…" : "Save role"} onPress={() => void save()} loading={busy} disabled={!name.trim()}/></View> : null}</Card>
      {modules.map((module) => <Card key={module}><Text style={s.sectionTitle}>{module.replace(/_/g, " ")}</Text>{permissions.filter((item) => item.module === module).map((item) => { const checked = role?.is_system ? true : selectedPermissions.has(item.code); return <Text key={item.code} onPress={() => canEdit && !role?.is_system && toggle(item.code)} style={{ color: checked ? colors.fg : colors.muted, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line }}>{checked ? "☑ " : "☐ "}{item.label}<Text style={{ color: colors.muted, fontSize: 10 }}>\n{item.code}</Text></Text>; })}</Card>)}
    </>}</ScrollView>
  </View>;
}
