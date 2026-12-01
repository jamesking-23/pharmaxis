import { useCallback, useEffect, useState } from "react";
import { Alert, Image, Pressable, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { parseDbError } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Button, Card, Empty, s } from "@/components/ui";
import { colors } from "@/lib/theme";
import { UpdatesCard } from "@/components/update-ui";

type Pending = { id: string; kind: "adjustment" | "po"; number: string; detail: string; requested_by: string | null };

export default function More() {
  const { org, orgs, setOrg, branches, branch, setBranch, signOut, session, can, canAnywhere } = useSession();
  const [pending, setPending] = useState<Pending[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [me, setMe] = useState<{ name: string; photo: string | null } | null>(null);
  const moduleLinks = [
    { title: "Customers & Rx", detail: "Customers and prescriptions", path: canAnywhere("customers.view") ? "/customers" : "/prescriptions", icon: "♙", visible: canAnywhere("customers.view") || canAnywhere("patients.view") },
    { title: "Suppliers", detail: "Supplier accounts", path: "/suppliers", icon: "⇄", visible: canAnywhere("purchasing.view") },
    { title: "Finance", detail: "Journal and receivables", path: "/finance", icon: "$", visible: canAnywhere("finance.view") },
    { title: "Reports", detail: "Business reports", path: "/reports", icon: "▥", visible: canAnywhere("reports.view") || canAnywhere("finance.view") || canAnywhere("inventory.view") || canAnywhere("inventory.view_costs") },
    { title: "Compliance", detail: "Registers and inspections", path: "/compliance", icon: "⬡", visible: canAnywhere("compliance.view") || canAnywhere("audit.view") },
    { title: "Branches", detail: "Locations and licences", path: "/branches", icon: "⌂", visible: canAnywhere("branches.manage") || branches.some((b) => can("dashboard.view", b.id)) },
    { title: "Staff & roles", detail: "Staff and permissions", path: canAnywhere("staff.view") ? "/staff" : "/roles", icon: "♙", visible: canAnywhere("staff.view") || canAnywhere("roles.manage") },
    { title: "Alerts", detail: "Expiry and low stock", path: "/(tabs)/alerts", icon: "♧", visible: branches.some((b) => can("inventory.view", b.id)) },
    { title: "Settings", detail: "Business rules and devices", path: canAnywhere("settings.manage") ? "/settings" : "/devices", icon: "⚙", visible: canAnywhere("settings.manage") || canAnywhere("devices.manage") },
  ].filter((item) => item.visible);
  const additionalModules = [
    { title: "Prescriptions", path: "/prescriptions", visible: canAnywhere("customers.view") && canAnywhere("patients.view") },
    { title: "Roles", path: "/roles", visible: canAnywhere("staff.view") && canAnywhere("roles.manage") },
    { title: "Devices", path: "/devices", visible: canAnywhere("settings.manage") && canAnywhere("devices.manage") },
  ].filter((item) => item.visible);
  useEffect(() => {
    const uid = session?.user.id;
    if (!uid) return;
    void (async () => {
      const { data } = await supabase.from("profiles").select("full_name, avatar_path").eq("id", uid).maybeSingle();
      let photo: string | null = null;
      if (data?.avatar_path) photo = (await supabase.storage.from("avatars").createSignedUrl(data.avatar_path, 3600)).data?.signedUrl ?? null;
      setMe({ name: data?.full_name || session?.user.email || "", photo });
    })();
  }, [session?.user.id, session?.user.email]);
  const load = useCallback(async () => {
    if (!org) return;
    const scope = branch ? [branch.id] : branches.map((b) => b.id);
    const [adj, po] = await Promise.all([
      canAnywhere("inventory.approve_adjustment") ? supabase.from("stock_adjustments").select("id, adjustment_number, notes, requested_by, stock_adjustment_lines(id)").eq("org_id", org.id).in("branch_id", scope).eq("status", "pending_approval") : Promise.resolve({ data: [] }),
      canAnywhere("purchasing.approve_po") ? supabase.from("purchase_orders").select("id, po_number, created_by, suppliers(name)").eq("org_id", org.id).in("branch_id", scope).eq("status", "pending_approval") : Promise.resolve({ data: [] }),
    ]);
    setPending([
      ...((adj.data ?? []) as { id: string; adjustment_number: string; notes: string | null; requested_by: string; stock_adjustment_lines: unknown[] }[]).map((a) => ({ id: a.id, kind: "adjustment" as const, number: a.adjustment_number, detail: `${a.stock_adjustment_lines.length} line(s)${a.notes ? ` · ${a.notes}` : ""}`, requested_by: a.requested_by })),
      ...((po.data ?? []) as { id: string; po_number: string; created_by: string; suppliers: { name: string } }[]).map((p) => ({ id: p.id, kind: "po" as const, number: p.po_number, detail: p.suppliers.name, requested_by: p.created_by })),
    ]);
  }, [org, branch, branches, canAnywhere]);
  useEffect(() => {
    void load();
  }, [load]);
  const decide = async (p: Pending, approve: boolean) => {
    setBusy(p.id);
    const { error } = p.kind === "adjustment"
      ? await supabase.rpc("decide_stock_adjustment", { p_id: p.id, p_approve: approve, p_notes: "Decided on mobile" })
      : await supabase.rpc("decide_purchase_order", { p_id: p.id, p_approve: approve, p_notes: "Decided on mobile" });
    setBusy(null);
    if (error) Alert.alert("Not completed", parseDbError(error).message);
    await load();
  };
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 112, gap: 12 }}>
      <Text style={[s.title, { fontSize: 20 }]}>More</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {moduleLinks.map((item) => <Pressable key={item.title} accessibilityRole="button" accessibilityLabel={`${item.title}: ${item.detail}`} onPress={() => router.push(item.path as never)} style={{ width: "31%", minHeight: 70, borderRadius: 16, backgroundColor: colors.cardSolid, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center", paddingHorizontal: 4, paddingVertical: 8, gap: 4 }}>
          <Text style={{ color: colors.accent, fontSize: 17, fontWeight: "700" }}>{item.icon}</Text>
          <Text numberOfLines={2} style={{ color: colors.fg, fontSize: 9, lineHeight: 12, fontWeight: "700", textAlign: "center" }}>{item.title}</Text>
        </Pressable>)}
      </View>
      <Text style={[s.small, { marginTop: 0 }]}>Customers, suppliers, finance, branches, permissions and more, one tap from here.</Text>
      {additionalModules.length ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{additionalModules.map((item) => <Pressable key={item.title} accessibilityRole="button" onPress={() => router.push(item.path as never)} style={{ minHeight: 32, justifyContent: "center", paddingHorizontal: 11, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.cardSolid }}><Text style={{ color: colors.accent, fontSize: 10, fontWeight: "700" }}>{item.title}</Text></Pressable>)}</View> : null}
      {me ? (
        <Card style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          {me.photo ? (
            <Image source={{ uri: me.photo }} style={{ width: 48, height: 48, borderRadius: 24 }} accessibilityIgnoresInvertColors />
          ) : (
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.navy, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: colors.white, fontWeight: "700" }}>{me.name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("")}</Text>
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: "700", color: colors.fg }}>{me.name}</Text>
            <Text style={s.small}>{org?.name}</Text>
          </View>
        </Card>
      ) : null}
      <Card>
        <Text style={s.title}>Approvals</Text>
        <Text style={s.small}>Approvals require a connection and are checked on the server.</Text>
        {pending.length === 0 ? <Empty text="Nothing waiting for you" /> : pending.map((p) => (
          <View key={p.id} style={[s.row, { flexDirection: "column", alignItems: "stretch", gap: 8 }]}>
            <Text style={{ fontWeight: "600" }}>{p.kind === "po" ? "Purchase order" : "Stock adjustment"} {p.number}</Text>
            <Text style={s.small}>{p.detail}</Text>
            {p.requested_by === session?.user.id ? <Text style={s.small}>Your own request — another approver must decide.</Text> : (
              <View style={{ flexDirection: "row", gap: 8 }}>
                <View style={{ flex: 1 }}><Button title="Reject" variant="secondary" onPress={() => decide(p, false)} loading={busy === p.id} /></View>
                <View style={{ flex: 1 }}><Button title="Approve" onPress={() => decide(p, true)} loading={busy === p.id} /></View>
              </View>
            )}
          </View>
        ))}
      </Card>
      {canAnywhere("sales.view") ? <Card><Text style={s.title}>Sales</Text><Text style={s.small}>Transactions, receipts and permitted refund workflows.</Text><View style={{ marginTop: 10 }}><Button title="Sales history" onPress={() => router.push("/(tabs)/sales")} /></View></Card> : null}
      <Card>
        <Text style={s.title}>Pharmacy</Text>
        <Text style={s.small}>Each pharmacy's staff, stock and sales are kept separate. Create new pharmacies on the web app.</Text>
        {orgs.map((o) => (
          <Pressable key={o.id} onPress={() => o.id !== org?.id && setOrg(o)} style={s.row} accessibilityRole="radio" accessibilityState={{ checked: o.id === org?.id }}>
            <Text style={{ flex: 1, color: o.id === org?.id ? colors.accent : colors.fg, fontWeight: o.id === org?.id ? "600" : "400" }}>{o.name}</Text>
            {o.id === org?.id ? <Text style={{ color: colors.teal, fontWeight: "700" }}>✓</Text> : null}
          </Pressable>
        ))}
      </Card>
      <Card>
        <Text style={s.title}>Branch</Text>
        {can("dashboard.view") && branches.length > 1 ? (
          <Pressable onPress={() => setBranch(null)} style={s.row}><Text style={{ color: branch ? colors.fg : colors.accent, fontWeight: branch ? "400" : "600" }}>All branches</Text></Pressable>
        ) : null}
        {branches.map((b) => (
          <Pressable key={b.id} onPress={() => setBranch(b)} style={s.row}><Text style={{ color: branch?.id === b.id ? colors.accent : colors.fg, fontWeight: branch?.id === b.id ? "600" : "400" }}>{b.name}</Text><Text style={s.small}>{b.code}</Text></Pressable>
        ))}
      </Card>
      <UpdatesCard />
      <Card>
        <Text style={s.small}>Signed in as {session?.user.email}</Text>
        <View style={{ marginTop: 10 }}><Button title="Sign out" variant="danger" onPress={signOut} /></View>
      </Card>
    </ScrollView>
  );
}
