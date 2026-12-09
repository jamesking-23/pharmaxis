import { Fragment, useState, type ReactNode } from "react";
import { ActivityIndicator, Image, Pressable, Text, TextInput, View } from "react-native";
import { router, usePathname } from "expo-router";
import {
  HELP_SEARCH_KIND_LABELS, SUPPORT_STATUS_LABELS, articleForSection, helpModule, plainText, searchHelp, suggestHelp,
  type HelpArticle, type HelpBlock, type HelpSearchHit, type HelpSearchIndex, type HelpSearchKind,
} from "@pharmaxis/core/help-center";
import { colors, radius } from "@/lib/theme";
import { tap } from "@/lib/feedback";
import { figureUrl, MODULE_ICONS } from "@/lib/help";
import { useTour } from "@/lib/tour";
import { Icon, type IconName } from "./icons";

const GOLD = "#B8860B";

// ───────────────────────────────────────── rich text
/** Inline markup: **bold**, `code`, _italic_, and "Section 7.3" references as links. */
export function RichText({ text, articles, style }: { text: string; articles?: HelpArticle[]; style?: object }) {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|(?<![\w])_[^_]+_(?![\w])|(?:Sections?|Chapters?) \d+(?:\.\d+)?)/g;
  let last = 0; let m: RegExpExecArray | null; let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith("**")) out.push(<Text key={k++} style={{ fontWeight: "700", color: colors.fg }}>{t.slice(2, -2)}</Text>);
    else if (t.startsWith("`")) out.push(<Text key={k++} style={{ fontFamily: "monospace", color: colors.accent, backgroundColor: colors.surface2 }}>{t.slice(1, -1)}</Text>);
    else if (t.startsWith("_")) out.push(<Text key={k++} style={{ fontStyle: "italic" }}>{t.slice(1, -1)}</Text>);
    else {
      const a = articles ? articleForSection(t.replace(/^\D+/, ""), articles) : undefined;
      out.push(a ? <Text key={k++} accessibilityRole="link" onPress={() => router.push(`/help/article/${a.slug}` as never)} style={{ color: colors.accent, fontWeight: "600", textDecorationLine: "underline" }}>{t}</Text> : t);
    }
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <Text style={[{ color: "#2C332F", fontSize: 15, lineHeight: 23 }, style]}>{out}</Text>;
}

// ───────────────────────────────────────── article blocks
const CALLOUT: Record<string, { label: string; icon: IconName; bg: string; border: string; fg: string }> = {
  note: { label: "Note", icon: "help", bg: "#E8F5EE", border: colors.accent, fg: colors.onAccentSoft },
  tip: { label: "Good practice", icon: "checkCircle", bg: "#FBF4E2", border: GOLD, fg: "#6B4E00" },
  warn: { label: "Important", icon: "alert", bg: "#FFF1DE", border: colors.warning, fg: "#5C3600" },
  diff: { label: "Web and Android", icon: "phone", bg: "#E7F0FA", border: "#2F6FB0", fg: "#163D66" },
  example: { label: "Illustrative example", icon: "doc", bg: colors.cardSolid, border: GOLD, fg: "#6B4E00" },
  gap: { label: "Not available in this version", icon: "x", bg: colors.cardSolid, border: colors.outline, fg: colors.muted },
  verify: { label: "How to verify", icon: "check", bg: colors.white, border: colors.accent, fg: colors.onAccentSoft },
};

export function Figure({ name, caption }: { name: string; caption: string }) {
  const [ratio, setRatio] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  if (failed) return null; // offline: the steps still make sense without the picture
  return (
    <View style={{ marginVertical: 10, gap: 6 }}>
      <View style={{ borderRadius: 14, borderWidth: 1, borderColor: colors.line, overflow: "hidden", backgroundColor: colors.cardSolid, minHeight: ratio ? undefined : 160, justifyContent: "center" }}>
        {!ratio ? <ActivityIndicator color={colors.accent} style={{ position: "absolute", alignSelf: "center" }} /> : null}
        <Image source={{ uri: figureUrl(name) }} accessibilityLabel={plainText(caption)} resizeMode="contain"
          onLoad={(e) => { const { width, height } = e.nativeEvent.source; if (width && height) setRatio(width / height); }}
          onError={() => setFailed(true)} style={{ width: "100%", aspectRatio: ratio ?? 1.6 }} />
      </View>
      <Text style={{ color: colors.muted, fontSize: 12.5, lineHeight: 18 }}>{plainText(caption)}</Text>
    </View>
  );
}

