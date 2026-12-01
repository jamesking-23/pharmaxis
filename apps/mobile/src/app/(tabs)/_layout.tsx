import { Redirect, Tabs, router } from "expo-router";
import { ActivityIndicator, AppState, Pressable, Text, View, type ColorValue } from "react-native";
import { useEffect, useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/lib/session";
import { colors, radius } from "@/lib/theme";
import { supabase } from "@/lib/supabase";

type IconName = "home" | "pos" | "inventory" | "orders" | "more" | "alerts";

function LineIcon({ name, color }: { name: IconName; color: ColorValue }) {
  const stroke = { borderColor: color, borderWidth: 1.5 } as const;
  if (name === "home") return <View style={{ width: 18, height: 18, alignItems: "center", justifyContent: "flex-end" }}>
    <View style={{ position: "absolute", top: 1, width: 11, height: 11, borderTopWidth: 1.7, borderLeftWidth: 1.7, borderColor: color, transform: [{ rotate: "45deg" }] }} />
    <View style={{ width: 14, height: 9, borderWidth: 1.5, borderTopWidth: 0, borderColor: color, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 }} />
    <View style={{ position: "absolute", bottom: 0, width: 3, height: 5, borderWidth: 1, borderBottomWidth: 0, borderColor: color }} />
  </View>;
  if (name === "pos") return <View style={{ width: 19, height: 18, justifyContent: "center" }}>
    <View style={{ position: "absolute", left: 1, top: 3, width: 4, height: 7, borderTopWidth: 1.6, borderRightWidth: 1.6, borderColor: color, transform: [{ skewY: "18deg" }] }} />
    <View style={{ marginLeft: 5, marginTop: 2, width: 12, height: 8, borderBottomWidth: 1.6, borderLeftWidth: 1.6, borderRightWidth: 1.6, borderColor: color, transform: [{ skewX: "-10deg" }] }} />
    <View style={{ position: "absolute", left: 7, bottom: 0, width: 3, height: 3, borderRadius: 2, backgroundColor: color }} />
    <View style={{ position: "absolute", left: 14, bottom: 0, width: 3, height: 3, borderRadius: 2, backgroundColor: color }} />
  </View>;
  if (name === "inventory") return <View style={{ width: 16, height: 16, borderWidth: 1.5, borderColor: color, borderRadius: 3, alignItems: "center", justifyContent: "center" }}>
    <View style={{ width: 9, height: 6, borderTopWidth: 1.3, borderLeftWidth: 1.3, borderColor: color, transform: [{ rotate: "45deg" }], marginTop: -3 }} />
  </View>;
  if (name === "orders") return <View style={{ width: 13, height: 16, borderRadius: 2, borderWidth: 1.5, borderColor: color, paddingHorizontal: 2, justifyContent: "center", gap: 2 }}>
    <View style={{ height: 1, backgroundColor: color }} /><View style={{ height: 1, backgroundColor: color }} /><View style={{ height: 1, width: 5, backgroundColor: color }} />
  </View>;
  if (name === "alerts") return <View style={{ width: 13, height: 13, borderTopLeftRadius: 8, borderTopRightRadius: 8, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, borderWidth: 1.5, borderBottomWidth: 2, borderColor: color, alignItems: "center", justifyContent: "flex-end" }}>
    <View style={{ position: "absolute", top: -2, width: 3, height: 3, borderRadius: 2, backgroundColor: color }} /><View style={{ position: "absolute", bottom: -4, width: 4, height: 3, borderRadius: 2, backgroundColor: color }} />
  </View>;
  if (name === "more") return <View style={{ width: 18, height: 18, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 3 }}>
    <View style={{ width: 3, height: 3, borderRadius: 2, backgroundColor: color }} /><View style={{ width: 3, height: 3, borderRadius: 2, backgroundColor: color }} /><View style={{ width: 3, height: 3, borderRadius: 2, backgroundColor: color }} />
  </View>;
  return <View style={[{ width: 16, height: 16, borderRadius: 8 }, stroke]} />;
}

const icon = (name: IconName) => ({ color }: { color: ColorValue }) => <LineIcon name={name} color={color} />;

function Header() {
  const insets = useSafeAreaInsets();
  const { branch, branches, setBranch } = useSession();
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(AppState.currentState === "active");
    const subscription = AppState.addEventListener("change", update);
    const channel = supabase.channel("mobile-connectivity").on("system", {}, (event: { status?: string }) => setOnline(event.status !== "error" && event.status !== "closed")).subscribe((status) => setOnline(status === "SUBSCRIBED"));
    return () => { subscription.remove(); void supabase.removeChannel(channel); };
  }, []);
  const branchLabel = branch?.name ?? (branches.length > 1 ? "All branches" : branches[0]?.name ?? "Select branch");
  return (
    <View style={{ backgroundColor: colors.bg, paddingLeft: 18 + insets.left, paddingRight: 18 + insets.right, paddingTop: Math.max(insets.top, 8), paddingBottom: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Current branch: ${branchLabel}. Tap to change branch`} onPress={() => {
          if (branches.length === 1) return;
          const current = branch ? branches.findIndex((b) => b.id === branch.id) : -1;
          setBranch(branches[(current + 1) % branches.length] ?? null);
        }} style={{ minHeight: 40, maxWidth: "58%", borderRadius: radius.pill, paddingHorizontal: 2, justifyContent: "center" }}>
          <Text numberOfLines={1} style={{ color: colors.fg, fontSize: 12, fontWeight: "700" }}>{branchLabel} {branches.length > 1 ? "⌄" : ""}</Text>
        </Pressable>
        <View style={{ flex: 1, alignItems: "center" }}><View style={{ minHeight: 22, paddingHorizontal: 9, borderRadius: radius.pill, backgroundColor: online ? "rgba(61,220,151,0.16)" : "rgba(255,184,74,0.16)", alignItems: "center", justifyContent: "center" }}><Text style={{ color: online ? colors.success : colors.warning, fontSize: 9, fontWeight: "800" }}>• {online ? "Online" : "Offline"}</Text></View></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Open alerts" onPress={() => router.push("/(tabs)/alerts")} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.cardSolid, alignItems: "center", justifyContent: "center" }}>
          <LineIcon name="alerts" color={colors.fg} />
        </Pressable>
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const { ready, session } = useSession();
  if (!ready) return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg }}><ActivityIndicator color={colors.accent} /></View>;
  if (!session) return <Redirect href="/login" />;
  return (
    <Tabs screenOptions={({ route }) => ({
      header: () => <Header />,
      headerStyle: { backgroundColor: colors.bg },
      headerTintColor: colors.fg,
      sceneStyle: { backgroundColor: colors.bg },
      tabBarActiveTintColor: colors.onAccent,
      tabBarInactiveTintColor: colors.muted,
      tabBarStyle: { marginHorizontal: 14, marginTop: 4, marginBottom: 6, height: 52, padding: 4, backgroundColor: "#10201A", borderWidth: 1, borderColor: "rgba(255,255,255,0.13)", borderRadius: radius.pill, elevation: 12 },
      tabBarItemStyle: { borderRadius: radius.pill, marginHorizontal: 2, minWidth: 38 },
      tabBarActiveBackgroundColor: colors.accent,
      tabBarShowLabel: true,
      tabBarLabelPosition: "beside-icon",
      tabBarHideOnKeyboard: true,
      tabBarLabel: ({ focused, color }) => focused ? <Text numberOfLines={1} style={{ color, fontSize: 8, fontWeight: "800" }}>{route.name === "index" ? "Home" : route.name === "pos" ? "POS" : route.name === "inventory" ? "Inventory" : route.name === "orders" ? "Orders" : "More"}</Text> : null,
    })}>
      <Tabs.Screen name="index" options={{ title: "Home", tabBarIcon: icon("home") }} />
      <Tabs.Screen name="pos" options={{ title: "POS", tabBarIcon: icon("pos") }} />
      <Tabs.Screen name="inventory" options={{ title: "Inventory", tabBarIcon: icon("inventory") }} />
      <Tabs.Screen name="orders" options={{ title: "Orders", tabBarIcon: icon("orders") }} />
      <Tabs.Screen name="sales" options={{ href: null }} />
      <Tabs.Screen name="more" options={{ title: "More", tabBarIcon: icon("more") }} />
      <Tabs.Screen name="scan" options={{ href: null }} />
      <Tabs.Screen name="alerts" options={{ href: null }} />
    </Tabs>
  );
}
