"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowRight, BookOpen, CircleAlert, Compass, FileQuestion, Lightbulb, MousePointerClick, Search, SpellCheck, Wrench, X } from "lucide-react";
import {
  HELP_SEARCH_KIND_LABELS, buildHelpSearchIndex, helpModule, helpTour, searchHelp, suggestHelp,
  type HelpArticle, type HelpSearchHit, type HelpSearchKind,
} from "@pharmaxis/core/help-center";
import { cn } from "@/components/ui/cn";
import { SuggestTopicButton } from "./suggest-topic";

const KIND_ICON: Record<HelpSearchKind, typeof BookOpen> = {
  module: Compass, article: BookOpen, section: BookOpen, tour: MousePointerClick, issue: Wrench, faq: FileQuestion, error: CircleAlert, field: SpellCheck, glossary: Lightbulb,
};

export function hitHref(h: HelpSearchHit): string | undefined {
  const d = h.doc;
  if (d.kind === "tour" && d.tour) { const t = helpTour(d.tour); return t ? `${t.route}?tour=${t.id}` : undefined; }
  if (d.kind === "module" && d.module) return `/help/${d.module}`;
  if (d.article) return `/help/article/${d.article}${d.anchor ? `#${d.anchor}` : ""}`;
  return undefined;
}

const STOP = new Set(["how", "the", "and", "can", "what", "why", "does", "for", "you", "with", "from", "this", "that", "are", "not", "was", "when", "where", "who", "which"]);

function Highlight({ text, query }: { text: string; query: string }) {
  const words = query.toLowerCase().split(/\W+/).filter((w) => w.length > 2 && !STOP.has(w));
  if (!words.length) return <>{text}</>;
  const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  return <>{text.split(re).map((p, i) => (i % 2 ? <mark key={i} className="rounded-sm bg-gold-100 text-ink">{p}</mark> : p))}</>;
}

const ORDER: HelpSearchKind[] = ["module", "article", "section", "tour", "issue", "faq", "error", "field", "glossary"];