export function HelpBlocks({ blocks, articles, onHeading }: { blocks: HelpBlock[]; articles: HelpArticle[]; onHeading?: (title: string, y: number) => void }) {
  return (
    <View style={{ gap: 10 }}>
      {blocks.map((b, i) => {
        switch (b.t) {
          case "lead": return <RichText key={i} text={b.text} articles={articles} style={{ fontSize: 16.5, lineHeight: 25, color: colors.fg }} />;
          case "p": return <RichText key={i} text={b.text} articles={articles} />;
          case "h3": return (
            <View key={i} onLayout={(e) => onHeading?.(b.text, e.nativeEvent.layout.y)} style={{ marginTop: 10, flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View style={{ width: 4, height: 20, borderRadius: 2, backgroundColor: GOLD }} />
              <Text accessibilityRole="header" style={{ flex: 1, color: colors.fg, fontSize: 18, fontWeight: "700" }}>{plainText(b.text)}</Text>
            </View>
          );
          case "steps": return (
            <View key={i} style={{ gap: 10 }}>
              {b.items.map((it, n) => (
                <View key={n} style={{ flexDirection: "row", gap: 10 }}>
                  <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center", marginTop: 1 }}>
                    <Text style={{ color: colors.white, fontWeight: "800", fontSize: 13 }}>{n + 1}</Text>
                  </View>
                  <View style={{ flex: 1 }}><RichText text={it} articles={articles} /></View>
                </View>
              ))}
            </View>
          );
          case "bullets": return (
            <View key={i} style={{ gap: 6 }}>
              {b.items.map((raw, n) => {
                const depth = (raw.match(/^ */)?.[0].length ?? 0) / 2;
                return (
                  <View key={n} style={{ flexDirection: "row", gap: 10, marginLeft: depth * 16 }}>
                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: GOLD, marginTop: 9 }} />
                    <View style={{ flex: 1 }}><RichText text={raw.trim()} articles={articles} /></View>
                  </View>
                );
              })}
            </View>
          );
          case "callout": {
            const c = CALLOUT[b.kind] ?? CALLOUT.note!;
            return (
              <View key={i} style={{ backgroundColor: c.bg, borderLeftWidth: 4, borderLeftColor: c.border, borderRadius: 12, padding: 12, gap: 4 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Icon name={c.icon} color={c.fg} size={16} />
                  <Text style={{ color: c.fg, fontWeight: "700", fontSize: 13 }}>{b.title || c.label}</Text>
                </View>
                {b.lines.map((l, n) => <RichText key={n} text={l} articles={articles} style={{ fontSize: 14, lineHeight: 21, color: c.fg }} />)}
              </View>
            );
          }
          case "fig": return <Figure key={i} name={b.name} caption={b.caption} />;
          case "table": return (
            // Phones are too narrow for tables: each row becomes a small card of label/value pairs.
            <View key={i} style={{ gap: 8 }}>
              {b.rows.map((r, n) => (
                <View key={n} style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 12, gap: 4, backgroundColor: colors.white }}>
                  {r.map((cell, j) => (
                    <Fragment key={j}>
                      {j === 0 ? <RichText text={cell} articles={articles} style={{ fontWeight: "700", color: colors.fg }} /> : (
                        <View>
                          {b.headers[j] ? <Text style={{ color: colors.muted, fontSize: 11.5, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.4 }}>{plainText(b.headers[j]!)}</Text> : null}
                          <RichText text={cell} articles={articles} style={{ fontSize: 14, lineHeight: 21 }} />
                        </View>
                      )}
                    </Fragment>
                  ))}
                </View>
              ))}
            </View>
          );
          default: return null;
        }
      })}
    </View>
  );
}

