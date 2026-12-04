import { useCallback, useEffect, useState } from "react";
import { useStable } from "@/lib/use-stable";
import { FlatList, RefreshControl, Text, View } from "react-native";
import { router } from "expo-router";
import { formatMoney } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { fetchCached } from "@/lib/cache";
import { Banner, Button, Card, Empty, Pill, s } from "@/components/ui";
import { colors } from "@/lib/theme";

type Row = { id: string; opened_by: string; session_number: string; status: string; opened_at: string; closed_at: string | null; opening_float: number; expected_cash: number | null; counted_cash: number | null; variance: number | null; opener: { full_name: string } | null };

/** Cash sessions (tills). Opening and closing the till happens on the Sell screen. */
export default function CashTill() {
  const { org, branch, branches, session, can } = useSession();
  const [rows, setRows] = useState<Row[]>([]);
  const [meta, setMeta] = useState<{ live: boolean; fetchedAt: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scope = useStable(branch ? [branch.id] : branches.map((b) => b.id));
  const money = (v: number | null) => (v == null ? "—" : formatMoney(Number(v), org?.currency_code ?? "UGX"));
  const load = useCallback(async () => {
    if (!org || !scope.length) return;
    setLoading(true);
    try {
      const r = await fetchCached(`cash:${org.id}:${branch?.id ?? "all"}`, async () => {
        const { data, error: e } = await supabase.from("cash_sessions").select("id, opened_by, session_number, status, opened_at, closed_at, opening_float, expected_cash, counted_cash, variance, opener:opened_by(full_name)").eq("org_id", org.id).in("branch_id", scope).order("opened_at", { ascending: false }).limit(40);
        if (e) throw e;
        return (data ?? []) as unknown as Row[];
      });
      setRows(r.value); setMeta(r); setError(null);
    } catch {
      setError("Could not load cash sessions. Check your connection.");
    } finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [org, branch?.id, scope.join(",")]);
  useEffect(() => { void load(); }, [load]);
  const mineOpen = rows.find((r) => r.status === "open" && r.opened_by === session?.user.id);
  return (
    <FlatList
      data={rows}
      keyExtractor={(r) => r.id}
      contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} colors={[colors.accent]} />}
      ListHeaderComponent={<View style={{ gap: 10, marginBottom: 4 }}>
        {meta && !meta.live ? <Banner text={`Offline · showing data from ${new Date(meta.fetchedAt).toLocaleString("en-GB")}`} /> : null}
        {error ? <Banner text={error} tone="danger" /> : null}
        {can("cash.manage_session", branch?.id ?? null) ? <Card style={{ backgroundColor: colors.accentSoft, borderColor: colors.accentSoft, gap: 10 }}>
          <Text style={{ color: colors.onAccentSoft, fontSize: 16, fontWeight: "600" }}>{mineOpen ? `Till open · ${mineOpen.session_number}` : "No till open"}</Text>
          <Text style={{ color: colors.onAccentSoft, fontSize: 13 }}>Open or close your till, with the opening float or counted cash, from the Sell screen.</Text>
          <Button title="Go to Sell" onPress={() => router.dismissTo("/(tabs)/pos")} />
        </Card> : null}
        <Text style={s.small}>Signed in as {session?.user.email}. Variances are recorded when a till is closed.</Text>
      </View>}
      ListEmptyComponent={loading ? undefined : <Card><Empty text="No cash sessions yet." /></Card>}
      renderItem={({ item }) => (
        <Card style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ fontFamily: "monospace", color: colors.muted, fontSize: 12 }}>{item.session_number}</Text>
            <Pill tone={item.status === "open" ? "warning" : "success"}>{item.status}</Pill>
          </View>
          <Text style={{ color: colors.fg, fontSize: 15, fontWeight: "600" }}>{item.opener?.full_name ?? "Staff"}</Text>
          <Text style={s.small}>Opened {new Date(item.opened_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}{item.closed_at ? ` · closed ${new Date(item.closed_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : ""}</Text>
          <View style={{ flexDirection: "row", gap: 16, marginTop: 4 }}>
            <View><Text style={s.small}>Float</Text><Text style={{ color: colors.fg, fontWeight: "600" }}>{money(item.opening_float)}</Text></View>
            <View><Text style={s.small}>Expected</Text><Text style={{ color: colors.fg, fontWeight: "600" }}>{money(item.expected_cash)}</Text></View>
            <View><Text style={s.small}>Variance</Text><Text style={{ color: item.variance && Number(item.variance) !== 0 ? colors.danger : colors.fg, fontWeight: "600" }}>{money(item.variance)}</Text></View>
          </View>
        </Card>
      )}
    />
  );
}
