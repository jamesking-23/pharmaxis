import { describe, expect, it } from "vitest";
import figures from "../../../apps/web/public/help/figures.json";
import {
  GLOSSARY, HELP_FAQS, HELP_ISSUES, HELP_MODULES, HELP_TOURS, MANUAL_ARTICLES, MANUAL_FIGURES, articleForSection, buildHelpSearchIndex,
  helpModuleForRoute, mergeHelpArticles, parseManagedBody, redactText, sanitizeRoute, searchHelp, suggestHelp, describeDiagnostics,
} from "../src/help-center";
import { MANUAL_CHAPTERS } from "../src/help-center/manual-content";

const web = buildHelpSearchIndex(MANUAL_ARTICLES, "web");
const android = buildHelpSearchIndex(MANUAL_ARTICLES, "android");
const top = (q: string, n = 3, idx = web) => searchHelp(idx, q, { limit: n }).map((h) => h.doc);

describe("help content comes from the manual", () => {
  it("maps every manual chapter to a module and gives every module articles", () => {
    const mapped = new Set(HELP_MODULES.flatMap((m) => m.chapters));
    for (const c of MANUAL_CHAPTERS) expect(mapped.has(c.number), `chapter ${c.number} ${c.title}`).toBe(true);
    for (const m of HELP_MODULES) expect(MANUAL_ARTICLES.some((a) => a.module === m.id), m.id).toBe(true);
  });

  it("has unique slugs, real summaries, and a screenshot file for every figure", () => {
    const slugs = MANUAL_ARTICLES.map((a) => a.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const a of MANUAL_ARTICLES) expect(a.summary.length, a.slug).toBeGreaterThan(10);
    for (const f of MANUAL_FIGURES) expect((figures as Record<string, unknown>)[f], f).toBeTruthy();
  });

  it("extracts troubleshooting, FAQs and the glossary", () => {
    expect(HELP_ISSUES.length).toBeGreaterThanOrEqual(15);
    expect(HELP_FAQS.length).toBeGreaterThanOrEqual(5);
    expect(GLOSSARY.find((g) => g.term === "FEFO")?.meaning).toMatch(/first expiry/i);
  });

  it("links every tour to an existing article and module", () => {
    for (const t of HELP_TOURS) {
      expect(articleForSection(t.article), t.id).toBeTruthy();
      expect(HELP_MODULES.some((m) => m.id === t.module), t.id).toBe(true);
      expect(t.steps.length).toBeGreaterThan(1);
      if (t.platform === "android") for (const s of t.steps) expect(s.screen, t.id).toBeTruthy();
    }
    expect(MANUAL_ARTICLES.find((a) => a.manual === "7.3")!.tours).toContain("web-create-purchase-order");
  });
});

describe("search", () => {
  it("finds how-to articles from plain questions", () => {
    expect(top("How do I create a purchase order?", 3).map((d) => d.article)).toContain("creating-a-purchase-order");
    expect(top("add a new product", 3).some((d) => d.article === "adding-a-product")).toBe(true);
    expect(top("refund", 3).some((d) => d.article === "refunds-and-reversals")).toBe(true);
  });

  it("tolerates typos, other words and partial words", () => {
    expect(top("purchse ordr", 5).some((d) => d.article === "creating-a-purchase-order")).toBe(true);
    expect(top("register drug", 5).some((d) => d.article === "adding-a-product")).toBe(true);
    expect(top("momo payment", 5).some((d) => d.article === "taking-payment")).toBe(true);
    expect(top("stockt", 5).some((d) => d.article === "stocktakes")).toBe(true);
    expect(top("customer return medicine", 6).some((d) => d.article === "refunds-and-reversals")).toBe(true);
  });

  it("finds error messages, troubleshooting, field help and glossary terms", () => {
    expect(top("not enough sellable stock", 3)[0]).toMatchObject({ kind: "error", article: "stock-overview" });
    expect(top("PIN locked", 3).some((d) => d.kind === "issue")).toBe(true);
    expect(top("opening float", 5).some((d) => d.kind === "field")).toBe(true);
    expect(top("FEFO", 5).some((d) => d.kind === "glossary")).toBe(true);
  });

  it("offers tours for the platform in use only", () => {
    expect(top("show me purchase order", 5).some((d) => d.tour === "web-create-purchase-order")).toBe(true);
    expect(searchHelp(android, "purchase order", { kinds: ["tour"] }).some((h) => h.doc.tour === "web-create-purchase-order")).toBe(false);
    expect(searchHelp(android, "sell", { kinds: ["tour"] })[0]?.doc.tour).toBe("android-make-a-sale");
  });

  it("returns nothing for empty queries and suggests titles while typing", () => {
    expect(searchHelp(web, "  the of ")).toEqual([]);
    expect(suggestHelp(web, "recei")).toEqual(expect.arrayContaining(["Receiving goods"]));
  });
});

