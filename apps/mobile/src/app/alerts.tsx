import { useCallback, useEffect, useState } from "react";
import { useStable } from "@/lib/use-stable";
import { ActivityIndicator, RefreshControl, SectionList, Text, View } from "react-native";
import { useSession } from "@/lib/session";
import { fetchCached } from "@/lib/cache";
import { alertsKey, loadAlerts } from "@/lib/loaders";
import { Banner, Button, Empty, s } from "@/components/ui";
import { HolidayToggle } from "@/components/holiday";
import { useAttention } from "@/lib/attention";
import { colors, fmtDateTime } from "@/lib/theme";

type Item = { key: string; title: string; detail: string; tone: "danger" | "warning" | "info" };
type Section = { title: string; data: Item[] };

export default function Alerts() {
  const { org, branch, branches, can } = useSession();
  const att = useAttention();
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
      const res = await fetchCached(alertsKey(org.id, branch?.id ?? null), () => loadAlerts(org.id, branch?.id ?? null));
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
    ListHeaderComponent={<View style={{ gap: 8 }}><HolidayToggle />{att.alerts > 0 ? <Button title={`Clear notifications (${att.alerts})`} variant="secondary" onPress={att.clearAlerts} /> : att.alertsCleared ? <Banner tone="info" text="Notifications cleared. The bell shows them again if a count grows. The list below still shows everything." /> : null}{error ? <Banner text={error} tone={meta && !meta.live ? "info" : "danger"} /> : null}{meta && !meta.live ? <Banner text={`Cached ${fmtDateTime(meta.fetchedAt)}`} tone="info" /> : null}{loading && !meta ? <ActivityIndicator color={colors.accent} /> : null}{error && (!meta || meta.live) ? <Button title="Retry" variant="secondary" onPress={() => void load()} /> : null}</View>}
    renderSectionHeader={({ section }) => <Text style={[s.title, { marginTop: 16, marginBottom: 8 }]}>{section.title} ({section.data.length})</Text>}
    renderSectionFooter={({ section }) => (section.data.length === 0 ? <Empty text="Nothing to report" /> : null)}
    renderItem={({ item }) => <View style={{ backgroundColor: colors.card, padding: 12, borderBottomWidth: 1, borderBottomColor: colors.line, borderLeftWidth: 3, borderLeftColor: item.tone === "danger" ? colors.danger : colors.warning }}><Text style={{ fontWeight: "700", color: colors.fg }}>{item.title}</Text><Text style={s.small}>{item.detail}</Text></View>}
  />;
}
