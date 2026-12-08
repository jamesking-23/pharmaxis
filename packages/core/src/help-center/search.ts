import { HELP_TEXT } from "../help-text";
import { ERROR_MESSAGES } from "../errors";
import { GLOSSARY, HELP_FAQS, HELP_ISSUES, blocksText, plainText, slugify } from "./articles";
import { HELP_MODULES } from "./modules";
import { HELP_TOURS } from "./tours";
import type { HelpArticle, HelpPlatform } from "./types";

export type HelpSearchKind = "module" | "article" | "section" | "tour" | "issue" | "faq" | "error" | "field" | "glossary";

export interface HelpSearchDoc {
  id: string;
  kind: HelpSearchKind;
  title: string;
  /** Plain text shown as the result preview. */
  text: string;
  module?: string;
  /** Article slug the result opens, with an optional heading anchor. */
  article?: string;
  anchor?: string;
  tour?: string;
  keywords?: string[];
}

export interface HelpSearchHit { doc: HelpSearchDoc; score: number; snippet: string }

export const HELP_SEARCH_KIND_LABELS: Record<HelpSearchKind, string> = {
  module: "Module", article: "How-to & guides", section: "How-to & guides", tour: "Guided tours", issue: "Troubleshooting",
  faq: "FAQs", error: "Error messages", field: "Fields & buttons", glossary: "Glossary",
};

// ───────────────────────────────────────── text normalisation
const STOP = new Set("a an and are as at be by can do does for from how i in is it my of on or the to what when where which who why with you your me we our this that there".split(" "));

/** Light English stemming so "orders"/"ordering"/"ordered" meet "order". */
export function stem(w: string): string {
  if (w.length <= 3) return w;
  if (w.endsWith("ies") && w.length > 4) return w.slice(0, -3) + "y";
  if (w.endsWith("ing") && w.length > 5) return w.slice(0, -3);
  if (w.endsWith("ed") && w.length > 4 && !w.endsWith("eed")) return w.slice(0, -2);
  if (/(ches|shes|sses|xes)$/.test(w)) return w.slice(0, -2);
  if (w.endsWith("s") && !w.endsWith("ss") && !w.endsWith("us")) return w.slice(0, -1);
  return w;
}

export function tokenize(s: string): string[] {
  return s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, "")
    .split(/[^a-z0-9]+/).filter((w) => w && !STOP.has(w)).map(stem);
}

/** Words people use for the same thing. Keys and values are stemmed tokens. */
const SYNONYMS: Record<string, string[]> = {
  drug: ["product", "medicine"], medicine: ["product"], med: ["product", "medicine"], medication: ["product", "medicine"], item: ["product"],
  po: ["purchase", "order"], lpo: ["purchase", "order"], grn: ["goods", "receiv"], delivery: ["receiv", "goods"], rx: ["prescription"],
  momo: ["mobile", "money"], mtn: ["mobile", "money"], airtel: ["mobile", "money"], till: ["pos", "cash", "session"], checkout: ["sale", "pay"],
  cashier: ["pos", "sale"], sell: ["sale", "pos"], sold: ["sale"], login: ["sign"], logon: ["sign"], signin: ["sign"], log: ["sign", "audit"],
  password: ["pin"], pin: ["password"], delete: ["remove", "void", "reverse"], cancel: ["reverse", "void"], return: ["refund", "return"],
  count: ["stocktake"], stocktaking: ["stocktake"], expire: ["expiry"], expiry: ["expir"], expir: ["expiry"],
  employee: ["staff"], worker: ["staff"], user: ["staff"], shop: ["branch"], store: ["branch"], outlet: ["branch"], location: ["branch"],
  vendor: ["supplier"], distributor: ["supplier"], wholesaler: ["supplier"], invoice: ["payable", "receipt"], bill: ["payable", "expense"],
  debt: ["receivable", "credit"], owe: ["receivable", "payable", "credit"], debtor: ["receivable"], creditor: ["payable"],
  internet: ["offline", "sync"], network: ["offline", "sync"], connection: ["offline", "sync"], sync: ["synchronis"], synchronis: ["sync"],
  vat: ["tax"], access: ["permission", "role"], right: ["permission"], upgrade: ["update"], phone: ["android"], mobile: ["android"], tablet: ["android"],
  print: ["receipt", "print"], printer: ["print", "receipt"], scan: ["barcode"], barcode: ["scan"], price: ["pric", "cost"], cost: ["price"],
  spreadsheet: ["import", "excel", "csv"], excel: ["import", "csv"], upload: ["import"], profit: ["margin", "report"], sales: ["sale"],
  error: ["message", "problem"], problem: ["troubleshoot"], broken: ["problem", "not", "work"], slow: ["performance"], email: ["invit", "report"],
  owner: ["owner", "co"], boss: ["owner"], manager: ["owner", "role"], branchs: ["branch"], quarantin: ["quarantine"], damaged: ["adjust", "dispos"],
};

