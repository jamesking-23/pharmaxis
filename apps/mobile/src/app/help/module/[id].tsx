import { ScrollView, Text, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import type { Permission } from "@pharmaxis/core";
import { HELP_FAQS, HELP_ISSUES, HELP_TOURS, MODULE_INTROS, helpModule } from "@pharmaxis/core/help-center";
import { useSession } from "@/lib/session";
import { colors } from "@/lib/theme";
import { MODULE_ICONS, useHelpArticles, useHelpIndex } from "@/lib/help";
import { useTour } from "@/lib/tour";
import { ArticleRow, Crumbs, HelpRow, HelpSearch, HelpSection, RichText } from "@/components/help";
import { Icon } from "@/components/icons";
import { Button, Empty } from "@/components/ui";

export default function HelpModuleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const m = helpModule(id);
  const articles = useHelpArticles();
  const index = useHelpIndex(articles);
  const { canAnywhere } = useSession();
  const { start } = useTour();
  if (!m) return (
    <View style={{ flex: 1, padding: 24, gap: 12 }}>
      <Empty text="This help topic doesn’t exist. It may have been renamed." />
      <Button title="Go to Help" onPress={() => router.replace("/help")} />
    </View>
  );
  const list = articles.filter((a) => a.module === m.id);
  const tours = HELP_TOURS.filter((t) => t.platform === "android" && t.module === m.id && (!t.needs || t.needs.some((p) => canAnywhere(p as Permission))));
  const issues = HELP_ISSUES.filter((i) => i.module === m.id);
  const faqs = HELP_FAQS.filter((f) => f.module === m.id);
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 20 }} testID="help-module">
      <Stack.Screen options={{ title: m.title }} />
      <View style={{ gap: 10 }}>
        <Crumbs items={[{ label: "Help", href: "/help" }, { label: m.title }]} />
        <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
          <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: "#0C3F2D", alignItems: "center", justifyContent: "center" }}>
            <Icon name={MODULE_ICONS[m.icon] ?? "doc"} color="#E9C46A" size={24} />
          </View>
          <Text accessibilityRole="header" style={{ flex: 1, color: colors.fg, fontSize: 22, fontWeight: "700" }}>{m.title}</Text>
        </View>
        <RichText text={MODULE_INTROS[m.id] || m.description} articles={articles} style={{ color: colors.muted, fontSize: 14, lineHeight: 21 }} />
      </View>
      <HelpSearch index={index} module={m.id} />
      {tours.length ? (
        <HelpSection title="Show me how">
          {tours.map((t) => <HelpRow key={t.id} icon="play" title={t.title} sub={`${t.steps.length} steps · never saves or sells anything`} onPress={() => start(t.id)} testID={`tour-${t.id}`} />)}
        </HelpSection>
      ) : null}
      <HelpSection title={`Articles (${list.length})`}>
        {list.length ? list.map((a) => <ArticleRow key={a.slug} a={a} />) : <Empty text="No articles in this topic yet." />}
      </HelpSection>
      {issues.length || faqs.length ? (
        <HelpSection title="Problems & questions">
          {issues.map((i) => <HelpRow key={i.id} icon="wrench" title={i.problem} onPress={() => router.push(`/help/troubleshooting?open=${encodeURIComponent(`issue:${i.id}`)}`)} />)}
          {faqs.map((f) => <HelpRow key={f.id} icon="help" title={f.question} onPress={() => router.push(`/help/troubleshooting?open=${encodeURIComponent(`faq:${f.id}`)}`)} />)}
        </HelpSection>
      ) : null}
      <HelpRow icon="alert" title="Still stuck?" sub="Report a problem to PharmAxis Support" onPress={() => router.push(`/help/report?module=${m.id}`)} />
    </ScrollView>
  );
}
