import Link from "next/link";
import { ArrowRight, BookMarked, Download, FileWarning, Headset, MousePointerClick, Wrench } from "lucide-react";
import { HELP_FAQS, HELP_MODULES, HELP_TOURS, MANUAL_VERSION, articleForSection } from "@pharmaxis/core/help-center";
import { requireContext } from "@/lib/session";
import { getHelpArticles, getPlatformRole, canSupport, APP_VERSION } from "@/lib/help";
import { getServerSupabase } from "@/lib/supabase/server";
import { HelpHero, HelpNav } from "@/components/help/chrome";
import { HelpSearch } from "@/components/help/search";
import { ModuleIcon } from "@/components/help/module-icon";
import { RecentlyViewed } from "@/components/help/recent";
import { RichText } from "@/components/help/blocks";
import { TourLink } from "@/components/help/tour-link";

export const metadata = { title: "Help & Support" };

const GROUPS = [
  { id: "operations", title: "Daily operations" },
  { id: "management", title: "Managing the business" },
  { id: "basics", title: "Getting started" },
  { id: "platform", title: "App, offline & account" },
] as const;

/** Common tasks, by manual section. */
const COMMON = ["9.3", "5.3", "7.3", "7.5", "9.8", "6.7", "9.2", "16.1", "5.5", "8.2"];