// ───────────────────────────────────────── index
interface Indexed { doc: HelpSearchDoc; weights: Map<string, number>; title: string; plain: string }
export interface HelpSearchIndex { items: Indexed[]; vocab: string[]; titles: string[] }

function weigh(doc: HelpSearchDoc): Map<string, number> {
  const w = new Map<string, number>();
  const add = (s: string, field: number) => {
    for (const t of tokenize(s)) w.set(t, Math.max(w.get(t) ?? 0, field) + (w.has(t) ? 0.15 : 0));
  };
  add(doc.text, 1);
  add((doc.keywords ?? []).join(" "), 4);
  add(doc.title, 6);
  return w;
}

/** Error token → manual section that explains what to do. */
const ERROR_ARTICLE: Record<string, string> = {
  insufficient_stock: "6.2", cash_session_required: "9.2", cash_session_already_open: "9.2", prescription_required: "8.5",
  prescription_not_verified: "8.3", prescription_quantity_exceeded: "8.5", dispensing_not_permitted: "15.1", discount_exceeds_limit: "17.2",
  discount_not_permitted: "15.1", price_below_minimum: "5.3", permission_denied: "15.1", credit_limit_exceeded: "8.1",
  credit_not_permitted: "8.1", self_approval_not_allowed: "17.2", purchase_order_not_approved: "7.4", cannot_receive_expired_stock: "7.5",
  expiry_date_required: "5.3", completed_sales_are_immutable: "9.8", refund_quantity_exceeds_remaining: "9.8", uncounted_lines_remain: "6.7",
  device_revoked: "17.5", invalid_device: "17.5", category_required: "5.3", payment_reference_required: "9.4", payment_total_mismatch: "9.4",
  last_owner_cannot_be_removed: "16.2", principal_owner_must_stay_owner: "16.2", owner_role_must_be_org_wide: "16.2", principal_owner_protected: "16.2",
  stock_changed_since_loaded: "6.6", map_all_items_to_products_before_verifying: "8.3", not_authenticated: "2.2",
};

export function buildHelpSearchIndex(articles: HelpArticle[], platform: HelpPlatform): HelpSearchIndex {
  const docs: HelpSearchDoc[] = [];
  const byManual = new Map(articles.filter((a) => a.manual).map((a) => [a.manual, a.slug]));
  for (const m of HELP_MODULES) docs.push({ id: `module:${m.id}`, kind: "module", title: m.title, text: m.description, module: m.id });
  for (const a of articles) {
    docs.push({ id: `article:${a.slug}`, kind: "article", title: a.title, text: `${a.summary} ${blocksText(a.blocks)}`, module: a.module, article: a.slug, keywords: a.keywords });
    // Sub-headings get their own results so a search can land on the right part of a long article.
    let current: { title: string; parts: string[] } | null = null;
    const flush = () => { if (current) docs.push({ id: `section:${a.slug}#${slugify(current.title)}`, kind: "section", title: `${a.title} › ${current.title}`, text: current.parts.join(" "), module: a.module, article: a.slug, anchor: slugify(current.title) }); };
    for (const b of a.blocks) {
      if (b.t === "h3") { flush(); current = { title: b.text, parts: [] }; } else if (current) current.parts.push(blocksText([b]));
    }
    flush();
  }
  for (const t of HELP_TOURS.filter((x) => x.platform === platform)) {
    docs.push({ id: `tour:${t.id}`, kind: "tour", title: `Show me: ${t.title}`, text: t.steps.map((s) => `${s.title}. ${s.body}`).join(" "), module: t.module, tour: t.id, article: byManual.get(t.article) });
  }
  for (const i of HELP_ISSUES) docs.push({ id: `issue:${i.id}`, kind: "issue", title: i.problem, text: plainText(i.answer), module: i.module, article: "troubleshooting-and-faq", anchor: i.id });
  for (const f of HELP_FAQS) docs.push({ id: `faq:${f.id}`, kind: "faq", title: f.question, text: plainText(f.answer), module: f.module, article: "frequently-asked-questions", anchor: f.id });
  for (const [token, message] of Object.entries(ERROR_MESSAGES)) {
    const n = ERROR_ARTICLE[token];
    docs.push({ id: `error:${token}`, kind: "error", title: message, text: token.replace(/_/g, " "), article: n ? byManual.get(n) ?? byManual.get(n.split(".")[0]!) : undefined, keywords: ["error", "message"] });
  }
  for (const [labels, text] of HELP_TEXT) {
    const [first, ...rest] = labels.split("|");
    docs.push({ id: `field:${slugify(labels)}`, kind: "field", title: first!, text, keywords: rest });
  }
  for (const g of GLOSSARY) docs.push({ id: `glossary:${slugify(g.term)}`, kind: "glossary", title: plainText(g.term), text: plainText(g.meaning), article: "glossary", anchor: slugify(plainText(g.term)) });

  const seen = new Set<string>();
  const items = docs.filter((d) => !seen.has(d.id) && seen.add(d.id)).map((doc) => ({ doc, weights: weigh(doc), title: doc.title.toLowerCase(), plain: doc.text }));
  const vocab = [...new Set(items.flatMap((i) => [...i.weights.keys()]))];
  const titles = [...new Set(items.filter((i) => ["article", "tour", "issue", "faq"].includes(i.doc.kind)).map((i) => i.doc.title))];
  return { items, vocab, titles };
}

