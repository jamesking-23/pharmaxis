import { useEffect, useState } from "react";
import { Image, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { useAttention } from "@/lib/attention";
import { Button, Card, s } from "@/components/ui";
import { Icon, type IconName } from "@/components/icons";
import { colors, radius } from "@/lib/theme";
import { UpdatesCard } from "@/components/update-ui";
import { AutoInfo, LabelText } from "@/components/info";

type Tile = { title: string; icon: IconName; path: string; badge?: number; visible: boolean };

export default function Others() {
  const { org, orgs, setOrg, branches, signOut, session, can, canAnywhere } = useSession();
  const att = useAttention();
  const { width } = useWindowDimensions();
  const tile = Math.floor((width - 32 - 20) / 3);
  const [me, setMe] = useState<{ name: string; photo: string | null } | null>(null);
  const inventoryAnywhere = branches.some((b) => can("inventory.view", b.id));
  const tiles: Tile[] = [
    { title: "Purchase Orders", icon: "truck", path: "/orders", badge: att.purchaseOrders, visible: canAnywhere("purchasing.view") },
    { title: "Suppliers", icon: "factory", path: "/suppliers", visible: canAnywhere("purchasing.view") || canAnywhere("suppliers.manage") },
    { title: "Stocktake", icon: "clipboard", path: "/stocktakes", visible: inventoryAnywhere || canAnywhere("inventory.stocktake") },
    { title: "Expiry Alerts", icon: "bell", path: "/alerts", badge: att.alerts, visible: inventoryAnywhere },
    { title: "Sales Reports", icon: "chart", path: "/reports", visible: canAnywhere("reports.view") || canAnywhere("finance.view") },
    { title: "Approvals", icon: "checkCircle", path: "/approvals", badge: att.approvals, visible: canAnywhere("inventory.approve_adjustment") || canAnywhere("purchasing.approve_po") },
    { title: "Customers & Rx", icon: "users", path: canAnywhere("customers.view") ? "/customers" : "/prescriptions", visible: canAnywhere("customers.view") || canAnywhere("patients.view") },
    { title: "Cash & Till", icon: "wallet", path: "/cash", visible: canAnywhere("cash.manage_session") || canAnywhere("cash.view_all_sessions") || canAnywhere("sales.view") },
    { title: "Settings", icon: "settings", path: canAnywhere("settings.manage") ? "/settings" : "/devices", visible: canAnywhere("settings.manage") || canAnywhere("devices.manage") },
  ];
  const more = [
    { title: "Sales history", icon: "receipt" as IconName, path: "/sales", visible: canAnywhere("sales.view") },
    { title: "Finance", icon: "cash" as IconName, path: "/finance", visible: canAnywhere("finance.view") },
    { title: "Receivables", icon: "doc" as IconName, path: "/receivables", visible: canAnywhere("finance.view") || canAnywhere("customers.view") },
    { title: "Prescriptions", icon: "pill" as IconName, path: "/prescriptions", visible: canAnywhere("customers.view") && canAnywhere("patients.view") },
    { title: "Compliance", icon: "shield" as IconName, path: "/compliance", visible: canAnywhere("compliance.view") || canAnywhere("audit.view") },
    { title: "Branches", icon: "store" as IconName, path: "/branches", visible: canAnywhere("branches.manage") || branches.some((b) => can("dashboard.view", b.id)) },
    { title: "Staff", icon: "user" as IconName, path: "/staff", visible: canAnywhere("staff.view") },
    { title: "Roles", icon: "key" as IconName, path: "/roles", visible: canAnywhere("roles.manage") },
    { title: "Devices", icon: "phone" as IconName, path: "/devices", visible: canAnywhere("devices.manage") },
  ].filter((m) => m.visible);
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
  const visible = tiles.filter((t) => t.visible);
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 120, gap: 14 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }} testID="others-grid">
        {visible.map((t) => (
          <Pressable key={t.title} accessibilityRole="button" accessibilityLabel={t.badge ? `${t.title}, ${t.badge} waiting` : t.title} onPress={() => router.push(t.path as never)}
            style={({ pressed }) => ({ width: tile, height: tile, borderRadius: 18, backgroundColor: pressed ? "#DDF3E6" : colors.surface2, borderWidth: 1.5, borderColor: pressed ? "#A6DDBE" : colors.surface2, alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 6 })}>
            <Icon name={t.icon} color={colors.onAccentSoft} size={24} />
            <Text numberOfLines={2} style={{ color: colors.onAccentSoft, fontSize: 12.5, fontWeight: "600", textAlign: "center" }}>{t.title}</Text>
            <View style={{ position: "absolute", top: 7, left: 7 }}><AutoInfo label={t.title} style={{ marginLeft: 0, marginTop: 0 }} /></View>
            {t.badge ? <View style={{ position: "absolute", top: 8, right: 8, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: colors.onAccentSoft, alignItems: "center", justifyContent: "center" }}><Text style={{ color: colors.white, fontSize: 11, fontWeight: "800" }}>{t.badge > 99 ? "99+" : t.badge}</Text></View> : null}
          </Pressable>
        ))}
      </View>
      <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>Purchase orders, suppliers, stocktake, reports and branch settings, one tap from the main nav.</Text>

      {more.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {more.map((m) => (
            <Pressable key={m.title} accessibilityRole="button" onPress={() => router.push(m.path as never)} style={{ height: 36, flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 10, paddingRight: 14, borderRadius: 8, borderWidth: 1, borderColor: colors.outline }}>
              <Icon name={m.icon} color={colors.accent} size={17} />
              <Text style={{ color: colors.fg, fontSize: 13, fontWeight: "600" }}>{m.title}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {me ? (
        <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface2, borderColor: colors.surface2 }}>
          {me.photo ? <Image source={{ uri: me.photo }} style={{ width: 48, height: 48, borderRadius: 24 }} accessibilityIgnoresInvertColors /> : (
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: colors.white, fontWeight: "700" }}>{me.name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("")}</Text>
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: "600", color: colors.fg, fontSize: 16 }}>{me.name}</Text>
            <Text style={s.small}>{session?.user.email}</Text>
          </View>
        </Card>
      ) : null}

      {orgs.length > 1 ? (
        <Card>
          <LabelText style={[s.sectionTitle, { fontSize: 16 }]}>Pharmacy</LabelText>
          <LabelText style={s.small}>Each pharmacy's staff, stock and sales are kept separate.</LabelText>
          {orgs.map((o) => (
            <Pressable key={o.id} onPress={() => o.id !== org?.id && setOrg(o)} style={[s.row, { minHeight: 52 }]} accessibilityRole="radio" accessibilityState={{ checked: o.id === org?.id }}>
              <Text style={{ flex: 1, color: o.id === org?.id ? colors.accent : colors.fg, fontWeight: o.id === org?.id ? "600" : "400", fontSize: 15 }}>{o.name}</Text>
              {o.id === org?.id ? <Icon name="check" color={colors.accent} size={20} /> : null}
            </Pressable>
          ))}
        </Card>
      ) : null}

      <UpdatesCard />
      <View style={{ borderRadius: radius.card }}>
        <Button title="Sign out" variant="danger" onPress={signOut} />
      </View>
    </ScrollView>
  );
}
