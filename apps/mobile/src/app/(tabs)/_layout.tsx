import { Redirect, Tabs, router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Animated, Pressable, ScrollView, Text, View } from "react-native";
import { Modal } from "@/components/keyboard-modal";
import { useBottomInset } from "@/lib/insets";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/lib/session";
import { AttentionProvider, useAttention } from "@/lib/attention";
import { colors, radius } from "@/lib/theme";
import { useOnline } from "@/lib/network";
import { alertsKey, cashKey, loadAlerts, loadCashSessions, loadStocktakes, stocktakesKey, warm } from "@/lib/loaders";
import { HelpHeaderButton } from "@/components/help";
import { Icon, type IconName } from "@/components/icons";
import { tap } from "@/lib/feedback";

/** The four destinations in the pill navigation; everything else lives under Others. */
const NAV: { name: string; label: string; icon: IconName }[] = [
  { name: "index", label: "Home", icon: "home" },
  { name: "pos", label: "Sell", icon: "cart" },
  { name: "inventory", label: "Inventory", icon: "box" },
  { name: "more", label: "Others", icon: "menu" },
];
const TITLES: Record<string, string> = { index: "Home", pos: "Sell", inventory: "Inventory", more: "Others", orders: "Purchase Orders", sales: "Sales", scan: "Scan", alerts: "Expiry Alerts" };

type TabBarProps = {
  state: { index: number; routes: { key: string; name: string }[] };
  navigation?: { emit?: (e: { type: "tabPress"; target: string; canPreventDefault: true }) => { defaultPrevented: boolean } | undefined };
};
const HREF: Record<string, string> = { index: "/(tabs)", pos: "/(tabs)/pos", inventory: "/(tabs)/inventory", more: "/(tabs)/more" };

const ITEM = 46;

function PillItem({ label, icon, focused, dot, onPress }: { label: string; icon: IconName; focused: boolean; dot: boolean; onPress: () => void }) {
  const p = useRef(new Animated.Value(focused ? 1 : 0)).current;
  const [labelW, setLabelW] = useState(0);
  useEffect(() => {
    Animated.spring(p, { toValue: focused ? 1 : 0, useNativeDriver: false, friction: 9, tension: 90 }).start();
  }, [focused, p]);
  const width = p.interpolate({ inputRange: [0, 1], outputRange: [ITEM, ITEM + labelW + 6] });
  const bg = p.interpolate({ inputRange: [0, 1], outputRange: ["rgba(23,138,94,0)", colors.navActive] });
  return (
    <Pressable onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={label} hitSlop={4}>
      <Animated.View style={{ width, height: ITEM, borderRadius: radius.pill, backgroundColor: bg, flexDirection: "row", alignItems: "center", paddingLeft: 12, overflow: "hidden" }}>
        <View style={{ width: 22, height: 22 }}>
          <Animated.View style={{ position: "absolute", opacity: p.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}><Icon name={icon} color={colors.muted} /></Animated.View>
          <Animated.View style={{ position: "absolute", opacity: p }}><Icon name={icon} color={colors.white} strokeWidth={2.1} /></Animated.View>
          {dot ? <View style={{ position: "absolute", right: -3, top: -2, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.navActive, borderWidth: 1.5, borderColor: focused ? colors.navActive : colors.white }} /> : null}
        </View>
        <Animated.Text numberOfLines={1} style={{ marginLeft: 8, color: colors.white, fontSize: 14, fontWeight: "700", opacity: p, transform: [{ translateX: p.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] }) }] }}>{label}</Animated.Text>
      </Animated.View>
      {/* Measures the label once so the active pill grows to fit icon + text exactly. */}
      <Text onLayout={(e) => setLabelW(Math.ceil(e.nativeEvent.layout.width))} style={{ position: "absolute", opacity: 0, fontSize: 14, fontWeight: "700" }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{label}</Text>
    </Pressable>
  );
}

function PillTabBar({ state, navigation }: TabBarProps) {
  const insets = useSafeAreaInsets();
  const { alerts, approvals } = useAttention();
  const current = state.routes[state.index]?.name;
  // Hidden routes (Purchase Orders, Sales, Scan, Alerts) belong to Others.
  const active = NAV.some((n) => n.name === current) ? current : "index";
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: Math.max(insets.bottom, 10) + 4, alignItems: "center" }}>
      <View accessibilityRole="tablist" style={{ flexDirection: "row", alignItems: "center", gap: 6, padding: 6, borderRadius: radius.pill, backgroundColor: colors.navBg, borderWidth: 1, borderColor: colors.line, elevation: 10, shadowColor: "#0C3F2D", shadowOpacity: 0.16, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } }}>
        {NAV.map((n) => {
          const route = state.routes.find((r) => r.name === n.name);
          if (!route) return null;
          return (
            <PillItem key={n.name} label={n.label} icon={n.icon} focused={active === n.name} dot={n.name === "more" && alerts + approvals > 0}
              onPress={() => {
                tap();
                const ev = navigation?.emit?.({ type: "tabPress", target: route.key, canPreventDefault: true });
                if (!ev?.defaultPrevented) router.navigate(HREF[n.name] as never);
              }} />
          );
        })}
      </View>
    </View>
  );
}

function BranchSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { branch, branches, setBranch, can } = useSession();
  const options = [...(can("dashboard.view") && branches.length > 1 ? [{ id: null as string | null, name: "All branches", code: "" }] : []), ...branches.map((b) => ({ id: b.id as string | null, name: b.name, code: b.code }))];
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent sheetColor={colors.bgRaised}>
      <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.32)" }} onPress={onClose} accessibilityLabel="Close branch list" />
      <View style={{ backgroundColor: colors.bgRaised, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, paddingTop: 10, paddingBottom: 16, paddingHorizontal: 16, maxHeight: "70%" }}>
        <View style={{ alignSelf: "center", width: 32, height: 4, borderRadius: 2, backgroundColor: colors.outline, marginBottom: 14 }} />
        <Text style={{ fontSize: 20, fontWeight: "500", color: colors.fg, marginBottom: 8 }}>Choose branch</Text>
        <ScrollView>
          {options.map((o) => {
            const on = (branch?.id ?? null) === o.id;
            return (
              <Pressable key={o.id ?? "all"} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => { setBranch(branches.find((b) => b.id === o.id) ?? null); onClose(); }}
                style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, borderRadius: 16, backgroundColor: on ? colors.accentSoft : "transparent" }}>
                <Icon name="store" color={on ? colors.onAccentSoft : colors.muted} />
                <Text style={{ flex: 1, fontSize: 16, color: on ? colors.onAccentSoft : colors.fg, fontWeight: on ? "600" : "400" }}>{o.name}</Text>
                {o.code ? <Text style={{ fontFamily: "monospace", color: colors.muted, fontSize: 12 }}>{o.code}</Text> : null}
                {on ? <Icon name="check" color={colors.onAccentSoft} size={20} /> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}

function Header({ routeName }: { routeName: string }) {
  const insets = useSafeAreaInsets();
  const { branch, branches } = useSession();
  const { alerts } = useAttention();
  const online = useOnline();
  const [sheet, setSheet] = useState(false);
  const branchLabel = branch?.name ?? (branches.length > 1 ? "All branches" : branches[0]?.name ?? "Select branch");
  const title = TITLES[routeName] ?? "PharmAxis";
  return (
    <View style={{ backgroundColor: colors.bg, paddingLeft: 16 + insets.left, paddingRight: 16 + insets.right, paddingTop: Math.max(insets.top, 8) + 4, paddingBottom: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${title}. Branch: ${branchLabel}. Tap to change branch`} onPress={() => branches.length > 1 && setSheet(true)} style={{ flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Text numberOfLines={1} style={{ flexShrink: 1, color: colors.fg, fontSize: 20, fontWeight: "600", letterSpacing: -0.2 }}>{title} · {branchLabel}</Text>
          {branches.length > 1 ? <Icon name="down" size={18} color={colors.fg} /> : null}
        </Pressable>
        <HelpHeaderButton tone="soft" />
        <Pressable accessibilityRole="button" accessibilityLabel={alerts ? `Alerts, ${alerts} need attention` : "Alerts"} onPress={() => { tap(); router.push("/alerts"); }} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface2, alignItems: "center", justifyContent: "center" }}>
          <Icon name="bell" color={colors.onAccentSoft} size={21} />
          {alerts > 0 ? <View style={{ position: "absolute", right: -2, bottom: -2, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: colors.danger, borderWidth: 2, borderColor: colors.bg, alignItems: "center", justifyContent: "center" }}><Text style={{ color: colors.white, fontSize: 10, fontWeight: "800" }}>{alerts > 99 ? "99+" : alerts}</Text></View> : null}
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", marginTop: 2 }}>
        <View accessibilityLabel={online ? "Online" : "Offline"} style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 24, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: online ? colors.accentSoft : "#FFDDB3", backgroundColor: online ? "#E3F4EA" : "#FFF1DE" }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: online ? colors.success : colors.warning }} />
          <Text style={{ color: online ? colors.onAccentSoft : colors.warning, fontSize: 11, fontWeight: "700", fontFamily: "monospace" }}>{online ? "Online" : "Offline"}</Text>
        </View>
      </View>
      <BranchSheet open={sheet} onClose={() => setSheet(false)} />
    </View>
  );
}

/** Loads the data behind other screens in the background so they work offline even if never opened. */
function useWarmOfflineData() {
  const { org, branch, branches, can, session } = useSession();
  const online = useOnline();
  const all = branches.map((b) => b.id);
  const scopeKey = (branch ? [branch.id] : all).join(",");
  useEffect(() => {
    if (!online || !org || !session) return;
    const t = setTimeout(() => {
      const scope = scopeKey ? scopeKey.split(",") : [];
      const inv = scope.filter((id) => can("inventory.view", id));
      const b = branch?.id ?? null;
      void (async () => {
        if (inv.length) await warm(alertsKey(org.id, b), () => loadAlerts(org.id, b));
        if (inv.length) await warm(stocktakesKey(org.id, b), () => loadStocktakes(org.id, inv));
        if (scope.length) await warm(cashKey(org.id, b), () => loadCashSessions(org.id, scope));
      })();
    }, 5000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online, org?.id, branch?.id, scopeKey, session?.user.id]);
}

export default function TabsLayout() {
  useWarmOfflineData();
  const { ready, session } = useSession();
  const bottomInset = useBottomInset();
  if (!ready) return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg }}><ActivityIndicator color={colors.accent} /></View>;
  if (!session) return <Redirect href="/login" />;
  return (
    <AttentionProvider>
      <Tabs
        backBehavior="history"
        tabBar={(props) => <PillTabBar {...(props as unknown as TabBarProps)} />}
        screenOptions={({ route }) => ({ lazy: false, header: () => <Header routeName={route.name} />, tabBarHideOnKeyboard: true, sceneStyle: { backgroundColor: colors.bg, paddingBottom: bottomInset } })}>
        <Tabs.Screen name="index" options={{ title: "Home" }} />
        <Tabs.Screen name="pos" options={{ title: "Sell" }} />
        <Tabs.Screen name="inventory" options={{ title: "Inventory" }} />
        <Tabs.Screen name="more" options={{ title: "Others" }} />
      </Tabs>
    </AttentionProvider>
  );
}
