import { Redirect, Tabs } from "expo-router";
import { ActivityIndicator, Text, View, type ColorValue } from "react-native";
import { useSession } from "@/lib/session";
import { colors } from "@/lib/theme";

const icon = (glyph: string) => ({ color }: { color: ColorValue }) => <Text style={{ color, fontSize: 18 }}>{glyph}</Text>;

export default function TabsLayout() {
  const { ready, session, org } = useSession();
  if (!ready) return <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><ActivityIndicator color={colors.teal} /></View>;
  if (!session) return <Redirect href="/login" />;
  return (
    <Tabs screenOptions={{ headerStyle: { backgroundColor: colors.navy }, headerTintColor: colors.white, headerTitle: org?.name ?? "PharmAxis", tabBarActiveTintColor: colors.teal, tabBarStyle: { height: 64, paddingBottom: 8 } }}>
      <Tabs.Screen name="index" options={{ title: "Home", tabBarIcon: icon("⌂") }} />
      <Tabs.Screen name="inventory" options={{ title: "Inventory", tabBarIcon: icon("▤") }} />
      <Tabs.Screen name="scan" options={{ title: "Scan", tabBarIcon: icon("⌁") }} />
      <Tabs.Screen name="alerts" options={{ title: "Alerts", tabBarIcon: icon("!") }} />
      <Tabs.Screen name="more" options={{ title: "More", tabBarIcon: icon("≡") }} />
    </Tabs>
  );
}
