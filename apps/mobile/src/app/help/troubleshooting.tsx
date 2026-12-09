import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { HELP_FAQS, HELP_ISSUES, SUPPORT_CATEGORIES } from "@pharmaxis/core/help-center";
import { colors, radius } from "@/lib/theme";
import { tap } from "@/lib/feedback";
import { useHelpArticles } from "@/lib/help";
import { Crumbs, HelpRow, HelpSection, RichText } from "@/components/help";
import { Icon } from "@/components/icons";

export default function Troubleshooting() {
  const { open: initial } = useLocalSearchParams<{ open?: string }>();
  const articles = useHelpArticles();
  const [open, setOpen] = useState<string | null>(initial ?? null);
  const [cat, setCat] = useState<string | null>(initial?.startsWith("issue:") ? HELP_ISSUES.find((i) => `issue:${i.id}` === initial)?.category ?? null : null);
  const Item = ({ id, title, body }: { id: string; title: string; body: string }) => (
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open === id }} onPress={() => { tap(); setOpen(open === id ? null : id); }} testID={`ts-${id}`}
      style={{ padding: 14, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: open === id ? "#D4A62A" : colors.line, gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text style={{ flex: 1, color: colors.fg, fontWeight: "600", fontSize: 14.5 }}>{title}</Text>
        <Icon name={open === id ? "up" : "down"} color="#B8860B" size={18} />
      </View>
      {open === id ? <RichText text={body} articles={articles} style={{ fontSize: 14, lineHeight: 21 }} /> : null}
    </Pressable>
  );
  const shown = cat ? SUPPORT_CATEGORIES.filter((c) => c.id === cat) : SUPPORT_CATEGORIES;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 20 }} testID="help-troubleshooting">
      <View style={{ gap: 8 }}>
        <Crumbs items={[{ label: "Help", href: "/help" }, { label: "Troubleshooting" }]} />
        <Text accessibilityRole="header" style={{ color: colors.fg, fontSize: 22, fontWeight: "700" }}>Something not working?</Text>
        <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>Choose what is happening for quick checks. Most problems are solved in a minute.</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {[{ id: null, label: "All" }, ...SUPPORT_CATEGORIES.filter((c) => c.id !== "other").map((c) => ({ id: c.id as string | null, label: c.label }))].map((c) => (
          <Pressable key={c.label} accessibilityRole="radio" accessibilityState={{ checked: cat === c.id }} onPress={() => setCat(c.id)}
            style={{ height: 36, paddingHorizontal: 14, borderRadius: 18, justifyContent: "center", borderWidth: 1, borderColor: cat === c.id ? colors.accent : colors.outline, backgroundColor: cat === c.id ? colors.accentSoft : colors.white }}>
            <Text style={{ color: cat === c.id ? colors.onAccentSoft : colors.fg, fontWeight: "600", fontSize: 13 }}>{c.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {shown.map((c) => {
        const issues = HELP_ISSUES.filter((i) => i.category === c.id);
        if (!c.selfHelp.length && !issues.length) return null;
        return (
          <HelpSection key={c.id} title={c.label}>
            {c.selfHelp.length ? (
              <View style={{ borderRadius: radius.md, backgroundColor: "#E8F5EE", padding: 14, gap: 8 }}>
                <Text style={{ color: colors.onAccentSoft, fontWeight: "700", fontSize: 13 }}>Try this first</Text>
                {c.selfHelp.map((s, n) => (
                  <View key={n} style={{ flexDirection: "row", gap: 8 }}>
                    <Text style={{ color: colors.accent, fontWeight: "800" }}>{n + 1}.</Text>
                    <Text style={{ flex: 1, color: colors.fg, fontSize: 14, lineHeight: 20 }}>{s}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            {issues.map((i) => <Item key={i.id} id={`issue:${i.id}`} title={i.problem} body={i.answer} />)}
            <Pressable onPress={() => router.push(`/help/report?category=${c.id}`)} style={{ minHeight: 36, justifyContent: "center" }}>
              <Text style={{ color: colors.accent, fontWeight: "700", fontSize: 13 }}>Still not solved? Report it →</Text>
            </Pressable>
          </HelpSection>
        );
      })}
      {!cat ? (
        <HelpSection title="Frequently asked questions">
          {HELP_FAQS.map((f) => <Item key={f.id} id={`faq:${f.id}`} title={f.question} body={f.answer} />)}
        </HelpSection>
      ) : null}
      <HelpRow icon="alert" title="Report a problem" sub="Send the details to PharmAxis Support and get a reference number" onPress={() => router.push("/help/report")} />
    </ScrollView>
  );
}
