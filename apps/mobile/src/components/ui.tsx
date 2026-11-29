import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { colors, radius } from "@/lib/theme";

export function Screen({ children }: { children: ReactNode }) {
  return <View style={{ flex: 1, backgroundColor: colors.cloud }}>{children}</View>;
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "danger" | "warning" | "success" }) {
  const color = tone === "danger" ? colors.danger : tone === "warning" ? colors.warning : tone === "success" ? colors.success : colors.ink;
  return (
    <Card style={{ flex: 1, minWidth: "45%" }}>
      <Text style={s.muted}>{label}</Text>
      <Text style={[s.value, { color }]}>{value}</Text>
      {sub ? <Text style={s.small}>{sub}</Text> : null}
    </Card>
  );
}

export function Button({ title, onPress, variant = "primary", disabled, loading }: { title: string; onPress: () => void; variant?: "primary" | "secondary" | "danger"; disabled?: boolean; loading?: boolean }) {
  const bg = variant === "primary" ? colors.teal : variant === "danger" ? colors.danger : colors.white;
  const fg = variant === "secondary" ? colors.ink : colors.white;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled || loading} style={({ pressed }) => [s.button, { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1, borderWidth: variant === "secondary" ? 1 : 0 }]}>
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[s.buttonText, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function Banner({ text, tone = "warning" }: { text: string; tone?: "warning" | "danger" | "info" }) {
  const bg = tone === "danger" ? "#F9EBEB" : tone === "info" ? "#EAF1F9" : "#FBF3E4";
  const fg = tone === "danger" ? colors.danger : tone === "info" ? "#2F6FB0" : "#A8731C";
  return <View style={[s.banner, { backgroundColor: bg }]}><Text style={{ color: fg, fontSize: 13 }}>{text}</Text></View>;
}

export function Empty({ text }: { text: string }) {
  return <Text style={[s.muted, { textAlign: "center", padding: 24 }]}>{text}</Text>;
}

export const s = StyleSheet.create({
  card: { backgroundColor: colors.white, borderRadius: radius, borderWidth: 1, borderColor: colors.line, padding: 14 },
  muted: { color: colors.muted, fontSize: 13 },
  small: { color: colors.muted, fontSize: 12, marginTop: 2 },
  value: { fontSize: 20, fontWeight: "600", marginTop: 6 },
  title: { fontSize: 16, fontWeight: "600", color: colors.ink },
  button: { height: 48, borderRadius: radius, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, borderColor: colors.line },
  buttonText: { fontSize: 15, fontWeight: "600" },
  banner: { padding: 10, borderRadius: radius, marginBottom: 12 },
  input: { height: 48, borderWidth: 1, borderColor: "#CFD7E0", borderRadius: radius, paddingHorizontal: 12, backgroundColor: colors.white, fontSize: 15, color: colors.ink },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line },
});