// ───────────────────────────────────────── matching
function editDistanceWithin(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      rowMin = Math.min(rowMin, cur[j]!);
    }
    if (rowMin > max) return false;
    prev = cur;
  }
  return prev[b.length]! <= max;
}

/** Vocabulary terms a query word can stand for, with how strongly. */
function expand(q: string, vocab: string[]): Map<string, number> {
  const out = new Map<string, number>();
  const put = (t: string, w: number) => out.set(t, Math.max(out.get(t) ?? 0, w));
  put(q, 1);
  for (const s of SYNONYMS[q] ?? []) put(s, 0.75);
  for (const v of vocab) {
    if (v === q) continue;
    if (q.length >= 3 && v.startsWith(q)) put(v, 0.8);
    else if (v.length >= 4 && q.startsWith(v)) put(v, 0.7);
    else if (q.length >= 4 && v.length >= 4 && editDistanceWithin(q, v, q.length >= 8 ? 2 : 1)) put(v, q.length >= 5 ? 0.55 : 0.45);
  }
  // Synonyms of a prefix/typo match also count (e.g. "medicin" → "medicine" → "product").
  for (const [t, w] of [...out]) for (const s of SYNONYMS[t] ?? []) put(s, Math.min(w, 0.6));
  return out;
}

const KIND_BOOST: Record<HelpSearchKind, number> = { module: 1.3, article: 1.25, section: 1, tour: 1.15, issue: 1.15, faq: 1.1, error: 1.05, field: 0.85, glossary: 0.9 };

function snippetOf(text: string, terms: string[], max = 170): string {
  const lower = text.toLowerCase();
  let at = -1;
  for (const t of terms) { const i = lower.indexOf(t); if (i >= 0 && (at < 0 || i < at)) at = i; }
  if (at < 0 || text.length <= max) return text.length <= max ? text : text.slice(0, max).replace(/\s+\S*$/, "") + "…";
  const start = Math.max(0, at - 50);
  const s = text.slice(start, start + max).replace(/^\S*\s/, "").replace(/\s+\S*$/, "");
  return (start > 0 ? "…" : "") + s + (start + max < text.length ? "…" : "");
}

export function searchHelp(index: HelpSearchIndex, query: string, opts: { limit?: number; kinds?: HelpSearchKind[]; module?: string } = {}): HelpSearchHit[] {
  const words = tokenize(query);
  if (!words.length) return [];
  const expansions = words.map((w) => expand(w, index.vocab));
  const phrase = query.toLowerCase().trim();
  const hits: HelpSearchHit[] = [];
  for (const it of index.items) {
    if (opts.kinds && !opts.kinds.includes(it.doc.kind)) continue;
    if (opts.module && it.doc.module !== opts.module) continue;
    let score = 0; let matched = 0;
    for (const ex of expansions) {
      let best = 0;
      for (const [term, w] of ex) { const f = it.weights.get(term); if (f) best = Math.max(best, f * w); }
      if (best > 0) { matched++; score += best; }
    }
    if (!matched || matched < Math.ceil(words.length * 0.6)) continue;
    score *= (matched / words.length) ** 2 * KIND_BOOST[it.doc.kind];
    if (phrase.length > 3 && it.title.includes(phrase)) score += 8;
    else if (phrase.length > 3 && it.plain.toLowerCase().includes(phrase)) score += 3;
    const terms = expansions.flatMap((e) => [...e.keys()]).filter((t) => t.length > 2);
    hits.push({ doc: it.doc, score, snippet: snippetOf(it.plain, [phrase, ...terms]) });
  }
  hits.sort((a, b) => b.score - a.score || a.doc.title.localeCompare(b.doc.title));
  // A section result is redundant when its whole article already ranks above it.
  const shown = new Set<string>();
  const out: HelpSearchHit[] = [];
  for (const h of hits) {
    if (h.doc.kind === "section" && shown.has(h.doc.article!) && out.length > 3) continue;
    if (h.doc.kind === "article") shown.add(h.doc.article!);
    out.push(h);
    if (out.length >= (opts.limit ?? 30)) break;
  }
  return out;
}

/** Titles to suggest while the user types. */
export function suggestHelp(index: HelpSearchIndex, query: string, limit = 6): string[] {
  const q = query.toLowerCase().trim();
  if (q.length < 2) return [];
  const starts = index.titles.filter((t) => t.toLowerCase().startsWith(q));
  const contains = index.titles.filter((t) => !t.toLowerCase().startsWith(q) && t.toLowerCase().includes(q));
  const fromSearch = q.length >= 3 ? searchHelp(index, q, { limit: limit * 2, kinds: ["article", "tour", "issue", "faq"] }).map((h) => h.doc.title) : [];
  return [...new Set([...starts, ...contains, ...fromSearch])].slice(0, limit);
}
