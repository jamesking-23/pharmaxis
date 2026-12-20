import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { Modal } from "@/components/keyboard-modal";
import { router } from "expo-router";
import { parseDbError } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Banner, Button, Card, Empty, Pill, s, FloatingError } from "@/components/ui";
import { colors, spacing } from "@/lib/theme";
import { Input, LabelText } from "@/components/info";

type Role = { id: string; name: string; template_code: string | null };
type Assignment = { role_id: string; role_name: string; branch_id: string | null; branch_name: string | null };
type Member = { user_id: string; email: string; full_name: string; job_title: string; status: string; is_owner: boolean; joined_at: string; roles: Assignment[] };
type Invite = { id: string; email: string; full_name: string; created_at: string; expires_at: string; branch_id: string | null };

export default function Staff() {
  const { org, branches, canAnywhere, session } = useSession();
  const [members, setMembers] = useState<Member[]>([]);
  const [principal, setPrincipal] = useState<string | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [memberOpen, setMemberOpen] = useState<Member | null>(null);
  const [assignments, setAssignments] = useState<{ role_id: string; branch_id: string | null }[]>([]);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [roleId, setRoleId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canManage = canAnywhere("staff.manage");
  const load = useCallback(async () => {
    if (!org || !canAnywhere("staff.view")) { setError("Your role cannot view staff."); return; }
    setLoading(true); setError(null);
    const [{ data, error: e }, { data: r }, { data: i, error: ie }] = await Promise.all([
      supabase.rpc("list_staff", { p_org: org.id }),
      supabase.from("roles").select("id, name, template_code").eq("org_id", org.id).order("name"),
      canManage ? supabase.from("staff_invitations").select("id, email, full_name, created_at, expires_at, branch_id").eq("org_id", org.id).eq("status", "pending").order("created_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
    ]);
    if (e) setError(parseDbError(e).message); else setMembers((data ?? []) as unknown as Member[]);
    const { data: o } = await supabase.from("organisations").select("principal_owner_id").eq("id", org.id).maybeSingle();
    setPrincipal(o?.principal_owner_id ?? null);
    if (ie) setError((current) => current ?? parseDbError(ie).message);
    setRoles(((r ?? []) as Role[]).filter((role) => role.template_code !== "owner")); setInvites((i ?? []) as Invite[]);
    setLoading(false);
  }, [org, canAnywhere, canManage]);
  useEffect(() => { void load(); }, [load]);
  const invite = async () => {
    if (!org || !email.includes("@") || !fullName.trim() || !roleId) { setError("Enter the staff member's name, email and initial role."); return; }
    setBusy(true); setError(null);
    const { error: e } = await supabase.rpc("create_staff_invitation", { p_org: org.id, p_email: email.trim().toLowerCase(), p_full_name: fullName.trim(), p_role_ids: [roleId], p_branch: branchId || undefined });
    setBusy(false); if (e) { setError(parseDbError(e).message); return; }
    setInviteOpen(false); setEmail(""); setFullName(""); setRoleId(""); setBranchId(""); await load();
    Alert.alert("Invitation recorded", "The invite is stored. The person can sign up with this email and will join when they sign in; email delivery is not configured in the mobile client.");
  };
  const saveAssignments = async () => {
    if (!org || !memberOpen || !assignments.length || assignments.some((a) => !a.role_id)) { setError("Assign at least one role, or suspend this account."); return; }
    setBusy(true); const { error: e } = await supabase.rpc("set_member_roles", { p_org: org.id, p_user: memberOpen.user_id, p_assignments: assignments as never }); setBusy(false);
    if (e) { setError(parseDbError(e).message); return; }
    setMemberOpen(null); await load();
  };
  const setStatus = async (member: Member, active: boolean) => {
    if (!org) return;
    setBusy(true); const { error: e } = await supabase.rpc("set_member_status", { p_org: org.id, p_user: member.user_id, p_status: active ? "active" : "suspended" }); setBusy(false);
    if (e) setError(parseDbError(e).message); else await load();
  };
  const revoke = async (id: string) => { setBusy(true); const { error: e } = await supabase.rpc("revoke_staff_invitation", { p_id: id }); setBusy(false); if (e) setError(parseDbError(e).message); else await load(); };
  return <View style={{ flex: 1, padding: spacing.screen, paddingBottom: 90 }}>
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><View><LabelText style={s.title}>Staff & roles</LabelText><LabelText style={s.small}>Organisation membership and branch-scoped access</LabelText></View>{canManage ? <Button title="Invite" onPress={() => setInviteOpen(true)}/> : null}</View>
    {error ? <Banner text={error} tone="danger"/> : null}<View style={{ flexDirection: "row", justifyContent: "space-between", marginVertical: 10 }}><Text style={s.muted}>{members.length} members</Text>{loading ? <LabelText style={s.small}>Loading…</LabelText> : null}</View>
    <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 12 }}>{members.length ? members.map((member) => <Card key={member.user_id} style={{ paddingVertical: 12 }}><View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}><View style={{ flex: 1 }}><Text style={{ color: colors.fg, fontWeight: "800", fontSize: 15 }}>{member.full_name || member.email}{member.is_owner ? (member.user_id === principal ? " · Original owner" : " · Owner") : ""}{member.user_id === session?.user.id ? " · You" : ""}</Text><Text style={s.small}>{member.email}</Text></View><Pill tone={member.status === "active" ? "success" : "danger"}>{member.status}</Pill></View><Text style={[s.small, { marginTop: 8 }]}>{member.roles.map((a) => `${a.role_name} · ${a.branch_name ?? "all branches"}`).join("\n") || "No roles assigned"}</Text>{canManage && member.user_id !== session?.user.id && !member.is_owner ? <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}><View style={{ flex: 1 }}><Button title="Manage roles" variant="secondary" onPress={() => { setMemberOpen(member); setAssignments(member.roles.map((a) => ({ role_id: a.role_id, branch_id: a.branch_id }))); }}/></View><View style={{ flex: 1 }}><Button title={member.status === "active" ? "Suspend" : "Restore"} variant={member.status === "active" ? "danger" : "primary"} onPress={() => Alert.alert(member.status === "active" ? "Suspend staff access?" : "Restore staff access?", "Their past sales, dispensing and audit records remain.", [{ text: "Cancel", style: "cancel" }, { text: member.status === "active" ? "Suspend" : "Restore", style: member.status === "active" ? "destructive" : "default", onPress: () => void setStatus(member, member.status !== "active") }])}/></View></View> : null}</Card>) : <Card><Empty text={loading ? "Loading staff…" : error ? "Staff could not be loaded." : "No staff records."}/></Card>}
      {canManage && invites.length ? <Card><LabelText style={s.sectionTitle}>Pending invitations</LabelText>{invites.map((invite) => <View key={invite.id} style={s.row}><View style={{ flex: 1 }}><Text style={{ color: colors.fg, fontWeight: "700" }}>{invite.full_name}</Text><Text style={s.small}>{invite.email} · expires {invite.expires_at.slice(0, 10)}</Text></View><Text accessibilityRole="button" onPress={() => Alert.alert("Revoke invitation?", invite.email, [{ text: "Cancel", style: "cancel" }, { text: "Revoke", style: "destructive", onPress: () => void revoke(invite.id) }])} style={{ color: colors.danger, padding: 8 }}>Revoke</Text></View>)}</Card> : null}
    </ScrollView>
    <Modal visible={inviteOpen} transparent animationType="slide" onRequestClose={() => setInviteOpen(false)}><View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.65)" }}><View style={{ maxHeight: "85%", backgroundColor: colors.cardSolid, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, gap: 10 }}><LabelText style={s.title}>Invite staff</LabelText><Input style={s.input} placeholder="Full name" placeholderTextColor={colors.muted} value={fullName} onChangeText={setFullName}/><Input style={s.input} placeholder="Email address" placeholderTextColor={colors.muted} keyboardType="email-address" autoCapitalize="none" value={email} onChangeText={setEmail}/><LabelText style={s.small}>Initial role</LabelText>{roles.map((role) => <Text key={role.id} onPress={() => setRoleId(role.id)} style={{ color: roleId === role.id ? colors.accent : colors.fg, paddingVertical: 8 }}>{roleId === role.id ? "● " : "○ "}{role.name}</Text>)}<LabelText style={s.small}>Branch scope</LabelText><Text onPress={() => setBranchId("")} style={{ color: !branchId ? colors.accent : colors.fg, paddingVertical: 8 }}>{!branchId ? "● " : "○ "}All branches</Text>{branches.map((b) => <Text key={b.id} onPress={() => setBranchId(b.id)} style={{ color: branchId === b.id ? colors.accent : colors.fg, paddingVertical: 8 }}>{branchId === b.id ? "● " : "○ "}{b.name}</Text>)}<Banner text="The mobile app records the invitation. The invitee can join by signing up with this email; an invitation email is not sent from the native client." tone="info"/><Button title="Create invitation" onPress={() => void invite()} loading={busy}/><Button title="Cancel" variant="secondary" onPress={() => setInviteOpen(false)}/></View></View><FloatingError text={error} onClose={() => setError(null)} /></Modal>
    <Modal visible={!!memberOpen} transparent animationType="slide" onRequestClose={() => setMemberOpen(null)}><View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.65)" }}><View style={{ maxHeight: "86%", backgroundColor: colors.cardSolid, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, gap: 10 }}><Text style={s.title}>Roles for {memberOpen?.full_name}</Text><ScrollView>{assignments.map((assignment, index) => <Card key={`${assignment.role_id}-${index}`} style={{ marginBottom: 8 }}><LabelText style={s.small}>Role</LabelText>{roles.map((role) => <Text key={role.id} onPress={() => setAssignments((all) => all.map((x, i) => i === index ? { ...x, role_id: role.id } : x))} style={{ color: assignment.role_id === role.id ? colors.accent : colors.fg, paddingVertical: 7 }}>{assignment.role_id === role.id ? "● " : "○ "}{role.name}</Text>)}<LabelText style={s.small}>Branch</LabelText><Text onPress={() => setAssignments((all) => all.map((x, i) => i === index ? { ...x, branch_id: null } : x))} style={{ color: !assignment.branch_id ? colors.accent : colors.fg, paddingVertical: 7 }}>{!assignment.branch_id ? "● " : "○ "}All branches</Text>{branches.map((b) => <Text key={b.id} onPress={() => setAssignments((all) => all.map((x, i) => i === index ? { ...x, branch_id: b.id } : x))} style={{ color: assignment.branch_id === b.id ? colors.accent : colors.fg, paddingVertical: 7 }}>{assignment.branch_id === b.id ? "● " : "○ "}{b.name}</Text>)}<Text onPress={() => setAssignments((all) => all.filter((_, i) => i !== index))} style={{ color: colors.danger, paddingVertical: 8 }}>Remove role assignment</Text></Card>)}<Button title="Add role assignment" variant="secondary" onPress={() => setAssignments((all) => [...all, { role_id: roles[0]?.id ?? "", branch_id: null }])}/></ScrollView><Button title="Save roles" onPress={() => void saveAssignments()} loading={busy} disabled={!assignments.length || assignments.some((a) => !a.role_id)}/><Button title="Cancel" variant="secondary" onPress={() => setMemberOpen(null)}/></View></View><FloatingError text={error} onClose={() => setError(null)} /></Modal>
  </View>;
}
