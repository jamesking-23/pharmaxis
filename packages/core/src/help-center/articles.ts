import { MANUAL_CHAPTERS } from "./manual-content";
import { HELP_MODULES } from "./modules";
import { HELP_TOURS } from "./tours";
import type { GlossaryTerm, HelpArticle, HelpBlock, HelpFaq, HelpIssue, SupportCategory } from "./types";

/** Removes the inline markup (**bold**, `code`, _italic_) used in help text. */
export function plainText(s: string): string {
  return s.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/`([^`]+)`/g, "$1").replace(/(^|[\s(])_([^_]+)_(?=[\s).,;:]|$)/g, "$1$2").trim();
}

export function slugify(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70).replace(/-+$/, "");
}

/** All visible text of a block list, for search and summaries. */
export function blocksText(blocks: HelpBlock[]): string {
  return blocks.map((b) => {
    switch (b.t) {
      case "p": case "lead": case "h3": return b.text;
      case "steps": case "bullets": return b.items.join(" ");
      case "callout": return [b.title, ...b.lines].join(" ");
      case "fig": return [b.caption, ...b.keys].join(" ");
      case "table": return [...b.headers, ...b.rows.flat()].join(" ");
    }
  }).map(plainText).join(" ").replace(/\s+/g, " ");
}

function summaryOf(blocks: HelpBlock[]): string {
  // Prefer the section's own opening sentence; otherwise describe what it lists rather than flattening a table.
  let text = "";
  const para = blocks.find((b) => b.t === "lead" || b.t === "p");
  if (para && "text" in para) text = plainText(para.text);
  else {
    const list = blocks.find((b) => b.t === "steps" || b.t === "bullets");
    const table = blocks.find((b) => b.t === "table");
    if (table && table.t === "table") {
      // A table with an empty first header compares its columns (e.g. Refund items vs Reverse sale).
      const kv = table.headers.every((h) => !h.trim()) && table.headers.length === 2;
      if (kv) {
        // A fact sheet (Starts in / Who / Outcome …): describe where it starts and what it achieves.
        const get = (k: string) => plainText(table.rows.find((r) => r[0] === k)?.[1] ?? "");
        text = [get("Starts in") && `Starts in ${get("Starts in")}.`, get("Outcome") && `Outcome: ${get("Outcome")}.`].filter(Boolean).join(" ")
          || table.rows.slice(0, 2).map((r) => `${plainText(r[0] ?? "")}: ${plainText(r[1] ?? "")}.`).join(" ");
      } else {
        const names = table.headers[0]?.trim() ? table.rows.map((r) => r[0] ?? "") : table.headers.slice(1);
        text = `Covers: ${names.map((n) => plainText(n).replace(/[.]$/, "")).filter(Boolean).slice(0, 6).join(", ")}.`;
      }
    }
    else if (list && "items" in list) text = list.items.slice(0, 2).map((i) => plainText(i).replace(/\.?$/, ".")).join(" ");
    else text = plainText(blocksText(blocks));
  }
  if (text.length <= 220) return text;
  const cut = text.slice(0, 220);
  const sentence = cut.lastIndexOf(". ");
  // End on a whole sentence when there is a reasonable one; otherwise on a word, with an ellipsis.
  return sentence >= 80 ? cut.slice(0, sentence + 1) : `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:]$/, "")}…`;
}

const chapterModule = new Map<string, string>();
for (const m of HELP_MODULES) for (const c of m.chapters) chapterModule.set(c, m.id);

/** Extra search words for sections whose titles use different words from the ones people type. */
const KEYWORDS: Record<string, string[]> = {
  "2.2": ["login", "log in", "password", "pin", "forgot password"],
  "3.2": ["switch pharmacy", "change branch", "branch selector"],
  "5.3": ["new product", "create product", "register medicine", "add item", "add drug"],
  "5.5": ["import excel", "spreadsheet", "csv", "upload stock list", "bulk add"],
  "5.6": ["price increase", "bulk price", "change prices"],
  "6.3": ["expired", "expiring", "near expiry"],
  "6.4": ["quarantine", "recall", "dispose", "damaged", "write off"],
  "6.6": ["stock correction", "write off", "damaged", "lost stock"],
  "6.7": ["stock count", "physical count", "count stock"],
  "6.8": ["move stock", "send stock to branch"],
  "7.3": ["create po", "new po", "order stock", "order from supplier"],
  "7.4": ["approve po"],
  "7.5": ["grn", "goods received note", "delivery", "receive stock"],
  "7.6": ["pay supplier", "supplier invoice", "creditors"],
  "8.2": ["rx", "new prescription"],
  "8.5": ["dispense", "prescription at till"],
  "9.2": ["open till", "float", "start shift"],
  "9.3": ["sell", "checkout", "cart", "scan barcode"],
  "9.4": ["mobile money", "momo", "card", "cash", "split payment", "pay"],
  "9.6": ["close till", "end shift", "cash count", "variance"],
  "9.8": ["return", "refund", "cancel sale", "reverse sale", "wrong sale", "customer returns medicine", "money back"],
  "10.2": ["add expense", "rent", "salary"],
  "10.4": ["debtors", "credit customers", "customer owes"],
  "11.5": ["daily report", "email report", "end of day"],
  "12.4": ["who changed", "history", "log"],
  "16.1": ["add staff", "invite", "pin login", "reset pin", "employee", "user"],
  "16.3": ["new branch", "add branch"],
  "17.2": ["discount limit", "expiry policy", "prescription policy"],
  "17.3": ["vat", "tax", "mobile money", "payment methods"],
  "17.4": ["opening hours", "daily report", "download report"],
  "17.5": ["terminal", "revoke device"],
  "18.3": ["no internet", "offline sales", "sync"],
};

function build(): HelpArticle[] {
  const out: HelpArticle[] = [];
  const used = new Set<string>();
  const tourFor = (n: string) => HELP_TOURS.filter((t) => t.article === n).map((t) => t.id);
  const add = (module: string, manual: string, title: string, blocks: HelpBlock[], extra: string[] = []) => {
    let slug = slugify(title);
    if (used.has(slug)) slug = slugify(`${module} ${title}`);
    used.add(slug);
    out.push({ slug, module, title, summary: summaryOf(blocks), manual, blocks, keywords: [...(KEYWORDS[manual] ?? []), ...extra], tours: tourFor(manual), source: "manual" });
  };
  for (const ch of MANUAL_CHAPTERS) {
    const module = chapterModule.get(ch.number);
    if (!module) continue;
    // A chapter introduction with real content (not just a lead paragraph) is an article of its own.
    const substantive = ch.intro.some((b) => b.t !== "lead");
    if (substantive || ch.sections.length === 0) add(module, ch.number, ch.number === "4" ? "The dashboard" : ch.title, ch.intro);
    for (const s of ch.sections) add(module, s.number, s.title, s.blocks);
  }
  return out;
}

/** Built-in articles: every section of the User Manual, in manual order. */
export const MANUAL_ARTICLES: HelpArticle[] = build();

/** Introduction (lead paragraph) of each module's first chapter. */
export const MODULE_INTROS: Record<string, string> = Object.fromEntries(
  HELP_MODULES.map((m) => {
    const ch = MANUAL_CHAPTERS.find((c) => c.number === m.chapters[0]);
    const lead = ch?.intro.find((b) => b.t === "lead") as { text: string } | undefined;
    return [m.id, plainText(lead?.text ?? m.description)];
  }),
);

const tableRows = (chapter: string, section?: string): string[][] => {
  const ch = MANUAL_CHAPTERS.find((c) => c.number === chapter);
  const blocks = section === undefined ? ch?.intro : ch?.sections.find((s) => s.title === section)?.blocks;
  const t = blocks?.find((b) => b.t === "table") as { rows: string[][] } | undefined;
  return t?.rows ?? [];
};

/** Where each troubleshooting row belongs (by keywords in the problem), and which support category fits it. */
function classifyIssue(problem: string): { module: string; category: SupportCategory } {
  const p = problem.toLowerCase();
  if (/login|pin|locked/.test(p)) return { module: "staff", category: "sign_in" };
  if (/menu item|access restricted/.test(p)) return { module: "staff", category: "cannot_find" };
  if (/print/.test(p)) return { module: "pos", category: "printing" };
  if (/android|update/.test(p)) return { module: "android", category: "android_app" };
  if (/offline|conflict|terminals/.test(p)) return { module: "offline", category: "sync_offline" };
  if (/email|invitation/.test(p)) return { module: "settings", category: "not_working" };
  if (/two pharmacies/.test(p)) return { module: "getting-started", category: "wrong_figures" };
  if (/adjustment|received goods|stock/.test(p)) return { module: "inventory", category: "wrong_figures" };
  if (/prescription/.test(p)) return { module: "customers", category: "error_message" };
  if (/pos|sale|discount|cash session/.test(p)) return { module: "pos", category: /discount|prescription|cash session/.test(p) ? "error_message" : "not_working" };
  return { module: "support", category: "other" };
}

/** Troubleshooting table of the manual (Chapter 20) as individual issues. */
export const HELP_ISSUES: HelpIssue[] = tableRows("20").map(([problem, answer]) => ({
  id: slugify(plainText(problem!)), problem: plainText(problem!), answer: answer!, ...classifyIssue(problem!),
}));

const faqModule = (q: string) => /sale|batch|refund/i.test(q) ? "pos" : /cashier|profit/i.test(q) ? "staff" : /phone/i.test(q) ? "android" : /tax|efris|payments/i.test(q) ? "settings" : "support";
/** Frequently asked questions of the manual (Chapter 20). */
export const HELP_FAQS: HelpFaq[] = tableRows("20", "Frequently asked questions").map(([question, answer]) => ({
  id: slugify(plainText(question!)), question: plainText(question!), answer: answer!, module: faqModule(question!),
}));

/** Glossary of the manual (Chapter 22). */
export const GLOSSARY: GlossaryTerm[] = tableRows("22").map(([term, meaning]) => ({ term: term!, meaning: meaning! }));

/** Article for a manual section or chapter number ("7.3", "18"). */
export function articleForSection(n: string, articles: HelpArticle[] = MANUAL_ARTICLES): HelpArticle | undefined {
  return articles.find((a) => a.manual === n) ?? articles.find((a) => a.manual === n.split(".")[0]);
}
