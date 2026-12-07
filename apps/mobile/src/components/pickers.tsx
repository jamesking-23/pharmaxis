import { useState } from "react";
import { Platform, Pressable, ScrollView, Text, View, type ViewStyle } from "react-native";
import { Modal } from "@/components/keyboard-modal";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import DateTimePicker, { DateTimePickerAndroid, type DateTimePickerEvent } from "@react-native-community/datetimepicker";
import { Icon } from "@/components/icons";
import { s } from "@/components/ui";
import { tap } from "@/lib/feedback";
import { LabelText } from "@/components/info";
import { colors, radius, fmtDate } from "@/lib/theme";

export interface Option<T extends string> { value: T; label: string; detail?: string }

/** A single-choice dropdown: a field that opens a sheet listing the options. */
export function Dropdown<T extends string>({ label, value, options, onChange, style }: { label?: string; value: T; options: Option<T>[]; onChange: (v: T) => void; style?: ViewStyle }) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const current = options.find((o) => o.value === value) ?? options[0];
  return (
    <View style={style}>
      {label ? <LabelText style={[s.small, { marginBottom: 4 }]}>{label}</LabelText> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={`${label ?? "Choose"}: ${current?.label ?? ""}. Tap to change`} onPress={() => { tap(); setOpen(true); }}
        style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.outline, backgroundColor: colors.white }}>
        <Text numberOfLines={1} style={{ flex: 1, color: colors.fg, fontSize: 15, fontWeight: "600" }}>{current?.label ?? "Choose"}</Text>
        <Icon name="down" size={18} color={colors.muted} />
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)} statusBarTranslucent>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.32)" }} onPress={() => setOpen(false)} accessibilityLabel="Close list" />
        <View style={{ backgroundColor: colors.bgRaised, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, paddingTop: 10, paddingBottom: insets.bottom + 16, paddingHorizontal: 16, maxHeight: "70%" }}>
          <View style={{ alignSelf: "center", width: 32, height: 4, borderRadius: 2, backgroundColor: colors.outline, marginBottom: 14 }} />
          {label ? <Text style={{ fontSize: 20, fontWeight: "500", color: colors.fg, marginBottom: 8 }}>{label}</Text> : null}
          <ScrollView>
            {options.map((o) => {
              const on = o.value === value;
              return (
                <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => { tap(); onChange(o.value); setOpen(false); }}
                  style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, backgroundColor: on ? colors.accentSoft : "transparent" }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 16, color: on ? colors.onAccentSoft : colors.fg, fontWeight: on ? "600" : "400" }}>{o.label}</Text>
                    {o.detail ? <Text style={[s.small, { marginTop: 2 }]}>{o.detail}</Text> : null}
                  </View>
                  {on ? <Icon name="check" color={colors.onAccentSoft} size={20} /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");
/** Local calendar date as YYYY-MM-DD (no UTC shift). */
export const toIsoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromIsoDate = (v: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};
const displayDate = (v: string) => {
  return fromIsoDate(v) ? fmtDate(v) : "";
};

function PickerField({ label, text, placeholder, icon, onPress, onClear, accessibilityLabel, style }: { label?: string; text: string; placeholder: string; icon: "calendar" | "clock"; onPress: () => void; onClear?: () => void; accessibilityLabel: string; style?: ViewStyle }) {
  return (
    <View style={style}>
      {label ? <LabelText style={[s.small, { marginBottom: 4 }]}>{label}</LabelText> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={`${accessibilityLabel}: ${text || "not set"}. Tap to choose`} onPress={() => { tap(); onPress(); }}
        style={[s.input, { flexDirection: "row", alignItems: "center", gap: 10 }]}>
        <Icon name={icon} size={18} color={colors.muted} />
        <Text style={{ flex: 1, fontSize: 16, color: text ? colors.fg : colors.muted }}>{text || placeholder}</Text>
        {onClear && text ? <Pressable onPress={onClear} hitSlop={10} accessibilityLabel={`Clear ${accessibilityLabel}`}><Icon name="x" size={16} color={colors.muted} /></Pressable> : null}
      </Pressable>
    </View>
  );
}

/** Date chooser: tap opens the system calendar. Value is YYYY-MM-DD or "". */
export function DateField({ label, value, onChange, minimumDate, maximumDate, placeholder = "Tap to choose a date", clearable, accessibilityLabel, style }: {
  label?: string; value: string; onChange: (v: string) => void; minimumDate?: Date; maximumDate?: Date; placeholder?: string; clearable?: boolean; accessibilityLabel?: string; style?: ViewStyle;
}) {
  const [iosOpen, setIosOpen] = useState(false);
  const current = fromIsoDate(value) ?? new Date();
  const handle = (e: DateTimePickerEvent, d?: Date) => { setIosOpen(false); if (e.type === "set" && d) onChange(toIsoDate(d)); };
  const open = () => {
    if (Platform.OS === "android") DateTimePickerAndroid.open({ value: current, mode: "date", minimumDate, maximumDate, onChange: handle });
    else setIosOpen(true);
  };
  return (
    <>
      <PickerField label={label} text={displayDate(value)} placeholder={placeholder} icon="calendar" onPress={open} onClear={clearable ? () => onChange("") : undefined} accessibilityLabel={accessibilityLabel ?? label ?? "Date"} style={style} />
      {iosOpen ? <DateTimePicker value={current} mode="date" minimumDate={minimumDate} maximumDate={maximumDate} onChange={handle} /> : null}
    </>
  );
}

/** Time chooser: tap opens the system clock. Value is HH:MM (24-hour) or "". */
export function TimeField({ label, value, onChange, placeholder = "Tap to choose a time", accessibilityLabel, style }: { label?: string; value: string; onChange: (v: string) => void; placeholder?: string; accessibilityLabel?: string; style?: ViewStyle }) {
  const [iosOpen, setIosOpen] = useState(false);
  const m = /^(\d{1,2}):(\d{2})/.exec(value);
  const current = new Date();
  if (m) current.setHours(Number(m[1]), Number(m[2]), 0, 0);
  const handle = (e: DateTimePickerEvent, d?: Date) => { setIosOpen(false); if (e.type === "set" && d) onChange(`${pad(d.getHours())}:${pad(d.getMinutes())}`); };
  const open = () => {
    if (Platform.OS === "android") DateTimePickerAndroid.open({ value: current, mode: "time", is24Hour: true, onChange: handle });
    else setIosOpen(true);
  };
  return (
    <>
      <PickerField label={label} text={m ? `${pad(Number(m[1]))}:${m[2]}` : ""} placeholder={placeholder} icon="clock" onPress={open} accessibilityLabel={accessibilityLabel ?? label ?? "Time"} style={style} />
      {iosOpen ? <DateTimePicker value={current} mode="time" is24Hour onChange={handle} /> : null}
    </>
  );
}
