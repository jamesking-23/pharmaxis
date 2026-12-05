import type { ReactNode } from "react";
import { Text, TextInput, type StyleProp, type TextInputProps, type TextStyle } from "react-native";

// The Android app shows no (i) help icons (the web app keeps them). These stay as thin
// wrappers so every screen keeps one place to change labels and inputs.

/** A label or heading. */
export function LabelText({ children, style, numberOfLines }: { children: ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number }) {
  return <Text style={style} numberOfLines={numberOfLines}>{children}</Text>;
}

/** A text input. */
export function Input(props: TextInputProps) {
  return <TextInput {...props} />;
}