// ───────────────────────────────────────── navigation rows
export function HelpRow({ icon, title, sub, onPress, testID, badge }: { icon: IconName; title: string; sub?: string; onPress: () => void; testID?: string; badge?: string }) {
  return (
    <Pressable accessibilityRole="button" testID={testID} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: pressed ? colors.surface2 : colors.white, borderWidth: 1, borderColor: colors.line })}>
      <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} color={colors.onAccentSoft} size={19} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.fg, fontSize: 15, fontWeight: "600" }} numberOfLines={2}>{title}</Text>
        {sub ? <Text style={{ color: colors.muted, fontSize: 12.5, lineHeight: 18, marginTop: 2 }} numberOfLines={2}>{sub}</Text> : null}
      </View>
      {badge ? <View style={{ paddingHorizontal: 8, height: 22, borderRadius: 11, backgroundColor: "#FFE8C7", justifyContent: "center" }}><Text style={{ color: "#5C3600", fontSize: 11, fontWeight: "700" }}>{badge}</Text></View> : null}
      <Icon name="chevron" color={colors.muted} size={18} />
    </Pressable>
  );
}

export function ArticleRow({ a, testID }: { a: HelpArticle; testID?: string }) {
  return <HelpRow icon={MODULE_ICONS[helpModule(a.module)?.icon ?? ""] ?? "doc"} title={a.title} sub={a.summary} badge={a.outdated ? "Being updated" : undefined} testID={testID}
    onPress={() => router.push(`/help/article/${a.slug}` as never)} />;
}

export function HelpSection({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Text accessibilityRole="header" style={{ flex: 1, color: colors.fg, fontSize: 16, fontWeight: "700" }}>{title}</Text>
        {action}
      </View>
      {children}
    </View>
  );
}

/** Breadcrumbs: Help › Module › … */
export function Crumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <View accessibilityRole="summary" style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4 }}>
      {items.map((c, i) => (
        <Fragment key={i}>
          {i > 0 ? <Icon name="chevron" color={colors.muted} size={13} /> : null}
          {c.href ? <Text accessibilityRole="link" onPress={() => router.navigate(c.href as never)} style={{ color: colors.accent, fontSize: 12.5, fontWeight: "600" }}>{c.label}</Text>
            : <Text style={{ color: colors.muted, fontSize: 12.5 }} numberOfLines={1}>{c.label}</Text>}
        </Fragment>
      ))}
    </View>
  );
}

// ───────────────────────────────────────── search
const GROUPS: { label: string; kinds: HelpSearchKind[]; icon: IconName }[] = [
  { label: "How-to & guides", kinds: ["module", "article", "section"], icon: "doc" },
  { label: "Guided tours", kinds: ["tour"], icon: "play" },
  { label: "Troubleshooting & FAQs", kinds: ["issue", "faq", "error"], icon: "wrench" },
  { label: "Fields, buttons & terms", kinds: ["field", "glossary"], icon: "book" },
];

