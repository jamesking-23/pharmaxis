import { useCallback, useEffect, useState } from "react";
import { useStable } from "@/lib/use-stable";
import { FlatList, RefreshControl, Text, View } from "react-native";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { fetchCached } from "@/lib/cache";
import { Banner, Card, Empty, Pill, s } from "@/components/ui";
import { colors } from "@/lib/theme";

type Row = { id: string; stocktake_number: string; title: string; status: string; started_at: string; branches: { name: string } | null };
const TONE: Record<string, "success" | "warning" | "danger" | "neutral"> = { counting: "warning", submitted: "warning", approved: "success", posted: "success", cancelled: "neutral" };

/** Stocktakes for the selected branch. Counts are entered and posted on the web app. */
export default function Stocktakes() {
  const { org, branch, branches, can } = useSession();
  const [rows, setRows] = useState<Row[]>([]);
  const [meta, setMeta] = useState<{ live: boolean; fetchedAt: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scope = useStable((branch ? [branch.id] : branches.map((b) => b.id)).filter((id) => can("inventory.view", id)));
  const load = useCallback(async () => {
    if (!org || !scope.length) return;
    setLoading(true);
    try {
      const r = await fetchCached(`stocktakes:${org.id}:${branch?.id ?? "all"}`, async () => {
        const { data, error: e } = await supabase.from("stocktakes").select("id, stocktake_number, title, status, started_at, branches(name)").eq("org_id", org.id).in("branch_id", scope).order("started_at", { ascending: false }).limit(50);
        if (e) throw e;
        return (data ?? []) as unknown as Row[];
      });
      setRows(r.value); setMeta(r); setError(null);
    } catch {
      setError("Could not load stocktakes. Check your connection.");
    } finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [org, branch?.id, scope.join(",")]);
  useEffect(() => { void load(); }, [load]);
  return (
    <FlatList
      data={rows}
      keyExtractor={(r) => r.id}
      contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} colors={[colors.accent]} />}
      ListHeaderComponent={<View style={{ gap: 10, marginBottom: 4 }}>
        <Text style={s.small}>Counts are entered, approved and posted on the PharmAxis web app. This list shows progress at a glance.</Text>
        {!scope.length ? <Banner text="Your role does not include inventory in this branch." /> : null}
        {meta && !meta.live ? <Banner text={`Offline · showing data from ${new Date(meta.fetchedAt).toLocaleString("en-GB")}`} /> : null}
        {error ? <Banner text={error} tone="danger" /> : null}
      </View>}
      ListEmptyComponent={loading ? undefined : <Card><Empty text="No stocktakes yet." /></Card>}
      renderItem={({ item }) => (
        <Card style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <Text style={{ fontFamily: "monospace", color: colors.muted, fontSize: 12 }}>{item.stocktake_number}</Text>
            <Pill tone={TONE[item.status] ?? "neutral"}>{item.status}</Pill>
          </View>
          <Text style={{ color: colors.fg, fontSize: 16, fontWeight: "600" }}>{item.title}</Text>
          <Text style={s.small}>{item.branches?.name ?? ""} · started {new Date(item.started_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</Text>
        </Card>
      )}
    />
  );
}
