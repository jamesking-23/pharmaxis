import { useEffect, type ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type TextStyle, type ViewStyle } from "react-native";
import { colors, radius, spacing } from "@/lib/theme";
import { tap } from "@/lib/feedback";
import { noteAppError } from "@/lib/help";
import { LabelText } from "./info";
import { FESTIVE_SET, festivePick, holidayEmptyNote } from "@pharmaxis/core";
import { ArtView } from "./festive-art";
import { useHolidayTheme } from "@/lib/holiday";

export function Screen({ children }: { children: ReactNode }) {
  return <View style={s.screen}>{children}</View>;
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "danger" | "warning" | "success" }) {
  const color = tone === "danger" ? colors.danger : tone === "warning" ? colors.warning : tone === "success" ? colors.success : colors.fg;
  return (
    <Card style={{ flex: 1, minWidth: "46%" }}>
      <LabelText style={s.muted}>{label}</LabelText>
      <Text style={[s.value, { color }]}>{value}</Text>
      {sub ? <Text style={s.small}>{sub}</Text> : null}
    </Card>
  );
}

export function Button({ title, onPress, variant = "primary", disabled, loading }: { title: string; onPress: () => void; variant?: "primary" | "secondary" | "danger"; disabled?: boolean; loading?: boolean }) {
  const bg = variant === "primary" ? colors.accent : variant === "danger" ? "#FFDAD6" : colors.cardSolid;
  const fg = variant === "primary" ? colors.onAccent : variant === "danger" ? colors.danger : colors.fg;
  return (
    <Pressable accessibilityRole="button" onPress={() => { tap(); onPress(); }} disabled={disabled || loading} style={({ pressed }) => [s.button, { backgroundColor: bg, borderColor: variant === "primary" ? colors.accent : variant === "danger" ? "#FFDAD6" : colors.outline, borderWidth: 1, opacity: disabled ? 0.5 : pressed ? 0.82 : 1 }]}>
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[s.buttonText, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function Banner({ text, tone = "warning" }: { text: string; tone?: "warning" | "danger" | "info" }) {
  const bg = tone === "danger" ? "#FFDAD6" : tone === "info" ? colors.accentSoft : "#FFE8C7";
  const fg = tone === "danger" ? "#93000A" : tone === "info" ? colors.onAccentSoft : "#5C3600";
  return <View style={[s.banner, { backgroundColor: bg, borderColor: bg }]}><Text style={{ color: fg, fontSize: 13, lineHeight: 19 }}>{text}</Text></View>;
}

/**
 * An error that floats over the top of the screen, so it is seen wherever the person has
 * scrolled to (e.g. after tapping Save at the bottom of a long form). Tap × to dismiss.
 */
export function FloatingError({ text, onClose }: { text: string | null; onClose: () => void }) {
  // Remembered (redacted) so a problem report can include the messages the person saw.
  useEffect(() => { if (text) noteAppError(text); }, [text]);
  if (!text) return null;
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", top: 8, left: 12, right: 12, zIndex: 20, elevation: 8 }}>
      <View accessibilityRole="alert" accessibilityLiveRegion="assertive"
        style={{ flexDirection: "row", alignItems: "flex-start", gap: 10, backgroundColor: "#FFDAD6", borderRadius: 14, padding: 12, shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 6 }}>
        <Text style={{ flex: 1, color: "#93000A", fontSize: 14, lineHeight: 20, fontWeight: "600" }}>{text}</Text>
        <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Dismiss error">
          <Text style={{ color: "#93000A", fontSize: 20, lineHeight: 20, fontWeight: "700" }}>×</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function Empty({ text }: { text: string }) {
  const holiday = useHolidayTheme();
  if (!holiday.enabled || !holiday.season) return <Text style={[s.muted, { textAlign: "center", padding: 24 }]}>{text}</Text>;
  return (
    <View style={{ alignItems: "center", padding: 24, gap: 4 }}>
      <ArtView name={FESTIVE_SET[holiday.season].empty[festivePick([0, 1, 2, 3], text)]!} width={60} style={{ marginBottom: 6 }} />
      <Text style={[s.muted, { textAlign: "center" }]}>{text}</Text>
      <Text style={{ color: "#8A6A2C", fontSize: 12, fontWeight: "600", textAlign: "center" }}>{holidayEmptyNote(holiday.season)}</Text>
    </View>
  );
}

export function SectionTitle({ children, style }: { children: ReactNode; style?: TextStyle }) {
  return <LabelText style={[s.sectionTitle, style]}>{children}</LabelText>;
}

export function Pill({ children, tone = "success" }: { children: ReactNode; tone?: "success" | "warning" | "danger" | "neutral" }) {
  const color = tone === "warning" ? colors.warning : tone === "danger" ? colors.danger : tone === "neutral" ? colors.muted : colors.success;
  return <View style={[s.pill, { backgroundColor: `${color}1F` }]}><Text style={{ color, fontSize: 11, fontWeight: "700" }}>{children}</Text></View>;
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  card: { backgroundColor: colors.card, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, padding: spacing.lg, elevation: 0 },
  muted: { color: colors.muted, fontSize: 13 },
  small: { color: colors.muted, fontSize: 12, marginTop: spacing.xs },
  value: { fontSize: 22, fontWeight: "600", color: colors.fg, marginTop: spacing.sm, fontVariant: ["tabular-nums"] },
  title: { fontSize: 22, fontWeight: "600", color: colors.fg, letterSpacing: -0.2 },
  sectionTitle: { fontSize: 14, fontWeight: "700", color: colors.fg, letterSpacing: -0.2 },
  button: { minHeight: 48, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.lg },
  buttonText: { fontSize: 15, fontWeight: "600", letterSpacing: 0.1 },
  banner: { padding: spacing.md, borderRadius: radius.md, marginBottom: spacing.md, borderWidth: 1 },
  input: { height: 52, borderWidth: 1, borderColor: colors.outline, borderRadius: radius.sm, paddingHorizontal: spacing.lg, backgroundColor: colors.white, fontSize: 16, color: colors.fg },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.line },
  pill: { minHeight: 26, borderRadius: radius.pill, paddingHorizontal: 10, alignItems: "center", justifyContent: "center" },
});
