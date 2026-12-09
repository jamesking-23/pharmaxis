import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View, type ScrollViewInstance } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import type { Permission } from "@pharmaxis/core";
import { helpModule, helpTour, slugify } from "@pharmaxis/core/help-center";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { colors, fmtDate, radius } from "@/lib/theme";
import { tap } from "@/lib/feedback";
import { currentVersion } from "@/lib/updates";
import { rememberArticle, useHelpArticles } from "@/lib/help";
import { useTour } from "@/lib/tour";
import { ArticleRow, Crumbs, HelpBlocks, HelpRow, HelpSection } from "@/components/help";
import { Icon } from "@/components/icons";
import { Banner, Button, Empty } from "@/components/ui";

export default function HelpArticleScreen() {
  const { slug, h } = useLocalSearchParams<{ slug: string; h?: string }>();
  const articles = useHelpArticles();
  const a = articles.find((x) => x.slug === slug);
  const { canAnywhere } = useSession();
  const { start } = useTour();
  const scroll = useRef<ScrollViewInstance>(null);
  const bodyY = useRef(0);
  const scrolled = useRef(false);

  useEffect(() => { if (a) void rememberArticle(a.slug); }, [a]);

  if (!a) return (
    <View style={{ flex: 1, padding: 24, gap: 12 }}>
      <Empty text="This article isn’t available. It may have been moved or hidden by the help team." />
      <Button title="Search Help" onPress={() => router.replace("/help")} />
    </View>
  );
  const m = helpModule(a.module);
  const tours = a.tours.map(helpTour).filter((t): t is NonNullable<typeof t> => !!t && t.platform === "android" && (!t.needs || t.needs.some((p) => canAnywhere(p as Permission))));
  const siblings = articles.filter((x) => x.module === a.module);
  const at = siblings.findIndex((x) => x.slug === a.slug);
  const related = [siblings[at - 1], siblings[at + 1], ...siblings.filter((_, i) => i !== at && i !== at - 1 && i !== at + 1).slice(0, 2)].filter((x): x is NonNullable<typeof x> => !!x).slice(0, 4);

  const onHeading = (title: string, y: number) => {
    if (!h || scrolled.current || slugify(title) !== h) return;
    scrolled.current = true;
    setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, bodyY.current + y - 12), animated: true }), 50);
  };

  return (
    <ScrollView ref={scroll} contentContainerStyle={{ padding: 16, paddingBottom: 56, gap: 16 }} testID="help-article">
      <Stack.Screen options={{ title: m?.title ?? "Help" }} />
      <View style={{ gap: 8 }}>
        <Crumbs items={[{ label: "Help", href: "/help" }, ...(m ? [{ label: m.title, href: `/help/module/${m.id}` }] : []), { label: a.manual ? `Section ${a.manual}` : "Article" }]} />
        <Text accessibilityRole="header" style={{ color: colors.fg, fontSize: 24, fontWeight: "700", letterSpacing: -0.3 }}>{a.title}</Text>
        <Text style={{ color: colors.muted, fontSize: 12.5 }}>
          {a.source === "manual" ? `User Manual section ${a.manual}` : "PharmAxis help team"}{a.updatedAt ? ` · updated ${fmtDate(a.updatedAt)}` : ""}
        </Text>
      </View>
      {a.outdated ? <Banner text={`The help team is updating this article. ${a.outdated}`} /> : null}
      {tours.map((t) => (
        <Pressable key={t.id} accessibilityRole="button" onPress={() => { tap(); start(t.id); }} testID={`article-tour-${t.id}`}
          style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: radius.md, backgroundColor: "#0C3F2D" }}>
          <Icon name="play" color="#E9C46A" size={22} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: "#FFFDF5", fontWeight: "700" }}>Show me on the screen</Text>
            <Text style={{ color: "#D7E9DF", fontSize: 12.5 }}>{t.title} · {t.steps.length} steps</Text>
          </View>
          <Icon name="chevron" color="#FFFDF5" size={18} />
        </Pressable>
      ))}
      <View onLayout={(e) => { bodyY.current = e.nativeEvent.layout.y; }}>
        <HelpBlocks blocks={a.blocks} articles={articles} onHeading={onHeading} />
      </View>
      <Feedback slug={a.slug} />
      {related.length ? <HelpSection title="Related articles">{related.map((r) => <ArticleRow key={r.slug} a={r} />)}</HelpSection> : null}
      <HelpRow icon="alert" title="Still need help?" sub="Report a problem or ask PharmAxis Support" onPress={() => router.push(`/help/report?module=${a.module}&kind=question`)} />
    </ScrollView>
  );
}

function Feedback({ slug }: { slug: string }) {
  const { org } = useSession();
  const [vote, setVote] = useState<boolean | null>(null);
  const [comment, setComment] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const send = async (helpful: boolean, text?: string) => {
    setState("sending");
    const { error } = await supabase.rpc("submit_help_feedback", { p_kind: "rating", p_article: slug, p_helpful: helpful, p_comment: (text?.trim().slice(0, 1000) || null) as never, p_org: (org?.id ?? null) as never, p_platform: "android", p_app_version: currentVersion });
    setState(error ? "error" : text !== undefined || helpful ? "sent" : "idle");
  };
  return (
    <View style={{ borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, padding: 16, gap: 10 }} testID="article-feedback">
      {state === "sent" ? <Text style={{ color: colors.success, fontWeight: "600" }}>Thank you for your feedback.</Text> : (
        <>
          <Text style={{ color: colors.fg, fontWeight: "700" }}>Was this article helpful?</Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            {[true, false].map((v) => (
              <Pressable key={String(v)} accessibilityRole="button" accessibilityState={{ selected: vote === v }} testID={v ? "feedback-yes" : "feedback-no"}
                onPress={() => { tap(); setVote(v); void send(v); }}
                style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: vote === v ? colors.accent : colors.outline, backgroundColor: vote === v ? colors.accentSoft : colors.white }}>
                <Icon name={v ? "thumbUp" : "thumbDown"} color={colors.onAccentSoft} size={17} />
                <Text style={{ color: colors.fg, fontWeight: "600" }}>{v ? "Yes" : "No"}</Text>
              </Pressable>
            ))}
          </View>
          {vote === false ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: colors.muted, fontSize: 13 }}>What was missing or wrong? (Optional — don’t include patient or customer details.)</Text>
              <TextInput value={comment} onChangeText={setComment} multiline maxLength={1000} testID="feedback-comment"
                style={{ minHeight: 72, borderWidth: 1, borderColor: colors.outline, borderRadius: 12, padding: 12, color: colors.fg, fontSize: 15, textAlignVertical: "top" }} />
              <Button title={state === "sending" ? "Sending…" : "Send feedback"} onPress={() => void send(false, comment)} disabled={state === "sending"} />
            </View>
          ) : null}
          {state === "error" ? <Text style={{ color: colors.danger }}>Feedback could not be sent. Check your connection.</Text> : null}
        </>
      )}
    </View>
  );
}