describe("contextual help", () => {
  it("picks the module of the current page", () => {
    expect(helpModuleForRoute("/inventory/products/123")?.id).toBe("products");
    expect(helpModuleForRoute("/inventory/stocktakes")?.id).toBe("inventory");
    expect(helpModuleForRoute("/purchasing/orders/new?x=1")?.id).toBe("purchasing");
    expect(helpModuleForRoute("/pos")?.id).toBe("pos");
    expect(helpModuleForRoute("/settings/daily-report")?.id).toBe("settings");
    expect(helpModuleForRoute("/nowhere")).toBeUndefined();
    expect(helpModuleForRoute("/(tabs)/inventory", "android")?.id).toBe("inventory");
    expect(helpModuleForRoute("/product/abc", "android")?.id).toBe("products");
    expect(helpModuleForRoute("/", "android")?.id).toBe("dashboard");
  });
});

describe("diagnostics never carry personal data", () => {
  it("removes record ids and query strings from routes", () => {
    expect(sanitizeRoute("/customers/3f2c7a10-1111-4222-8333-944455556666?tab=rx#x")).toBe("/customers/:id");
    expect(sanitizeRoute("/(tabs)/sale/123456")).toBe("/sale/:n");
  });

  it("redacts emails, phone numbers, tokens and passwords from text", () => {
    const s = redactText("Failed for jane@clinic.ug +256 772 123456 password=hunter2 Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghij");
    expect(s).not.toMatch(/jane|772|hunter2|eyJ/);
    expect(s).toContain("[email]");
  });

  it("describes exactly what will be sent", () => {
    const rows = describeDiagnostics({ platform: "web", app_version: "0.1.0", route: "/pos", client_time: "2026-12-08T10:00:00Z", recent_errors: [] });
    expect(rows).toEqual(expect.arrayContaining([["App", "Web app 0.1.0"], ["Page", "/pos"], ["Recent error messages", "None"]]));
  });
});

describe("editor-managed content", () => {
  const row = (over: Record<string, unknown>) => ({ slug: "x", module: "inventory", kind: "article" as const, title: "T", summary: "S", body: "", steps: [], keywords: [], status: "published" as const, outdated_note: null, updated_at: "2026-12-08", ...over });

  it("overrides, hides, marks outdated and adds articles; drafts stay out", () => {
    const merged = mergeHelpArticles([
      row({ slug: "stocktakes", title: "Stocktakes (updated)", body: "New text." }),
      row({ slug: "transfers-between-branches", status: "hidden" }),
      row({ slug: "expiry-management", title: "Expiry management", status: "outdated", outdated_note: "Changing in v1.1" }),
      row({ slug: "printing-shelf-labels", title: "Printing shelf labels", body: "1. Open\n2. Print" }),
      row({ slug: "secret-draft", status: "draft" }),
    ]);
    const by = (s: string) => merged.find((a) => a.slug === s);
    expect(by("stocktakes")).toMatchObject({ title: "Stocktakes (updated)", source: "managed", manual: "6.7" });
    expect(by("transfers-between-branches")).toBeUndefined();
    expect(by("expiry-management")?.outdated).toBe("Changing in v1.1");
    expect(by("expiry-management")?.blocks.length).toBeGreaterThan(1);
    expect(by("printing-shelf-labels")?.blocks).toEqual([{ t: "steps", items: ["Open", "Print"] }]);
    expect(by("secret-draft")).toBeUndefined();
    expect(mergeHelpArticles([row({ slug: "secret-draft", status: "draft" })], true).some((a) => a.slug === "secret-draft")).toBe(true);
  });

  it("parses the editor's simple formatting", () => {
    expect(parseManagedBody("## Before you start\nCheck stock.\n\n- One\n- Two\n\n> Note this\n\n! Careful")).toEqual([
      { t: "h3", text: "Before you start" }, { t: "p", text: "Check stock." }, { t: "bullets", items: ["One", "Two"] },
      { t: "callout", kind: "note", title: "", lines: ["Note this"] }, { t: "callout", kind: "warn", title: "", lines: ["Careful"] },
    ]);
  });
});
