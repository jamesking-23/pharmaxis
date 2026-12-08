"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, BookOpen, ChevronRight, LifeBuoy, MessageSquareWarning, MousePointerClick, Inbox, X } from "lucide-react";
import {
  HELP_TOURS, MANUAL_ARTICLES, helpModule, helpModuleForRoute, mergeHelpArticles, sanitizeRoute,
  type HelpArticle, type ManagedArticleRow,
} from "@pharmaxis/core/help-center";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { HelpSearch } from "./search";
import { ModuleIcon } from "./module-icon";

/** Slide-over with help for the current page: search, the module's articles, its guided tours and support. */
export function HelpPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pathname = usePathname() ?? "/";
  const [articles, setArticles] = useState<HelpArticle[]>(MANUAL_ARTICLES);
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);

  useEffect(() => {
    let live = true;
    void getBrowserSupabase().from("help_articles")
      .select("slug, module, kind, title, summary, body, steps, keywords, status, outdated_note, updated_at")
      .then(({ data }) => { if (live && data?.length) setArticles(mergeHelpArticles(data as ManagedArticleRow[])); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement;
    const t = setTimeout(() => panelRef.current?.querySelector<HTMLInputElement>("input[type=search], input")?.focus(), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); onClose(); }
      if (e.key === "Tab" && panelRef.current) {
        const f = [...panelRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input, [tabindex]:not([tabindex='-1'])")].filter((x) => x.offsetParent);
        if (!f.length) return;
        const first = f[0]!, last = f[f.length - 1]!;
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => { clearTimeout(t); window.removeEventListener("keydown", onKey); (opener.current as HTMLElement | null)?.focus?.(); };
  }, [open, onClose]);

  const onHelp = pathname.startsWith("/help");
  const mod = onHelp ? undefined : helpModuleForRoute(pathname, "web");
  const modArticles = useMemo(() => (mod ? articles.filter((a) => a.module === mod.id).slice(0, 6) : []), [articles, mod]);
  const tours = useMemo(() => {
    const here = HELP_TOURS.filter((t) => t.platform === "web" && (pathname === t.route || (mod && t.module === mod.id)));
    return here.length ? here : HELP_TOURS.filter((t) => t.platform === "web" && t.id === "web-find-your-way");
  }, [pathname, mod]);
  const reportHref = `/help/report?${new URLSearchParams({ ...(mod ? { module: mod.id } : {}), from: sanitizeRoute(pathname) })}`;

  if (!open) return null;
  // Portalled to <body>: the header's backdrop blur would otherwise trap a fixed panel inside it.
  return createPortal(
    <div className="no-print fixed inset-0 z-[60]">
      <button type="button" aria-label="Close help" tabIndex={-1} onClick={onClose} className="absolute inset-0 animate-fade-in bg-forest-950/40 backdrop-blur-[2px]" />
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="help-panel-title"
        className="absolute inset-y-0 right-0 flex w-full max-w-md animate-slide-in-right flex-col bg-paper shadow-pop">
        <header className="relative overflow-hidden bg-forest-900 px-5 pb-5 pt-4 text-ivory">
          <div aria-hidden className="pointer-events-none absolute -right-10 -top-16 size-48 rounded-full bg-gold-500/10 blur-2xl" />
          <div className="flex items-center gap-2">
            <LifeBuoy className="size-4 text-gold-300" aria-hidden />
            <p className="text-2xs font-semibold uppercase tracking-[0.14em] text-gold-300">Help & Support</p>
            <button ref={closeRef} type="button" onClick={onClose} aria-label="Close help" className="ml-auto rounded p-1.5 text-ivory/70 hover:bg-white/10 hover:text-ivory"><X className="size-4" /></button>
          </div>
          <h2 id="help-panel-title" className="display mt-2 text-2xl leading-tight">{mod ? `Help with ${mod.title}` : "How can we help you?"}</h2>
          {mod && <p className="mt-1 text-sm text-ivory/70">{mod.description}</p>}
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          <HelpSearch articles={articles} size="md" onNavigate={onClose} module={mod?.id} placeholder={mod ? `Search help — e.g. ${mod.title.toLowerCase()}…` : "Search help…"} />

          {mod && modArticles.length > 0 && (
            <section>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="eyebrow">On this topic</h3>
                <Link href={`/help/${mod.id}`} onClick={onClose} className="text-xs font-semibold text-brand-700 hover:underline">All {mod.title} help</Link>
              </div>
              <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
                {modArticles.map((a) => (
                  <li key={a.slug}>
                    <Link href={`/help/article/${a.slug}`} onClick={onClose} className="group flex items-center gap-3 px-3.5 py-2.5 text-sm hover:bg-cloud">
                      <BookOpen className="size-4 shrink-0 text-brand-600" aria-hidden />
                      <span className="min-w-0 flex-1 truncate text-ink">{a.title}</span>
                      <ChevronRight className="size-4 text-faint group-hover:text-brand-700" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {tours.length > 0 && (
            <section>
              <h3 className="eyebrow mb-2">Show me how</h3>
              <ul className="space-y-2">
                {tours.map((t) => (
                  <li key={t.id}>
                    <Link href={`${t.route}?tour=${t.id}`} onClick={onClose} prefetch={false}
                      className="group flex items-center gap-3 rounded-xl border border-gold-500/30 bg-gold-50/60 px-3.5 py-3 text-sm hover:border-gold-500/60">
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white text-gold-700 shadow-card"><MousePointerClick className="size-4" /></span>
                      <span className="min-w-0 flex-1"><span className="block font-semibold text-ink">{t.title}</span><span className="block text-xs text-muted">{t.steps.length} steps · guided tour on the real screen</span></span>
                      <ArrowRight className="size-4 text-gold-700 transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h3 className="eyebrow mb-2">Still need help?</h3>
            <div className="grid grid-cols-2 gap-2">
              <Link href={reportHref} onClick={onClose} className="flex flex-col gap-1 rounded-xl border border-line bg-white p-3 text-sm hover:border-brand-600/40">
                <MessageSquareWarning className="size-4 text-brand-700" aria-hidden /><span className="font-semibold text-ink">Report a problem</span><span className="text-xs text-muted">Sent to PharmAxis support</span>
              </Link>
              <Link href="/help/requests" onClick={onClose} className="flex flex-col gap-1 rounded-xl border border-line bg-white p-3 text-sm hover:border-brand-600/40">
                <Inbox className="size-4 text-brand-700" aria-hidden /><span className="font-semibold text-ink">My requests</span><span className="text-xs text-muted">Replies and status</span>
              </Link>
            </div>
            <Link href={mod ? `/help/${mod.id}` : "/help"} onClick={onClose} className="mt-3 flex items-center justify-center gap-2 rounded-xl bg-forest-900 px-4 py-2.5 text-sm font-semibold text-ivory hover:bg-forest-800">
              {mod ? <ModuleIcon icon={helpModule(mod.id)?.icon ?? "book"} className="size-4 text-gold-300" /> : <LifeBuoy className="size-4 text-gold-300" />}
              Open the Help Centre
            </Link>
          </section>
        </div>
        <p className="border-t border-line px-5 py-2.5 text-center text-2xs text-muted">Press <kbd className="rounded border border-line bg-white px-1">?</kbd> on any page to open help · <kbd className="rounded border border-line bg-white px-1">Esc</kbd> to close</p>
      </div>
    </div>,
    document.body,
  );
}
