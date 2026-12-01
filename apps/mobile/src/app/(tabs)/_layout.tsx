import { Redirect, Tabs, router } from "expo-router";
import { ActivityIndicator, AppState, Pressable, Text, View, type ColorValue } from "react-native";
import { useEffect, useState } from "react";
import { useSession } from "@/lib/session";
import { colors, radius } from "@/lib/theme";
import { Pill } from "@/components/ui";
import { supabase } from "@/lib/supabase";

const icon = (glyph: string) => ({ color }: { color: ColorValue }) => <Text style={{ color, fontSize: 19, fontWeight: "700" }}>{glyph}</Text>;

function Header({ title }: { title: string }) {
  const { org, branch, branches, setBranch } = useSession();
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(AppState.currentState === "active");
    const subscription = AppState.addEventListener("change", update);
    const channel = supabase.channel("mobile-connectivity").on("system", {}, (event: { status?: string }) => setOnline(event.status !== "error" && event.status !== "closed")).subscribe((status) => setOnline(status === "SUBSCRIBED"));
    return () => { subscription.remove(); void supabase.removeChannel(channel); };
  }, []);
  const branchLabel = branch?.name ?? (branches.length > 1 ? "All branches" : branches[0]?.name ?? "Select branch");
  return (
    <View style={{ backgroundColor: colors.bg, paddingHorizontal: 14, paddingTop: 8, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: colors.line }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Current branch: ${branchLabel}. Tap to change branch`} onPress={() => {
          if (branches.length === 1) return;
          const current = branch ? branches.findIndex((b) => b.id === branch.id) : -1;
          setBranch(branches[(current + 1) % branches.length] ?? null);
        }} style={{ minHeight: 44, maxWidth: "58%", borderRadius: radius.pill, paddingHorizontal: 12, justifyContent: "center", backgroundColor: colors.cardSolid, borderWidth: 1, borderColor: colors.line }}>
          <Text numberOfLines={1} style={{ color: colors.fg, fontSize: 12, fontWeight: "700" }}>{branchLabel} {branches.length > 1 ? "⌄" : ""}</Text>
        </Pressable>
        <View style={{ flex: 1, alignItems: "center" }}><Pill tone={online ? "success" : "warning"}>{online ? "● Online" : "● Offline"}</Pill></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Open alerts" onPress={() => router.push("/(tabs)/alerts")} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.cardSolid, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: colors.fg, fontSize: 18 }}>♧</Text>
        </Pressable>
      </View>
      <Text style={{ color: colors.muted, fontSize: 11, marginTop: 8 }}>{org?.name ?? "PharmAxis"}  ·  {title}</Text>
    </View>
  );
}

export default function TabsLayout() {
  const { ready, session } = useSession();
  if (!ready) return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg }}><ActivityIndicator color={colors.accent} /></View>;
  if (!session) return <Redirect href="/login" />;
  return (
    <Tabs screenOptions={({ route }) => ({
      header: () => <Header title={route.name === "index" ? "Home" : route.name.charAt(0).toUpperCase() + route.name.slice(1)} />,
      headerStyle: { backgroundColor: colors.bg },
      headerTintColor: colors.fg,
      sceneStyle: { backgroundColor: colors.bg },
      tabBarActiveTintColor: colors.onAccent,
      tabBarInactiveTintColor: colors.muted,
      tabBarStyle: { position: "absolute", left: 14, right: 14, bottom: 10, height: 62, paddingTop: 8, paddingBottom: 8, backgroundColor: "#10201A", borderWidth: 1, borderColor: "rgba(255,255,255,0.13)", borderRadius: radius.pill, elevation: 12 },
      tabBarItemStyle: { borderRadius: radius.pill, marginHorizontal: 3 },
      tabBarActiveBackgroundColor: colors.accent,
      tabBarLabelStyle: { fontSize: 10, fontWeight: "700" },
    })}>
      <Tabs.Screen name="index" options={{ title: "Home", tabBarIcon: icon("⌂") }} />
      <Tabs.Screen name="pos" options={{ title: "POS", tabBarIcon: icon("＋") }} />
      <Tabs.Screen name="inventory" options={{ title: "Inventory", tabBarIcon: icon("▤") }} />
      <Tabs.Screen name="orders" options={{ title: "Orders", tabBarIcon: icon("▣") }} />
      <Tabs.Screen name="sales" options={{ href: null }} />
      <Tabs.Screen name="more" options={{ title: "More", tabBarIcon: icon("≡") }} />
      <Tabs.Screen name="scan" options={{ href: null }} />
      <Tabs.Screen name="alerts" options={{ href: null }} />
    </Tabs>
  );
}
