import { useCallback, useEffect, useState } from "react";
import { Linking, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import type { Permission } from "@pharmaxis/core";
import { HELP_FAQS, HELP_MODULES, HELP_TOURS, MANUAL_VERSION, articleForSection, helpModuleForRoute } from "@pharmaxis/core/help-center";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { useOnline } from "@/lib/network";
import { colors, radius } from "@/lib/theme";
import { tap } from "@/lib/feedback";
import { currentVersion } from "@/lib/updates";
import { MANUAL_PDF_URL, MODULE_ICONS, recentArticles, supportChannels, useHelpArticles, useHelpIndex } from "@/lib/help";
import { useTour } from "@/lib/tour";
import { ArticleRow, HelpRow, HelpSearch, HelpSection, RichText } from "@/components/help";
import { Icon, type IconName } from "@/components/icons";
import { Banner } from "@/components/ui";

const GOLD = "#B8860B";
/** Common tasks, by manual section (the Android chapter first). */
const COMMON = ["13.4", "13.5", "9.8", "6.7", "7.5", "5.3"];
const GROUPS = [
  { id: "operations", title: "Daily operations" },
  { id: "management", title: "Managing the business" },
  { id: "basics", title: "Getting started" },
  { id: "platform", title: "App, offline & account" },
] as const;

export default function HelpHome() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const { canAnywhere } = useSession();
  const online = useOnline();
  const { width } = useWindowDimensions();
  const articles = useHelpArticles();
  const index = useHelpIndex(articles);
  const { start } = useTour();
  const [recent, setRecent] = useState<string[]>([]);
  const [openCount, setOpenCount] = useState<number | null>(null);
  const [faq, setFaq] = useState<string | null>(null);
  const here = helpModuleForRoute(from, "android");
  const context = here && here.id !== "support" ? here : undefined;
  const tours = HELP_TOURS.filter((t) => t.platform === "android");
  const allowed = (needs?: string[]) => !needs || needs.some((p) => canAnywhere(p as Permission));
  const common = COMMON.map((n) => articleForSection(n, articles)).filter((a): a is NonNullable<typeof a> => !!a);
  const channels = supportChannels();
  const tile = Math.floor((width - 32 - 10) / 2);

  useFocusEffect(useCallback(() => { void recentArticles().then(setRecent); }, []));
  useEffect(() => {
    if (!online) return;
    void supabase.rpc("list_support_tickets", { p_scope: "mine", p_status: "active" }).then(({ data }) => setOpenCount(Array.isArray(data) ? data.length : 0));
  }, [online]);

  const recentList = recent.map((s) => articles.find((a) => a.slug === s)).filter((a): a is NonNullable<typeof a> => !!a).slice(0, 4);

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 48 }} testID="help-home">
      <View style={{ backgroundColor: "#0C3F2D", paddingHorizontal: 16, paddingTop: 18, paddingBottom: 20, gap: 12, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 }}>
        <Text accessibilityRole="header" style={{ color: "#FFFDF5", fontSize: 24, fontWeight: "700", letterSpacing: -0.3 }}>How can we help?</Text>
        <Text style={{ color: "#D7E9DF", fontSize: 13.5, lineHeight: 19 }}>Search the PharmAxis guides, troubleshooting, error messages and the user manual.</Text>
        <HelpSearch index={index} onDark />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          <Chip icon="alert" label="Report a problem" gold onPress={() => router.push(`/help/report${from ? `?from=${encodeURIComponent(from)}` : ""}` as never)} testID="help-report" />
          <Chip icon="message" label={openCount ? `My requests · ${openCount} open` : "My requests"} onPress={() => router.push("/help/requests")} testID="help-requests" />
          <Chip icon="wrench" label="Troubleshooting" onPress={() => router.push("/help/troubleshooting")} testID="help-troubleshooting" />
        </ScrollView>
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 16, gap: 22 }}>
        {!online ? <Banner tone="info" text="You are offline. Help articles still work; pictures, reports and your requests need a connection." /> : null}

        {context ? (
          <HelpSection title={`Help for this screen · ${context.title}`}>
            {articles.filter((a) => a.module === context.id).slice(0, 4).map((a) => <ArticleRow key={a.slug} a={a} />)}
            {tours.filter((t) => t.module === context.id && allowed(t.needs)).map((t) => (
              <HelpRow key={t.id} icon="play" title={`Show me: ${t.title}`} sub={`${t.steps.length} steps · never saves or sells anything`} onPress={() => start(t.id)} testID={`tour-${t.id}`} />
            ))}
            <Pressable onPress={() => router.push(`/help/module/${context.id}`)} style={{ minHeight: 40, justifyContent: "center" }}>
              <Text style={{ color: colors.accent, fontWeight: "700" }}>Everything about {context.title} →</Text>
            </Pressable>
          </HelpSection>
        ) : null}

        {recentList.length ? (
          <HelpSection title="Recently viewed">{recentList.map((a) => <ArticleRow key={a.slug} a={a} />)}</HelpSection>
        ) : null}

        <HelpSection title="Show me how">
          <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: -4 }}>Guides open the real screen and explain it step by step. They never save, sell or post anything.</Text>
          {tours.map((t) => allowed(t.needs)
            ? <HelpRow key={t.id} icon="play" title={t.title} sub={`${t.steps.length} steps`} onPress={() => start(t.id)} testID={`tour-${t.id}`} />
            : <HelpRow key={t.id} icon="doc" title={t.title} sub="Your role doesn’t include this task — read the guide instead." onPress={() => { const a = articleForSection(t.article, articles); if (a) router.push(`/help/article/${a.slug}`); }} />)}
        </HelpSection>

        <HelpSection title="Common tasks">{common.map((a) => <ArticleRow key={a.slug} a={a} />)}</HelpSection>

        <HelpSection title="Browse by module">
          {GROUPS.map((g) => (
            <View key={g.id} style={{ gap: 8 }}>
              <Text style={{ color: GOLD, fontSize: 11.5, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.6 }}>{g.title}</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                {HELP_MODULES.filter((m) => m.group === g.id).map((m) => (
                  <Pressable key={m.id} accessibilityRole="button" accessibilityLabel={`${m.title}. ${m.description}`} testID={`module-${m.id}`}
                    onPress={() => { tap(); router.push(`/help/module/${m.id}`); }}
                    style={({ pressed }) => ({ width: tile, minHeight: 112, padding: 12, borderRadius: 18, gap: 8, backgroundColor: pressed ? colors.surface2 : colors.white, borderWidth: 1, borderColor: pressed ? GOLD : colors.line })}>
                    <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" }}>
                      <Icon name={MODULE_ICONS[m.icon] ?? "doc"} color={colors.onAccentSoft} size={19} />
                    </View>
                    <Text style={{ color: colors.fg, fontWeight: "700", fontSize: 14 }} numberOfLines={2}>{m.title}</Text>
                    <Text style={{ color: colors.muted, fontSize: 11.5 }}>{articles.filter((a) => a.module === m.id).length} articles</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
        </HelpSection>

        <HelpSection title="Frequently asked questions">
          <View style={{ borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, overflow: "hidden" }}>
            {HELP_FAQS.map((f, i) => (
              <Pressable key={f.id} accessibilityRole="button" accessibilityState={{ expanded: faq === f.id }} onPress={() => setFaq(faq === f.id ? null : f.id)}
                style={{ padding: 14, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line, gap: 6 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={{ flex: 1, color: colors.fg, fontWeight: "600", fontSize: 14.5 }}>{f.question}</Text>
                  <Icon name={faq === f.id ? "up" : "down"} color={GOLD} size={18} />
                </View>
                {faq === f.id ? <RichText text={f.answer} articles={articles} style={{ fontSize: 14, lineHeight: 21 }} /> : null}
              </Pressable>
            ))}
          </View>
        </HelpSection>

        <View style={{ borderRadius: radius.card, backgroundColor: "#FBF4E2", borderWidth: 1, borderColor: "#EAD9A8", padding: 16, gap: 6 }}>
          <Icon name="book" color="#6B4E00" size={22} />
          <Text style={{ color: colors.fg, fontWeight: "700", fontSize: 15 }}>PharmAxis User Manual</Text>
          <Text style={{ color: "#4A3B12", fontSize: 13.5, lineHeight: 20 }}>Every article here is a section of the User Manual v{MANUAL_VERSION}, kept in step with this release (app {currentVersion}). Search above covers the whole manual.</Text>
          <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(MANUAL_PDF_URL)} style={{ minHeight: 40, flexDirection: "row", alignItems: "center", gap: 6 }} testID="help-manual">
            <Text style={{ color: colors.accent, fontWeight: "700" }}>Open the manual (PDF)</Text>
            <Icon name="external" color={colors.accent} size={15} />
          </Pressable>
        </View>

        <HelpSection title="Contact PharmAxis Support">
          <HelpRow icon="message" title="Send a request in the app" sub="Get a reference number and replies under My requests." onPress={() => router.push("/help/report?kind=question")} />
          {channels.email ? <HelpRow icon="mail" title={channels.email} sub="Email support" onPress={() => void Linking.openURL(`mailto:${channels.email}`)} /> : null}
          {channels.whatsapp ? <HelpRow icon="phone" title={`+${channels.whatsapp}`} sub="WhatsApp support" onPress={() => void Linking.openURL(`https://wa.me/${channels.whatsapp}`)} /> : null}
          {channels.hours ? <Text style={{ color: colors.muted, fontSize: 13 }}>Support hours: {channels.hours}</Text> : null}
          <SuggestTopic />
        </HelpSection>
      </View>
    </ScrollView>
  );
}

function Chip({ icon, label, onPress, gold, testID }: { icon: IconName; label: string; onPress: () => void; gold?: boolean; testID?: string }) {
  return (
    <Pressable accessibilityRole="button" testID={testID} onPress={() => { tap(); onPress(); }}
      style={{ height: 38, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, borderRadius: 19, backgroundColor: gold ? "#D4A62A" : "transparent", borderWidth: 1, borderColor: gold ? "#D4A62A" : "rgba(255,253,245,0.35)" }}>
      <Icon name={icon} color={gold ? "#0C2A1E" : "#FFFDF5"} size={16} />
      <Text style={{ color: gold ? "#0C2A1E" : "#FFFDF5", fontWeight: "700", fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

/** "Suggest a topic": goes to the help editors, who decide what to add. */
function SuggestTopic() {
  const { org } = useSession();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const send = async () => {
    if (text.trim().length < 3) return;
    setState("sending");
    const { error } = await supabase.rpc("submit_help_feedback", { p_kind: "suggestion", p_article: null as never, p_helpful: null as never, p_comment: text.trim().slice(0, 1000), p_org: org?.id ?? (null as never), p_platform: "android", p_app_version: currentVersion });
    setState(error ? "error" : "sent");
  };
  if (state === "sent") return <Text style={{ color: colors.success, fontWeight: "600" }} testID="suggest-sent">Thank you — the help team will review your suggestion.</Text>;
  if (!open) return (
    <Pressable onPress={() => setOpen(true)} style={{ minHeight: 40, justifyContent: "center" }} testID="suggest-open">
      <Text style={{ color: colors.accent, fontWeight: "700" }}>Can’t find a topic? Suggest one →</Text>
    </Pressable>
  );
  return (
    <View style={{ gap: 8 }}>
      <TextInput value={text} onChangeText={setText} multiline maxLength={1000} placeholder="What should Help explain?" placeholderTextColor={colors.muted} testID="suggest-text"
        style={{ minHeight: 80, borderWidth: 1, borderColor: colors.outline, borderRadius: 12, padding: 12, backgroundColor: colors.white, color: colors.fg, fontSize: 15, textAlignVertical: "top" }} />
      {state === "error" ? <Text style={{ color: colors.danger }}>The suggestion could not be sent. Check your connection and try again.</Text> : null}
      <Pressable accessibilityRole="button" disabled={state === "sending" || text.trim().length < 3} onPress={send} testID="suggest-send"
        style={{ alignSelf: "flex-start", minHeight: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: colors.accent, justifyContent: "center", opacity: text.trim().length < 3 ? 0.5 : 1 }}>
        <Text style={{ color: colors.onAccent, fontWeight: "700" }}>{state === "sending" ? "Sending…" : "Send suggestion"}</Text>
      </Pressable>
    </View>
  );
}