export function HelpSearch({
  articles, autoFocus, initialQuery = "", onNavigate, size = "lg", module, placeholder,
}: {
  articles: HelpArticle[];
  autoFocus?: boolean;
  initialQuery?: string;
  onNavigate?: () => void;
  size?: "lg" | "md";
  /** Limit results to one module. */
  module?: string;
  placeholder?: string;
}) {
  const router = useRouter();
  const index = useMemo(() => buildHelpSearchIndex(articles, "web"), [articles]);
  const [query, setQuery] = useState(initialQuery);
  const deferred = useDeferredValue(query);
  // The highlighted result belongs to one query; typing something new resets it without an effect.
  const [activeFor, setActiveFor] = useState<{ q: string; i: number }>({ q: "", i: -1 });
  const active = activeFor.q === deferred ? activeFor.i : -1;
  const setActive = (f: (a: number) => number) => setActiveFor({ q: deferred, i: f(active) });
  const [showSuggest, setShowSuggest] = useState(false);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const hits = useMemo(() => (deferred.trim().length >= 2 ? searchHelp(index, deferred, { limit: 40, module }) : []), [index, deferred, module]);
  const suggestions = useMemo(() => (showSuggest ? suggestHelp(index, query) : []).filter((s) => s.toLowerCase() !== query.toLowerCase().trim()), [index, query, showSuggest]);
  const flat = hits;
  const groups = ORDER.map((k) => ({ kind: k, hits: hits.filter((h) => h.doc.kind === k || (k === "article" && h.doc.kind === "section")) }))
    .filter((g) => g.kind !== "section" && g.hits.length);
  // Long groups show the best few; "Show more" expands one group for the current query.
  const [moreFor, setMoreFor] = useState<{ q: string; kind: HelpSearchKind } | null>(null);
  const limitOf = (k: HelpSearchKind) => (moreFor?.q === deferred && moreFor.kind === k ? 30 : k === "article" ? 5 : 4);
  const ordered = groups.flatMap((g) => g.hits.slice(0, limitOf(g.kind)));
  useEffect(() => { if (autoFocus) inputRef.current?.focus(); }, [autoFocus]);

  const go = (h: HelpSearchHit) => {
    const href = hitHref(h);
    if (!href) return;
    onNavigate?.();
    router.push(href);
  };

  return (
    <div className="relative">
      <div className="relative">
        <Search className={cn("pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-gold-600", size === "lg" ? "size-5" : "size-4")} aria-hidden />
        <input
          ref={inputRef}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          role="combobox"
          aria-expanded={hits.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-label="Search help"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setShowSuggest(true); }}
          onBlur={() => setTimeout(() => setShowSuggest(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setShowSuggest(false); setActive((a) => Math.min(a + 1, ordered.length - 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, -1)); }
            else if (e.key === "Enter" && active >= 0 && ordered[active]) { e.preventDefault(); go(ordered[active]!); }
            else if (e.key === "Escape") { setQuery(""); setShowSuggest(false); }
          }}
          placeholder={placeholder ?? "Search for a task, a question or an error message…"}
          className={cn(
            "w-full rounded-xl border border-line-strong bg-white pr-10 text-ink shadow-card transition-[border-color,box-shadow] placeholder:text-faint focus:border-brand-600 focus:outline-none focus:ring-4 focus:ring-brand-600/10",
            size === "lg" ? "h-14 pl-12 text-base" : "h-11 pl-10 text-sm",
          )}
        />
        {query && (
          <button type="button" onClick={() => { setQuery(""); inputRef.current?.focus(); }} className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-faint hover:text-ink" aria-label="Clear search">
            <X className="size-4" />
          </button>
        )}
      </div>

      {suggestions.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Suggestions">
          {suggestions.map((s) => (
            <button key={s} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { setQuery(s); setShowSuggest(false); }}
              className="rounded-full border border-line bg-white px-2.5 py-1 text-xs text-ink-2 hover:border-gold-500 hover:bg-gold-50">{s}</button>
          ))}
        </div>
      )}

      <div id={listId} role="listbox" aria-label="Help results" className="mt-3">
        {deferred.trim().length >= 2 && hits.length === 0 && (
          <div className="rounded-xl border border-dashed border-line-strong bg-white p-6 text-center">
            <p className="font-semibold text-ink">No help found for “{deferred.trim()}”</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-muted">Try fewer or different words — for example the name of the page or the button — or browse the modules below.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <SuggestTopicButton topic={deferred.trim()} />
              <Link href={`/help/report?subject=${encodeURIComponent(deferred.trim())}`} onClick={onNavigate} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-700 px-3 text-sm font-semibold text-white hover:bg-brand-800">Ask support <ArrowRight className="size-3.5" /></Link>
            </div>
          </div>
        )}
        {groups.map((g) => (
          <section key={g.kind} className="mb-4">
            <h3 className="eyebrow mb-1.5 px-1">{HELP_SEARCH_KIND_LABELS[g.kind]} <span className="text-faint">· {g.hits.length}</span></h3>
            <ul className="overflow-hidden rounded-xl border border-line bg-white shadow-card">
              {g.hits.slice(0, limitOf(g.kind)).map((h) => {
                const idx = ordered.indexOf(h);
                const href = hitHref(h);
                const Icon = KIND_ICON[h.doc.kind];
                const mod = helpModule(h.doc.module);
                const body = (
                  <>
                    <Icon className="mt-0.5 size-4 shrink-0 text-gold-600" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-ink"><Highlight text={h.doc.title} query={deferred} /></span>
                      <span className="mt-0.5 block text-[0.8125rem] leading-snug text-muted"><Highlight text={h.snippet} query={deferred} /></span>
                      {mod && h.doc.kind !== "module" && <span className="mt-1 inline-block text-2xs font-semibold uppercase tracking-wide text-brand-600">{mod.title}</span>}
                    </span>
                    {href && <ArrowRight className="mt-0.5 size-4 shrink-0 text-faint" aria-hidden />}
                  </>
                );
                return (
                  <li key={h.doc.id} role="option" aria-selected={idx === active} className={cn("border-b border-line last:border-b-0", idx === active && "bg-gold-50")}>
                    {href
                      ? <Link href={href} onClick={onNavigate} className="flex items-start gap-3 px-4 py-3 hover:bg-cloud">{body}</Link>
                      : <div className="flex items-start gap-3 px-4 py-3">{body}</div>}
                  </li>
                );
              })}
            </ul>
            {g.hits.length > limitOf(g.kind) && (
              <button type="button" onClick={() => setMoreFor({ q: deferred, kind: g.kind })} className="mt-1.5 rounded-md bg-white/95 px-3 py-1 text-xs font-semibold text-brand-700 shadow-card hover:bg-white">
                Show {Math.min(g.hits.length, 30) - limitOf(g.kind)} more
              </button>
            )}
          </section>
        ))}
        {flat.length > 0 && <div className="inline-block rounded-lg bg-white/95 px-3 py-2 text-xs text-muted shadow-card">Not what you need? <SuggestTopicButton topic={deferred.trim()} variant="link" /> or <Link href="/help/report" onClick={onNavigate} className="font-medium text-brand-700 hover:underline">ask support</Link>.</div>}
      </div>
    </div>
  );
}
