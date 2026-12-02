import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type TextStyle, type ViewStyle } from "react-native";
import { colors, radius, spacing } from "@/lib/theme";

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
      <Text style={s.muted}>{label}</Text>
      <Text style={[s.value, { color }]}>{value}</Text>
      {sub ? <Text style={s.small}>{sub}</Text> : null}
    </Card>
  );
}

export function Button({ title, onPress, variant = "primary", disabled, loading }: { title: string; onPress: () => void; variant?: "primary" | "secondary" | "danger"; disabled?: boolean; loading?: boolean }) {
  const bg = variant === "primary" ? colors.accent : variant === "danger" ? "rgba(255,107,107,0.16)" : colors.cardSolid;
  const fg = variant === "primary" ? colors.onAccent : variant === "danger" ? colors.danger : colors.fg;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled || loading} style={({ pressed }) => [s.button, { backgroundColor: bg, borderColor: variant === "primary" ? colors.accent : colors.line, borderWidth: 1, opacity: disabled ? 0.5 : pressed ? 0.82 : 1 }]}>
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[s.buttonText, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function Banner({ text, tone = "warning" }: { text: string; tone?: "warning" | "danger" | "info" }) {
  const bg = tone === "danger" ? "rgba(255,107,107,0.14)" : tone === "info" ? "rgba(78,227,164,0.10)" : "rgba(255,184,74,0.14)";
  const fg = tone === "danger" ? colors.danger : tone === "info" ? colors.accent : colors.warning;
  return <View style={[s.banner, { backgroundColor: bg, borderColor: `${fg}55` }]}><Text style={{ color: fg, fontSize: 13, lineHeight: 19 }}>{text}</Text></View>;
}

export function Empty({ text }: { text: string }) {
  return <Text style={[s.muted, { textAlign: "center", padding: 24 }]}>{text}</Text>;
}

export function SectionTitle({ children, style }: { children: ReactNode; style?: TextStyle }) {
  return <Text style={[s.sectionTitle, style]}>{children}</Text>;
}

export function Pill({ children, tone = "success" }: { children: ReactNode; tone?: "success" | "warning" | "danger" | "neutral" }) {
  const color = tone === "warning" ? colors.warning : tone === "danger" ? colors.danger : tone === "neutral" ? colors.muted : colors.success;
  return <View style={[s.pill, { backgroundColor: `${color}1F` }]}><Text style={{ color, fontSize: 11, fontWeight: "700" }}>{children}</Text></View>;
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  card: { backgroundColor: colors.card, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, padding: spacing.lg },
  muted: { color: colors.muted, fontSize: 13 },
  small: { color: colors.muted, fontSize: 12, marginTop: spacing.xs },
  value: { fontSize: 21, fontWeight: "800", marginTop: spacing.sm, fontVariant: ["tabular-nums"] },
  title: { fontSize: 22, fontWeight: "800", color: colors.fg, letterSpacing: -0.6 },
  sectionTitle: { fontSize: 14, fontWeight: "700", color: colors.fg, letterSpacing: -0.2 },
  button: { minHeight: 48, borderRadius: radius.md, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.lg },
  buttonText: { fontSize: 14, fontWeight: "700" },
  banner: { padding: spacing.md, borderRadius: radius.md, marginBottom: spacing.md, borderWidth: 1 },
  input: { height: 48, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: spacing.md, backgroundColor: colors.cardSolid, fontSize: 15, color: colors.fg },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.line },
  pill: { minHeight: 26, borderRadius: radius.pill, paddingHorizontal: 10, alignItems: "center", justifyContent: "center" },
});
