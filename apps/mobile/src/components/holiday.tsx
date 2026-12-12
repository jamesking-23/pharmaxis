import { Pressable, Switch, Text, View } from "react-native";
import { FESTIVE_SET, holidayGreeting, holidayPhaseLabel, type HolidaySeason } from "@pharmaxis/core";
import { ArtView } from "./festive-art";
import { useHolidayTheme } from "@/lib/holiday";
import { colors } from "@/lib/theme";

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

/* The chosen designs (web components/festive/samples.ts): Confetti Pop for Christmas and pre-New Year, Nordic Frost for New Year. */
const LOOK: Record<HolidaySeason, { bg: string; border: string; title: string; text: string; iconBg: string; icon: string }> = {
  christmas: { bg: "#FFF8EF", border: "#F3DCC0", title: "#1F2937", text: "#4B5563", iconBg: "#FFF1E0", icon: "#EA580C" },
  prenewyear: { bg: "#FFF8EF", border: "#F3DCC0", title: "#1F2937", text: "#4B5563", iconBg: "#FFF1E0", icon: "#EA580C" },
  newyear: { bg: "#EEF5FB", border: "#BCD6EA", title: "#12324A", text: "#40607A", iconBg: "#FFFFFF", icon: "#2F6F9F" },
};

/** Compact seasonal greeting card for Home. Renders nothing when the theme is off. */
export function HolidayCard({ firstName }: { firstName?: string }) {
  const { season, enabled, setEnabled } = useHolidayTheme();
  if (!enabled || !season) return null;
  const { title, message } = holidayGreeting(season);
  const look = LOOK[season];
  return (
    <View testID="holiday-card" accessibilityLabel="Seasonal greeting" style={{ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: look.bg, borderRadius: 20, borderWidth: 1, borderColor: look.border, paddingVertical: 12, paddingLeft: 14, paddingRight: 4, overflow: "hidden" }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: look.title, fontSize: 16, fontWeight: "700" }}>{title}{firstName ? `, ${firstName}` : ""}</Text>
        <Text style={{ color: look.text, fontSize: 13 }}>{message}</Text>
      </View>
      <ArtView name={FESTIVE_SET[season].scene} width={92} />
      <Pressable accessibilityRole="button" accessibilityLabel="Turn off the festive theme" hitSlop={8} onPress={() => setEnabled(false)} style={{ padding: 8, alignSelf: "flex-start" }}>
        <Text style={{ color: look.text, fontSize: 15 }}>✕</Text>
      </Pressable>
    </View>
  );
}
