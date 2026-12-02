import { useCallback, useEffect, useState } from "react";
import { useStable } from "@/lib/use-stable";
import { ActivityIndicator, RefreshControl, SectionList, Text, View } from "react-native";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { fetchCached } from "@/lib/cache";
import { Banner, Button, Empty, s } from "@/components/ui";
import { colors } from "@/lib/theme";

type Item = { key: string; title: string; detail: string; tone: "danger" | "warning" | "info" };
type Section = { title: string; data: Item[] };

export default function Alerts() {
  const { org, branch, branches, can } = useSession();
  const [sections, setSections] = useState<Section[]>([]);
  const [meta, setMeta] = useState<{ live: boolean; fetchedAt: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scope = useStable((branch ? [branch.id] : branches.map((b) => b.id)).filter((id) => can("inventory.view", id)));
  const load = useCallback(async () => {
    if (!org) return;
    if (!scope.length) { setError("Your role does not have inventory access in this branch."); setSections([]); return; }
    setLoading(true); setError(null);
    try {
      const res = await fetchCached(`alerts:${org.id}:${branch?.id ?? "all"}`, async () => {
        const b = (branch?.id ?? null) as string;
        const [exp, low] = await Promise.all([
          supabase.rpc("report_expiry", { p_org: org.id, p_branch: b, p_days: 30 }),
          supabase.rpc("report_low_stock", { p_org: org.id, p_branch: b }),
        ]);
        if (exp.error) throw exp.error;
        if (low.error) throw low.error;
        return [
          { title: "Expired and expiring within 30 days", data: (exp.data ?? []).map((r) => ({ key: r.batch_id, title: `${r.product_name} · ${r.batch_number}`, detail: `${r.days_to_expiry <= 0 ? "Expired" : `${r.days_to_expiry} days left`} · ${r.qty_on_hand} on hand · ${r.branch_name}`, tone: r.days_to_expiry <= 0 ? ("danger" as const) : ("warning" as const) })) },
          { title: "Low stock", data: (low.data ?? []).map((r) => ({ key: `${r.product_id}-${r.branch_id}`, title: r.product_name, detail: `${r.qty_sellable} left (reorder at ${r.reorder_level}) · ${r.branch_name}`, tone: "warning" as const })) },
        ];
      });
      setSections(res.value); setMeta(res);
      if (!res.live) setError("Live alerts are unavailable. Showing the last cached report.");
    } catch {
      setError("Alerts could not be refreshed. Check your connection and try again.");
    }
    setLoading(false);
  }, [org, branch?.id, scope.join(":"), can]);
  useEffect(() => { void load(); }, [load]);
  return <SectionList
    style={{ backgroundColor: colors.bg }}
    contentContainerStyle={{ padding: 16, paddingBottom: 94, flexGrow: 1 }}
    refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.accent} />}
    sections={sections}
    keyExtractor={(i) => i.key}
    ListHeaderComponent={<View style={{ gap: 8 }}>{error ? <Banner text={error} tone={meta && !meta.live ? "info" : "danger"} /> : null}{meta && !meta.live ? <Banner text={`Cached ${new Date(meta.fetchedAt).toLocaleString("en-GB")}`} tone="info" /> : null}{loading && !meta ? <ActivityIndicator color={colors.accent} /> : null}{error && (!meta || meta.live) ? <Button title="Retry" variant="secondary" onPress={() => void load()} /> : null}</View>}
    renderSectionHeader={({ section }) => <Text style={[s.title, { marginTop: 16, marginBottom: 8 }]}>{section.title} ({section.data.length})</Text>}
    renderSectionFooter={({ section }) => (section.data.length === 0 ? <Empty text="Nothing to report" /> : null)}
    renderItem={({ item }) => <View style={{ backgroundColor: colors.card, padding: 12, borderBottomWidth: 1, borderBottomColor: colors.line, borderLeftWidth: 3, borderLeftColor: item.tone === "danger" ? colors.danger : colors.warning }}><Text style={{ fontWeight: "700", color: colors.fg }}>{item.title}</Text><Text style={s.small}>{item.detail}</Text></View>}
  />;
}
