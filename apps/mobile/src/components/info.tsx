import { useState, type ReactNode } from "react";
import { Modal, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from "react-native";
import { helpFor } from "@pharmaxis/core";
import { colors } from "@/lib/theme";

/**
 * Small superscript "i" beside a feature or input. Tapping it opens a short, plain explanation.
 * Text comes from the shared help list in @pharmaxis/core (the same text the web app shows).
 */
export function InfoTip({ text, title, style }: { text: string; title?: string; style?: StyleProp<ViewStyle> }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`What is ${title ?? "this"}?`} hitSlop={12} onPress={() => setOpen(true)}
        style={[{ width: 15, height: 15, borderRadius: 8, borderWidth: 1.2, borderColor: colors.accent, alignItems: "center", justifyContent: "center", marginLeft: 4, marginTop: -4 }, style]}>
        <Text style={{ color: colors.accent, fontSize: 9, fontWeight: "800", lineHeight: 11 }}>i</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.35)", justifyContent: "center", padding: 28 }} onPress={() => setOpen(false)} accessibilityLabel="Close explanation">
          <View style={{ backgroundColor: colors.white, borderRadius: 20, padding: 20, gap: 10 }}>
            {title ? <Text style={{ fontSize: 17, fontWeight: "700", color: colors.fg }}>{title}</Text> : null}
            <Text style={{ fontSize: 15, lineHeight: 22, color: colors.fg }}>{text}</Text>
            <Text style={{ alignSelf: "flex-end", color: colors.accent, fontWeight: "700", fontSize: 15, paddingTop: 4 }}>Got it</Text>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const clean = (label: string) => label.replace(/\s*\*\s*$/, "").trim();

/** Info icon for a visible label, or nothing when there is no explanation for it. */
export function AutoInfo({ label, style }: { label?: string | null; style?: StyleProp<ViewStyle> }) {
  const text = helpFor(label ?? undefined);
  return text && label ? <InfoTip text={text} title={clean(label)} style={style} /> : null;
}

const flat = (children: ReactNode) => (typeof children === "string" ? children : Array.isArray(children) && children.every((c) => typeof c === "string" || typeof c === "number") ? children.join("") : null);

/** A label or heading that gets an info icon when help exists for its text. */
export function LabelText({ children, style, numberOfLines }: { children: ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number }) {
  const label = flat(children);
  if (!label || !helpFor(label)) return <Text style={style} numberOfLines={numberOfLines}>{children}</Text>;
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", flexShrink: 1 }}>
      <Text style={[style, { flexShrink: 1 }]} numberOfLines={numberOfLines}>{children}</Text>
      <AutoInfo label={label} />
    </View>
  );
}

const LAYOUT = ["flex", "flexGrow", "flexShrink", "flexBasis", "width", "minWidth", "maxWidth", "alignSelf", "margin", "marginTop", "marginBottom", "marginLeft", "marginRight", "marginHorizontal", "marginVertical"] as const;

/** TextInput with an info icon in its top-right corner when help exists for its label or placeholder. */
export function Input(props: TextInputProps) {
  const label = props.accessibilityLabel ?? props.placeholder;
  const text = helpFor(label);
  if (!text) return <TextInput {...props} />;
  const flatStyle = (StyleSheet.flatten(props.style) ?? {}) as Record<string, unknown>;
  const outer: Record<string, unknown> = {};
  const inner: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(flatStyle)) ((LAYOUT as readonly string[]).includes(k) ? outer : inner)[k] = v;
  return (
    <View style={[outer as ViewStyle, { position: "relative" }]}>
      <TextInput {...props} style={[inner as TextStyle, { paddingRight: 28 }]} />
      <View style={{ position: "absolute", top: 4, right: 6 }}>
        <InfoTip text={text} title={clean(label ?? "")} style={{ marginLeft: 0, marginTop: 0 }} />
      </View>
    </View>
  );
}