export function HelpSearch({ index, autoFocus, module }: { index: HelpSearchIndex; autoFocus?: boolean; module?: string }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const { start } = useTour();
  const hits = q.trim().length >= 2 ? searchHelp(index, q, { limit: 40, module }) : [];
  const suggestions = q.trim().length >= 3 && !hits.length ? suggestHelp(index, q, 4) : [];
  const openHit = (h: HelpSearchHit) => {
    const d = h.doc;
    if (d.kind === "tour" && d.tour) { start(d.tour); return; }
    if (d.kind === "module" && d.module) { router.push(`/help/module/${d.module}` as never); return; }
    if (d.kind === "issue" || d.kind === "faq") { router.push(`/help/troubleshooting?open=${encodeURIComponent(d.id)}` as never); return; }
    if (d.article && d.kind !== "field" && d.kind !== "glossary") { router.push(`/help/article/${d.article}${d.anchor ? `?h=${encodeURIComponent(d.anchor)}` : ""}` as never); return; }
    setOpen(open === d.id ? null : d.id); // fields and terms: the answer is shown in place
  };
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 52, borderRadius: radius.pill, backgroundColor: colors.white, borderWidth: 1.5, borderColor: q ? colors.accent : colors.outline, paddingHorizontal: 16 }}>
        <Icon name="search" color={colors.muted} size={20} />
        <TextInput value={q} onChangeText={(t) => { setQ(t); setOpen(null); }} autoFocus={autoFocus} placeholder="Search help — e.g. refund a sale" placeholderTextColor={colors.muted}
          accessibilityLabel="Search help" returnKeyType="search" autoCorrect={false} testID="help-search" style={{ flex: 1, fontSize: 16, color: colors.fg }} />
        {q ? <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={() => setQ("")}><Icon name="x" color={colors.muted} size={18} /></Pressable> : null}
      </View>
      {q.trim().length >= 2 ? (
        hits.length ? (
          <View style={{ gap: 14 }} testID="help-results">
            <Text accessibilityLiveRegion="polite" style={{ color: colors.muted, fontSize: 12.5 }}>{hits.length} result{hits.length === 1 ? "" : "s"}</Text>
            {GROUPS.map((g) => {
              const list = hits.filter((h) => g.kinds.includes(h.doc.kind)).slice(0, g.kinds.includes("article") ? 6 : 4);
              if (!list.length) return null;
              return (
                <View key={g.label} style={{ gap: 6 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Icon name={g.icon} color={GOLD} size={15} />
                    <Text style={{ color: colors.muted, fontSize: 12, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.5 }}>{g.label}</Text>
                  </View>
                  {list.map((h) => (
                    <Pressable key={h.doc.id} accessibilityRole="button" onPress={() => { tap(); openHit(h); }}
                      style={({ pressed }) => ({ padding: 12, borderRadius: 14, backgroundColor: pressed ? colors.surface2 : colors.white, borderWidth: 1, borderColor: colors.line, gap: 3 })}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <Text style={{ flex: 1, color: colors.fg, fontWeight: "600", fontSize: 15 }} numberOfLines={2}>{plainText(h.doc.title)}</Text>
                        <Text style={{ color: colors.accent, fontSize: 11, fontWeight: "700" }}>{h.doc.module ? helpModule(h.doc.module)?.title.split(" ")[0] : HELP_SEARCH_KIND_LABELS[h.doc.kind]}</Text>
                      </View>
                      <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }} numberOfLines={open === h.doc.id ? undefined : 3}>{open === h.doc.id ? plainText(h.doc.text) : h.snippet}</Text>
                    </Pressable>
                  ))}
                </View>
              );
            })}
          </View>
        ) : (
          <View style={{ padding: 16, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, gap: 8 }} testID="help-no-results">
            <Text style={{ color: colors.fg, fontWeight: "600" }}>No help found for “{q.trim()}”</Text>
            {suggestions.length ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                <Text style={{ color: colors.muted, fontSize: 13 }}>Try:</Text>
                {suggestions.map((s) => <Text key={s} onPress={() => setQ(s)} accessibilityRole="button" style={{ color: colors.accent, fontWeight: "600", fontSize: 13 }}>{s}</Text>)}
              </View>
            ) : <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>Try fewer or different words, browse the topics below, or ask PharmAxis Support.</Text>}
            <Pressable accessibilityRole="button" onPress={() => router.push(`/help/report?kind=question&subject=${encodeURIComponent(q.trim())}` as never)} style={{ minHeight: 40, justifyContent: "center" }}>
              <Text style={{ color: colors.accent, fontWeight: "700" }}>Ask a question about this →</Text>
            </Pressable>
          </View>
        )
      ) : null}
    </View>
  );
}

// ───────────────────────────────────────── the ? button
/** Opens help for the screen the person is on. */
export function HelpHeaderButton({ tone = "plain" }: { tone?: "plain" | "soft" }) {
  const path = usePathname();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Help for this screen" testID="help-button" hitSlop={6}
      onPress={() => { tap(); router.push(`/help?from=${encodeURIComponent(path)}` as never); }}
      style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: tone === "soft" ? colors.surface2 : "transparent" }}>
      <Icon name="help" color={tone === "soft" ? colors.onAccentSoft : colors.fg} size={22} />
    </Pressable>
  );
}

// ───────────────────────────────────────── support request status
const STATUS_COLORS: Record<string, { bg: string; fg: string }> = {
  info: { bg: "#E7F0FA", fg: "#163D66" }, brand: { bg: colors.accentSoft, fg: colors.onAccentSoft }, warning: { bg: "#FFE8C7", fg: "#5C3600" },
  success: { bg: "#DDF3E6", fg: "#0F5C36" }, neutral: { bg: colors.surface2, fg: colors.muted },
};

export function StatusPill({ status }: { status: string }) {
  const s = SUPPORT_STATUS_LABELS[status] ?? { label: status, tone: "neutral" as const };
  const c = STATUS_COLORS[s.tone]!;
  return <View style={{ paddingHorizontal: 10, height: 24, borderRadius: 12, backgroundColor: c.bg, justifyContent: "center" }}><Text style={{ color: c.fg, fontSize: 11.5, fontWeight: "700" }}>{s.label}</Text></View>;
}