export default async function HelpHome({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const [{ q }, ctx, articles, role] = await Promise.all([searchParams, requireContext(), getHelpArticles(), getPlatformRole()]);
  const supabase = await getServerSupabase();
  const { data: mine } = await supabase.rpc("list_support_tickets", { p_scope: "mine", p_org: undefined, p_status: "active" });
  const openCount = Array.isArray(mine) ? mine.length : 0;
  const counts = Object.fromEntries(HELP_MODULES.map((m) => [m.id, articles.filter((a) => a.module === m.id).length]));
  const common = COMMON.map((n) => articleForSection(n, articles)).filter((a): a is NonNullable<typeof a> => !!a);
  const tours = HELP_TOURS.filter((t) => t.platform === "web");
  const lite = articles.map((a) => ({ slug: a.slug, title: a.title, module: a.module }));

  return (
    <div className="mx-auto max-w-6xl">
      <HelpHero title="How can we help you?">
        <p className="mt-2 max-w-2xl text-sm text-ivory/80">Search the PharmAxis guides, troubleshooting, error messages and the user manual — or get help from the support team.</p>
        <div className="mt-6 max-w-3xl [&_section_h3]:text-gold-300 [&_p.text-xs]:text-ivory/70 [&_p.text-xs_a]:text-gold-300 [&_p.text-xs_button]:text-gold-300">
          <HelpSearch articles={articles} autoFocus initialQuery={q ?? ""} />
        </div>
        <div className="mt-5 flex flex-wrap gap-2 text-sm">
          <Link href="/help/report" className="inline-flex items-center gap-1.5 rounded-full bg-gold-500 px-3.5 py-1.5 font-semibold text-forest-950 hover:bg-gold-300"><FileWarning className="size-4" />Report a problem</Link>
          <Link href="/help/requests" className="inline-flex items-center gap-1.5 rounded-full border border-ivory/25 px-3.5 py-1.5 font-medium text-ivory hover:bg-white/10">My requests{openCount ? ` · ${openCount} open` : ""}</Link>
          <Link href="/help/troubleshooting" className="inline-flex items-center gap-1.5 rounded-full border border-ivory/25 px-3.5 py-1.5 font-medium text-ivory hover:bg-white/10"><Wrench className="size-4" />Troubleshooting</Link>
          <Link href="/help/contact" className="inline-flex items-center gap-1.5 rounded-full border border-ivory/25 px-3.5 py-1.5 font-medium text-ivory hover:bg-white/10"><Headset className="size-4" />Contact support</Link>
        </div>
      </HelpHero>
      <HelpNav active="home" staff={canSupport(role) || role === "editor"} openCount={openCount} />

      <RecentlyViewed articles={lite} />

      <section aria-labelledby="common" className="mb-10">
        <h2 id="common" className="display mb-3 text-2xl text-ink">Common tasks</h2>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {common.map((a) => (
            <li key={a.slug}>
              <Link href={`/help/article/${a.slug}`} className="group flex h-full items-start gap-3 rounded-xl border border-line bg-white px-4 py-3 shadow-card transition-colors hover:border-gold-500">
                <ModuleIcon icon={HELP_MODULES.find((m) => m.id === a.module)?.icon ?? "compass"} className="mt-0.5 size-4 shrink-0 text-gold-600" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-ink group-hover:text-brand-700">{a.title}</span>
                  <span className="line-clamp-2 text-xs text-muted">{a.summary}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="modules" className="mb-10">
        <h2 id="modules" className="display mb-1 text-2xl text-ink">Browse by module</h2>
        <p className="mb-4 text-sm text-muted">Each module follows the menu of the app. Open one to see everything it does, step by step.</p>
        {GROUPS.map((g) => (
          <div key={g.id} className="mb-5">
            <h3 className="eyebrow mb-2">{g.title}</h3>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {HELP_MODULES.filter((m) => m.group === g.id).map((m) => (
                <li key={m.id}>
                  <Link href={`/help/${m.id}`} className="group flex h-full gap-3.5 rounded-xl border border-line bg-white p-4 shadow-card transition-[border-color,transform] hover:-translate-y-0.5 hover:border-gold-500">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 ring-1 ring-brand-100 group-hover:bg-forest-900 group-hover:text-gold-300"><ModuleIcon icon={m.icon} className="size-5" /></span>
                    <span className="min-w-0">
                      <span className="block font-semibold text-ink">{m.title}</span>
                      <span className="mt-0.5 block text-xs leading-snug text-muted">{m.description}</span>
                      <span className="mt-1.5 block text-2xs font-semibold uppercase tracking-wide text-gold-700">{counts[m.id]} articles</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section aria-labelledby="tours" className="mb-10">
        <h2 id="tours" className="display mb-1 text-2xl text-ink">Show me how</h2>
        <p className="mb-4 text-sm text-muted">Guided tours open the real page and point at each button and field in turn. They never save, sell or post anything.</p>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {tours.map((t) => {
            const allowed = !t.needs || t.needs.some((p) => ctx.canAnywhere(p as never));
            return (
              <li key={t.id} className="flex flex-col rounded-xl border border-line bg-white p-4 shadow-card">
                <MousePointerClick className="size-5 text-gold-600" aria-hidden />
                <p className="mt-2 flex-1 text-sm font-semibold text-ink">{t.title}</p>
                <p className="mt-0.5 text-xs text-muted">{t.steps.length} steps</p>
                {allowed
                  ? <TourLink tour={t.id} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">Start tour <ArrowRight className="size-3.5" /></TourLink>
                  : <p className="mt-3 text-xs text-muted">Your role doesn’t include this task. Read the <Link className="font-medium text-brand-700 hover:underline" href={`/help/article/${articleForSection(t.article, articles)?.slug ?? ""}`}>guide</Link> instead.</p>}
              </li>
            );
          })}
        </ul>
      </section>

      <div className="mb-10 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section aria-labelledby="faq">
          <h2 id="faq" className="display mb-3 text-2xl text-ink">Frequently asked questions</h2>
          <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white shadow-card">
            {HELP_FAQS.map((f) => (
              <details key={f.id} className="group px-4 py-3 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-ink">{f.question}<span className="text-gold-600 transition-transform group-open:rotate-45" aria-hidden>+</span></summary>
                <p className="mt-2 text-sm leading-relaxed text-ink-2"><RichText text={f.answer} /></p>
              </details>
            ))}
          </div>
        </section>
        <aside className="space-y-4">
          <div className="rounded-xl border border-line bg-gold-50 p-5">
            <Wrench className="size-5 text-gold-700" aria-hidden />
            <h2 className="mt-2 font-semibold text-ink">Something not working?</h2>
            <p className="mt-1 text-sm text-ink-2">Try the quick checks for your kind of problem first — most issues are solved in a minute.</p>
            <Link href="/help/troubleshooting" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">Troubleshooting <ArrowRight className="size-3.5" /></Link>
          </div>
          <div className="rounded-xl border border-line bg-white p-5 shadow-card">
            <BookMarked className="size-5 text-brand-700" aria-hidden />
            <h2 className="mt-2 font-semibold text-ink">PharmAxis User Manual</h2>
            <p className="mt-1 text-sm text-ink-2">Every article here is a section of the User Manual v{MANUAL_VERSION}, kept in step with this release (app {APP_VERSION}).</p>
            <a href="/help/PharmAxis-User-Manual.pdf" download className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"><Download className="size-3.5" />Download the manual (PDF)</a>
          </div>
        </aside>
      </div>
    </div>
  );
}
