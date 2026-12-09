import { useCallback, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { describeDiagnostics, helpModule, supportCategory, type SupportDiagnostics } from "@pharmaxis/core/help-center";
import { supabase } from "@/lib/supabase";
import { useOnline } from "@/lib/network";
import { colors, fmtDateTime, radius } from "@/lib/theme";
import { success } from "@/lib/feedback";
import { Crumbs, StatusPill } from "@/components/help";
import { Icon } from "@/components/icons";
import { Banner, Button, FloatingError } from "@/components/ui";

type Detail = {
  ticket: { id: string; reference: string; subject: string; description: string; trying_to: string | null; expected: string | null; actual: string | null; status: string; category: string; module: string | null; created_at: string; diagnostics: Partial<SupportDiagnostics> };
  messages: { id: string; body: string; from_support: boolean; created_at: string; author_name: string | null }[];
  attachments: { id: string; path: string; file_name: string }[];
  is_reporter: boolean;
};

export default function RequestDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const online = useOnline();
  const [d, setD] = useState<Detail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [showDiag, setShowDiag] = useState(false);
  const load = useCallback(async () => {
    const { data, error: e } = await supabase.rpc("get_support_ticket", { p_ticket: id });
    if (e || !data) setLoadError(online ? "This request could not be opened." : "You are offline. Connect to see this request.");
    else { setLoadError(null); setD(data as unknown as Detail); }
  }, [id, online]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const send = async () => {
    const text = reply.trim();
    if (!text) { setError("Write a message first."); return; }
    setBusy(true);
    const { error: e } = await supabase.rpc("reply_support_ticket", { p_ticket: id, p_body: text.slice(0, 4000) });
    setBusy(false);
    if (e) { setError(`The message could not be sent: ${e.message}`); return; }
    void supabase.functions.invoke("support-notify", { body: { ticket_id: id } }).catch(() => {});
    success(); setReply(""); void load();
  };
  const setStatus = async (status: string) => {
    setBusy(true);
    const { error: e } = await supabase.rpc("set_support_ticket_status", { p_ticket: id, p_status: status });
    setBusy(false);
    if (e) setError(e.message); else void load();
  };
  const openFile = async (path: string) => {
    const { data } = await supabase.storage.from("support-attachments").createSignedUrl(path, 600);
    if (data?.signedUrl) void Linking.openURL(data.signedUrl); else setError("The file could not be opened.");
  };

  if (!d) return <View style={{ flex: 1, padding: 24 }}>{loadError ? <Banner text={loadError} /> : <ActivityIndicator color={colors.accent} />}</View>;
  const t = d.ticket;
  const closed = t.status === "resolved" || t.status === "closed";
  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: t.reference }} />
      <FloatingError text={error} onClose={() => setError(null)} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 56, gap: 14 }} testID="help-request">
        <Crumbs items={[{ label: "Help", href: "/help" }, { label: "My requests", href: "/help/requests" }, { label: t.reference }]} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text selectable style={{ fontFamily: "monospace", color: colors.accent, fontWeight: "800" }}>{t.reference}</Text>
          <StatusPill status={t.status} />
        </View>
        <Text accessibilityRole="header" style={{ color: colors.fg, fontSize: 20, fontWeight: "700" }}>{t.subject}</Text>
        <Text style={{ color: colors.muted, fontSize: 12.5 }}>{[supportCategory(t.category)?.label, helpModule(t.module)?.title, `sent ${fmtDateTime(t.created_at)}`].filter(Boolean).join(" · ")}</Text>
        {t.status === "waiting_on_customer" ? <Banner text="PharmAxis Support is waiting for your reply." /> : null}

        <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, padding: 14, gap: 8 }}>
          <Text style={{ color: colors.fg, lineHeight: 21 }}>{t.description}</Text>
          {[["Trying to", t.trying_to], ["Expected", t.expected], ["Instead", t.actual]].filter(([, v]) => v).map(([k, v]) => (
            <Text key={k} style={{ color: colors.fg, fontSize: 13.5 }}><Text style={{ fontWeight: "700" }}>{k}: </Text>{v}</Text>
          ))}
          {d.attachments.map((a) => (
            <Pressable key={a.id} accessibilityRole="link" onPress={() => void openFile(a.path)} style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 36 }}>
              <Icon name="doc" color={colors.accent} size={16} /><Text style={{ color: colors.accent, fontWeight: "600" }}>{a.file_name}</Text>
            </Pressable>
          ))}
          {Object.keys(t.diagnostics ?? {}).length ? (
            <Pressable onPress={() => setShowDiag(!showDiag)} style={{ minHeight: 32, justifyContent: "center" }}>
              <Text style={{ color: colors.muted, fontSize: 12.5, fontWeight: "600" }}>{showDiag ? "Hide" : "Show"} technical details sent</Text>
            </Pressable>
          ) : null}
          {showDiag ? describeDiagnostics(t.diagnostics).map(([k, v]) => <Text key={k} style={{ color: colors.muted, fontSize: 12 }}>{k}: {v}</Text>) : null}
        </View>

        {d.messages.map((m) => (
          <View key={m.id} style={{ alignSelf: m.from_support ? "flex-start" : "flex-end", maxWidth: "88%", borderRadius: 16, padding: 12, gap: 4,
            backgroundColor: m.from_support ? "#0C3F2D" : colors.accentSoft, borderBottomLeftRadius: m.from_support ? 4 : 16, borderBottomRightRadius: m.from_support ? 16 : 4 }}>
            <Text style={{ color: m.from_support ? "#E9C46A" : colors.onAccentSoft, fontSize: 12, fontWeight: "700" }}>{m.author_name ?? (m.from_support ? "PharmAxis Support" : "You")}</Text>
            <Text style={{ color: m.from_support ? "#FFFDF5" : colors.fg, lineHeight: 20 }}>{m.body}</Text>
            <Text style={{ color: m.from_support ? "#B7D3C4" : colors.muted, fontSize: 11 }}>{fmtDateTime(m.created_at)}</Text>
          </View>
        ))}

        {d.is_reporter && t.status === "closed" ? (
          <Button title="Reopen request" variant="secondary" onPress={() => void setStatus("open")} disabled={busy} />
        ) : null}
        {d.is_reporter && t.status !== "closed" ? (
          <View style={{ gap: 10 }}>
            <TextInput value={reply} onChangeText={setReply} multiline maxLength={4000} placeholder={closed ? "Write a message (a resolved request reopens)" : "Write a message to PharmAxis Support"} placeholderTextColor={colors.muted} testID="request-reply"
              style={{ minHeight: 88, borderWidth: 1, borderColor: colors.outline, borderRadius: radius.sm, padding: 12, backgroundColor: colors.white, fontSize: 15, color: colors.fg, textAlignVertical: "top" }} />
            <Button title="Send message" onPress={() => void send()} loading={busy} disabled={!reply.trim()} />
            {!closed ? <Button title="Close request — problem solved" variant="secondary" onPress={() => void setStatus("closed")} disabled={busy} /> : null}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}
