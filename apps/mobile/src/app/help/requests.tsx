import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { helpModule, supportCategory } from "@pharmaxis/core/help-center";
import { supabase } from "@/lib/supabase";
import { useOnline } from "@/lib/network";
import { colors, fmtDateTime, radius } from "@/lib/theme";
import { tap } from "@/lib/feedback";
import { Crumbs, StatusPill } from "@/components/help";
import { Icon } from "@/components/icons";
import { Banner, Button } from "@/components/ui";

type TicketRow = { id: string; reference: string; kind: string; category: string; module: string | null; subject: string; status: string; created_at: string; updated_at: string; message_count: number; last_from_support: boolean | null };

export default function MyRequests() {
  const online = useOnline();
  const [rows, setRows] = useState<TicketRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    const { data, error: e } = await supabase.rpc("list_support_tickets", { p_scope: "mine" });
    if (e) setError(online ? "Your requests could not be loaded." : "You are offline. Connect to see your requests.");
    else { setError(null); setRows((data as TicketRow[] | null) ?? []); }
  }, [online]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 12 }} testID="help-requests-list"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} colors={[colors.accent]} />}>
      <Crumbs items={[{ label: "Help", href: "/help" }, { label: "My requests" }]} />
      <Text accessibilityRole="header" style={{ color: colors.fg, fontSize: 22, fontWeight: "700" }}>My requests</Text>
      {error ? <Banner text={error} /> : null}
      {!rows && !error ? <ActivityIndicator color={colors.accent} style={{ marginTop: 24 }} /> : null}
      {rows && !rows.length ? (
        <View style={{ alignItems: "center", gap: 10, padding: 24 }} testID="requests-empty">
          <Icon name="message" color={colors.muted} size={36} />
          <Text style={{ color: colors.fg, fontWeight: "600" }}>No requests yet</Text>
          <Text style={{ color: colors.muted, textAlign: "center", lineHeight: 20 }}>Problems you report and questions you ask appear here with PharmAxis Support’s replies.</Text>
          <Button title="Report a problem" onPress={() => router.push("/help/report")} />
        </View>
      ) : null}
      {rows?.map((t) => (
        <Pressable key={t.id} accessibilityRole="button" onPress={() => { tap(); router.push(`/help/request/${t.id}`); }} testID={`request-${t.reference}`}
          style={({ pressed }) => ({ padding: 14, borderRadius: radius.md, backgroundColor: pressed ? colors.surface2 : colors.white, borderWidth: 1, borderColor: t.status === "waiting_on_customer" ? "#E9C46A" : colors.line, gap: 6 })}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={{ fontFamily: "monospace", color: colors.accent, fontWeight: "700", fontSize: 12.5 }}>{t.reference}</Text>
            <View style={{ flex: 1 }} />
            <StatusPill status={t.status} />
          </View>
          <Text style={{ color: colors.fg, fontWeight: "600", fontSize: 15 }} numberOfLines={2}>{t.subject}</Text>
          <Text style={{ color: colors.muted, fontSize: 12.5 }}>
            {[supportCategory(t.category)?.label, helpModule(t.module)?.title, `updated ${fmtDateTime(t.updated_at)}`].filter(Boolean).join(" · ")}
          </Text>
          {t.last_from_support ? <Text style={{ color: colors.onAccentSoft, fontSize: 12.5, fontWeight: "700" }}>New reply from PharmAxis Support</Text> : null}
        </Pressable>
      ))}
    </ScrollView>
  );
}
