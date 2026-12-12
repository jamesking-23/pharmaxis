import { Pressable, Switch, Text, View } from "react-native";
import { holidayGreeting, holidayPhaseLabel } from "@pharmaxis/core";
import { useHolidayTheme } from "@/lib/holiday";
import { colors } from "@/lib/theme";

const GOLD = "#E8CF8F";

/** Holiday theme switch for the Notifications (alerts) screen. Shown only during the season. */
export function HolidayToggle() {
  const { season, enabled, setEnabled } = useHolidayTheme();
  if (!season) return null;
  const label = "Festive theme";
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, paddingVertical: 10 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.fg, fontWeight: "700" }}>❄ {label}</Text>
        <Text style={{ color: colors.muted, fontSize: 12.5 }}>{enabled ? `${holidayPhaseLabel(season)} touches are on. Switch off for the standard look.` : "Switched off. Turn on for festive touches."}</Text>
      </View>
      <Switch testID="holiday-toggle" accessibilityLabel={label} value={enabled} onValueChange={setEnabled} trackColor={{ true: colors.accent, false: colors.line }} thumbColor={colors.white} />
    </View>
  );
}

/** Compact seasonal greeting card for Home. Renders nothing when the theme is off. */
export function HolidayCard({ firstName }: { firstName?: string }) {
  const { season, enabled, setEnabled } = useHolidayTheme();
  if (!enabled || !season) return null;
  const { title, message } = holidayGreeting(season);
  return (
    <View testID="holiday-card" accessibilityLabel="Seasonal greeting" style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#12402F", borderRadius: 20, borderWidth: 1, borderColor: "rgba(232,207,143,0.6)", paddingVertical: 12, paddingLeft: 14, paddingRight: 6 }}>
      <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: "rgba(201,168,92,0.22)", alignItems: "center", justifyContent: "center" }}>
        <Text style={{ fontSize: 18 }}>{season === "christmas" ? "🎄" : season === "prenewyear" ? "✨" : "🎆"}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: GOLD, fontSize: 15, fontWeight: "700" }}>{title}{firstName ? `, ${firstName}` : ""}</Text>
        <Text style={{ color: "rgba(255,255,255,0.82)", fontSize: 13 }}>{message}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Turn off the festive theme" hitSlop={8} onPress={() => setEnabled(false)} style={{ padding: 8 }}>
        <Text style={{ color: "rgba(255,255,255,0.7)", fontSize: 16 }}>✕</Text>
      </Pressable>
    </View>
  );
}
