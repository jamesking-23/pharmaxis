import { MANUAL_ARTICLES, plainText } from "./articles";
import type { HelpArticle, HelpBlock } from "./types";

/** A row of public.help_articles (official help maintained by PharmAxis help editors). */
export interface ManagedArticleRow {
  slug: string;
  module: string;
  kind: "article" | "faq" | "troubleshooting";
  title: string;
  summary: string;
  body: string;
  steps: string[];
  keywords: string[];
  status: "draft" | "published" | "outdated" | "hidden";
  outdated_note: string | null;
  updated_at: string;
}

/**
 * Turns an editor's text into blocks. Blank lines separate paragraphs; "## " starts a sub-heading;
 * lines starting "- " form a list; "1. " a numbered list; "> " a note; "! " an important warning.
 */
export function parseManagedBody(body: string, steps: string[] = []): HelpBlock[] {
  const blocks: HelpBlock[] = [];
  for (const chunk of body.replace(/\r/g, "").split(/\n\s*\n/)) {
    const lines = chunk.split("\n").map((l) => l.trimEnd()).filter((l) => l.trim());
    if (!lines.length) continue;
    if (lines[0]!.startsWith("## ")) { blocks.push({ t: "h3", text: lines[0]!.slice(3).trim() }); lines.shift(); if (!lines.length) continue; }
    if (lines.every((l) => /^\s*-\s+/.test(l))) blocks.push({ t: "bullets", items: lines.map((l) => l.replace(/^\s*-\s+/, "")) });
    else if (lines.every((l) => /^\s*\d+[.)]\s+/.test(l))) blocks.push({ t: "steps", items: lines.map((l) => l.replace(/^\s*\d+[.)]\s+/, "")) });
    else if (lines.every((l) => l.startsWith("> "))) blocks.push({ t: "callout", kind: "note", title: "", lines: lines.map((l) => l.slice(2)) });
    else if (lines.every((l) => l.startsWith("! "))) blocks.push({ t: "callout", kind: "warn", title: "", lines: lines.map((l) => l.slice(2)) });
    else blocks.push({ t: "p", text: lines.join(" ") });
  }
  if (steps.length) blocks.push({ t: "steps", items: steps });
  return blocks;
}

/**
 * Built-in (manual) articles with the editors' changes applied: a published or outdated row with a built-in
 * slug replaces that article's text, a hidden row removes it, and new slugs add articles. Drafts are ignored
 * unless `includeDrafts` (editor preview).
 */
export function mergeHelpArticles(rows: ManagedArticleRow[] | null | undefined, includeDrafts = false): HelpArticle[] {
  const list = new Map(MANUAL_ARTICLES.map((a) => [a.slug, a]));
  const order = MANUAL_ARTICLES.map((a) => a.slug);
  for (const r of rows ?? []) {
    if (r.status === "draft" && !includeDrafts) continue;
    if (r.status === "hidden") { list.delete(r.slug); continue; }
    const base = list.get(r.slug);
    const blocks = r.body.trim() || r.steps.length ? parseManagedBody(r.body, r.steps) : base?.blocks ?? [];
    list.set(r.slug, {
      slug: r.slug, module: r.module, title: r.title, summary: plainText(r.summary) || base?.summary || "",
      manual: base?.manual ?? "", blocks, keywords: [...new Set([...(base?.keywords ?? []), ...r.keywords])],
      tours: base?.tours ?? [], source: "managed", updatedAt: r.updated_at,
      outdated: r.status === "outdated" ? r.outdated_note || "This article is being updated and may not match the app exactly." : null,
    });
    if (!base) order.push(r.slug);
  }
  return order.filter((s) => list.has(s)).map((s) => list.get(s)!);
}
