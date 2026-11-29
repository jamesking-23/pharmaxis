import { useCallback, useEffect, useState } from "react";
import { RefreshControl, SectionList, Text, View } from "react-native";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { fetchCached } from "@/lib/cache";
import { Banner, Empty, s } from "@/components/ui";
import { colors } from "@/lib/theme";

type Item = { key: string; title: string; detail: string; tone: "danger" | "warning" | "info" };

export default function Alerts() {
  const { org, branch } = useSession();
  const [sections, setSections] = useState<{ title: string; data: Item[] }[]>([]);
  const [meta, setMeta] = useState<{ live: boolean; fetchedAt: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    if (!org) return;
    setLoading(true);
    try {
      const res = await fetchCached(`alerts:${org.id}:${branch?.id ?? "all"}`, async () => {
        const b = (branch?.id ?? null) as string;
        const [exp, low] = await Promise.all([
          supabase.rpc("report_expiry", { p_org: org.id, p_branch: b, p_days: 30 }),
          supabase.rpc("report_low_stock", { p_org: org.id, p_branch: b }),
        ]);
        if (exp.error) throw exp.error;
        return [
          { title: "Expired and expiring within 30 days", data: (exp.data ?? []).map((r) => ({ key: r.batch_id, title: `${r.product_name} · ${r.batch_number}`, detail: `${r.days_to_expiry <= 0 ? "Expired" : `${r.days_to_expiry} days left`} · ${r.qty_on_hand} on hand · ${r.branch_name}`, tone: r.days_to_expiry <= 0 ? ("danger" as const) : ("warning" as const) })) },
          { title: "Low stock", data: (low.data ?? []).map((r) => ({ key: `${r.product_id}-${r.branch_id}`, title: r.product_name, detail: `${r.qty_sellable} left (reorder at ${r.reorder_level}) · ${r.branch_name}`, tone: "warning" as const })) },
        ];
      });
      setSections(res.value);
      setMeta(res);
    } catch {
      setSections([]);
    }
    setLoading(false);
  }, [org, branch?.id]);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <SectionList
      contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
      sections={sections}
      keyExtractor={(i) => i.key}
      ListHeaderComponent={meta && !meta.live ? <Banner text={`Offline — cached ${new Date(meta.fetchedAt).toLocaleString("en-GB")}`} /> : undefined}
      renderSectionHeader={({ section }) => <Text style={[s.title, { marginTop: 12, marginBottom: 6 }]}>{section.title} ({section.data.length})</Text>}
      renderSectionFooter={({ section }) => (section.data.length === 0 ? <Empty text="Nothing to report" /> : null)}
      renderItem={({ item }) => (
        <View style={[s.row, { backgroundColor: colors.white, paddingHorizontal: 12, borderLeftWidth: 3, borderLeftColor: item.tone === "danger" ? colors.danger : colors.warning }]}>
          <View style={{ flex: 1 }}><Text style={{ fontWeight: "600", color: colors.ink }}>{item.title}</Text><Text style={s.small}>{item.detail}</Text></View>
        </View>
      )}
    />
  );
}
