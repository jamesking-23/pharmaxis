import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, FileWarning, MousePointerClick, Wrench } from "lucide-react";
import { HELP_FAQS, HELP_ISSUES, HELP_TOURS, MODULE_INTROS, helpModule, articleForSection } from "@pharmaxis/core/help-center";
import { requireContext } from "@/lib/session";
import { getHelpArticles, getPlatformRole, canSupport } from "@/lib/help";
import { HelpNav } from "@/components/help/chrome";
import { ModuleIcon } from "@/components/help/module-icon";
import { HelpSearch } from "@/components/help/search";
import { RichText } from "@/components/help/blocks";
import { TourLink } from "@/components/help/tour-link";
import { SuggestTopicButton } from "@/components/help/suggest-topic";
import { PageHeader } from "@/components/ui/page-header";

export async function generateMetadata({ params }: { params: Promise<{ module: string }> }) {
  const m = helpModule((await params).module);
  return { title: m ? `${m.title} · Help` : "Help" };
}

export default async function HelpModulePage({ params }: { params: Promise<{ module: string }> }) {
  const { module: id } = await params;
  const m = helpModule(id);
  if (!m) notFound();
  const [ctx, articles, role] = await Promise.all([requireContext(), getHelpArticles(), getPlatformRole()]);
  const list = articles.filter((a) => a.module === m.id);
  const tours = HELP_TOURS.filter((t) => t.platform === "web" && t.module === m.id);
  const issues = HELP_ISSUES.filter((i) => i.module === m.id);
  const faqs = HELP_FAQS.filter((f) => f.module === m.id);

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        breadcrumbs={[{ label: "Help", href: "/help" }, { label: m.title }]}
        title={<span className="flex items-center gap-3"><span className="flex size-11 items-center justify-center rounded-xl bg-forest-900 text-gold-300"><ModuleIcon icon={m.icon} className="size-5" /></span>{m.title}</span>}
        description={MODULE_INTROS[m.id] ?? m.description}
        info={false}
      />
      <HelpNav active="home" staff={canSupport(role) || role === "editor"} />
      <div className="mb-6 max-w-2xl"><HelpSearch articles={articles} module={m.id} size="md" placeholder={`Search ${m.title} help…`} /></div>

      {tours.length > 0 && (
        <section aria-labelledby="tours" className="mb-8">
          <h2 id="tours" className="eyebrow mb-2">Show me how</h2>
          <div className="flex flex-wrap gap-2">
            {tours.map((t) => {
              const allowed = !t.needs || t.needs.some((p) => ctx.canAnywhere(p as never));
              return allowed
                ? <TourLink key={t.id} tour={t.id} className="inline-flex items-center gap-2 rounded-full bg-forest-900 px-4 py-2 text-sm font-semibold text-ivory shadow-card hover:bg-forest-800"><MousePointerClick className="size-4 text-gold-300" />{t.title}</TourLink>
                : <span key={t.id} className="inline-flex items-center gap-2 rounded-full border border-line px-4 py-2 text-sm text-muted" title="Your role doesn’t include this task"><MousePointerClick className="size-4" />{t.title} · not in your role</span>;
            })}
          </div>
        </section>
      )}

      <section aria-labelledby="articles" className="mb-10">
        <h2 id="articles" className="display mb-3 text-2xl text-ink">Guides</h2>
        {list.length === 0 ? <p className="text-sm text-muted">No articles in this module yet.</p> : (
          <ol className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white shadow-card">
            {list.map((a) => (
              <li key={a.slug}>
                <Link href={`/help/article/${a.slug}`} className="group flex items-start gap-4 px-5 py-4 hover:bg-cloud">
                  <span className="mt-0.5 w-10 shrink-0 text-right text-xs font-bold tabular text-gold-700">{a.manual || "•"}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2 font-semibold text-ink group-hover:text-brand-700">{a.title}
                      {a.tours.some((t) => HELP_TOURS.find((x) => x.id === t)?.platform === "web") && <span className="rounded-full bg-gold-100 px-2 py-0.5 text-2xs font-bold uppercase text-gold-800">Tour</span>}
                      {a.outdated && <span className="rounded-full bg-warning-50 px-2 py-0.5 text-2xs font-bold uppercase text-warning-700">Being updated</span>}
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-sm text-muted">{a.summary}</span>
                  </span>
                  <ArrowRight className="mt-1 size-4 shrink-0 text-faint group-hover:text-brand-700" aria-hidden />
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>

      {(issues.length > 0 || faqs.length > 0) && (
        <section aria-labelledby="problems" className="mb-10">
          <h2 id="problems" className="display mb-3 text-2xl text-ink">Common problems & questions</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {[...issues.map((i) => ({ id: i.id, q: i.problem, a: i.answer, href: `/help/article/troubleshooting-and-faq#${i.id}` })), ...faqs.map((f) => ({ id: f.id, q: f.question, a: f.answer, href: `/help/article/frequently-asked-questions#${f.id}` }))].map((x) => (
              <div key={x.id} className="rounded-xl border border-line bg-white p-4 shadow-card">
                <p className="flex items-start gap-2 text-sm font-semibold text-ink"><Wrench className="mt-0.5 size-3.5 shrink-0 text-gold-600" aria-hidden />{x.q}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-2"><RichText text={x.a} link={(n) => { const a = articleForSection(n, articles); return a ? `/help/article/${a.slug}` : undefined; }} /></p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-line-strong bg-paper p-5">
        <div>
          <p className="font-semibold text-ink">Didn’t find what you need?</p>
          <p className="text-sm text-muted">Tell us what’s missing, or ask the support team.</p>
        </div>
        <div className="flex gap-2">
          <SuggestTopicButton />
          <Link href={`/help/report?module=${m.id}`} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-700 px-3 text-sm font-semibold text-white hover:bg-brand-800"><FileWarning className="size-3.5" />Report a problem</Link>
        </div>
      </section>
    </div>
  );
}
