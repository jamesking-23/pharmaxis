import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, ArrowRight, BookMarked, FileWarning, MousePointerClick, PenLine } from "lucide-react";
import { HELP_TOURS, MANUAL_VERSION, articleForSection, helpModule, slugify } from "@pharmaxis/core/help-center";
import { requireContext } from "@/lib/session";
import { getHelpArticles, getPlatformRole, canEditHelp, canSupport } from "@/lib/help";
import { getServerSupabase } from "@/lib/supabase/server";
import { HelpBlocks, type SectionLinker } from "@/components/help/blocks";
import { HelpNav } from "@/components/help/chrome";
import { ArticleFeedback, RecordView } from "@/components/help/feedback";
import { ModuleIcon } from "@/components/help/module-icon";
import { TourLink } from "@/components/help/tour-link";
import { SuggestTopicButton } from "@/components/help/suggest-topic";
import { PageHeader } from "@/components/ui/page-header";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const a = (await getHelpArticles()).find((x) => x.slug === slug);
  return { title: a ? `${a.title} · Help` : "Help" };
}

export default async function HelpArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [ctx, articles, role] = await Promise.all([requireContext(), getHelpArticles(), getPlatformRole()]);
  const a = articles.find((x) => x.slug === slug);
  if (!a) notFound();
  const m = helpModule(a.module);
  const supabase = await getServerSupabase();
  const { data: rating } = await supabase.from("help_feedback").select("helpful").eq("user_id", ctx.user.id).eq("kind", "rating").eq("article_slug", a.slug).maybeSingle();

  const link: SectionLinker = (n) => { const t = articleForSection(n, articles); return t ? `/help/article/${t.slug}` : undefined; };
  const siblings = articles.filter((x) => x.module === a.module);
  const at = siblings.findIndex((x) => x.slug === a.slug);
  const prev = siblings[at - 1];
  const next = siblings[at + 1];
  // Related: sections this article refers to, then its neighbours in the module.
  const refs = [...JSON.stringify(a.blocks).matchAll(/(?:Section|Chapter)s? (\d+(?:\.\d+)?)/g)].map((r) => articleForSection(r[1]!, articles)).filter((x) => x && x.slug !== a.slug);
  const related = [...new Map([...refs, prev, next].filter(Boolean).map((x) => [x!.slug, x!])).values()].slice(0, 6);
  const headings = a.blocks.filter((b) => b.t === "h3").map((b) => (b as { text: string }).text);
  const tours = HELP_TOURS.filter((t) => a.tours.includes(t.id) && t.platform === "web");
  const androidTours = HELP_TOURS.filter((t) => a.tours.includes(t.id) && t.platform === "android");

  return (
    <div className="mx-auto max-w-6xl">
      <RecordView slug={a.slug} />
      <PageHeader
        breadcrumbs={[{ label: "Help", href: "/help" }, ...(m ? [{ label: m.title, href: `/help/${m.id}` }] : []), { label: a.title }]}
        title={a.title}
        info={false}
        meta={<>
          {a.manual && <span className="inline-flex items-center gap-1.5 rounded-full bg-cloud px-2.5 py-1 text-xs font-medium text-ink-2"><BookMarked className="size-3.5 text-gold-700" />User Manual v{MANUAL_VERSION} · {a.manual.includes(".") ? "Section" : "Chapter"} {a.manual}</span>}
          {m && <Link href={`/help/${m.id}`} className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700 hover:bg-brand-100"><ModuleIcon icon={m.icon} className="size-3.5" />{m.title}</Link>}
          {a.source === "managed" && a.updatedAt && <span className="text-xs text-muted">Updated {new Date(a.updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>}
        </>}
        actions={canEditHelp(role) ? <Link href={`/help/admin/articles/${a.slug}`} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line-strong bg-white px-3 text-sm font-medium hover:bg-cloud"><PenLine className="size-3.5" />Edit article</Link> : undefined}
      />
      <HelpNav active="home" staff={canSupport(role) || role === "editor"} />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_260px]">
        <article className="min-w-0">
          {a.outdated && (
            <div role="note" className="mb-5 flex gap-3 rounded-lg border border-warning-600/30 bg-warning-50 p-4 text-sm text-warning-700">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <div><p className="font-semibold">This article is being updated</p><p className="mt-0.5 text-ink-2">{a.outdated}</p></div>
            </div>
          )}
          {tours.length > 0 && (
            <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-gold-300 bg-gold-50 px-4 py-3">
              <MousePointerClick className="size-5 text-gold-700" aria-hidden />
              <p className="flex-1 text-sm text-ink-2">See it on the real screen, one step at a time.</p>
              {tours.map((t) => {
                const allowed = !t.needs || t.needs.some((p) => ctx.canAnywhere(p as never));
                return allowed
                  ? <TourLink key={t.id} tour={t.id} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-forest-900 px-3 text-sm font-semibold text-ivory hover:bg-forest-800">Show me <ArrowRight className="size-3.5" /></TourLink>
                  : <span key={t.id} className="text-xs text-muted">The guided tour needs a permission your role doesn’t have.</span>;
              })}
            </div>
          )}
          <div className="rounded-xl border border-line bg-white px-5 py-6 shadow-card sm:px-8">
            {a.blocks.length ? <HelpBlocks blocks={a.blocks} link={link} /> : <p className="text-sm text-muted">{a.summary}</p>}
          </div>
          {androidTours.length > 0 && <p className="mt-3 text-xs text-muted">On Android, the same guide is under Help in the app: {androidTours.map((t) => t.title).join(", ")}.</p>}

          <div className="mt-6"><ArticleFeedback slug={a.slug} initial={(rating?.helpful as boolean | undefined) ?? null} /></div>

          <nav aria-label="Previous and next" className="mt-6 grid gap-3 sm:grid-cols-2">
            {prev ? <Link href={`/help/article/${prev.slug}`} className="group rounded-xl border border-line bg-white p-4 shadow-card hover:border-gold-500"><span className="flex items-center gap-1 text-xs text-muted"><ArrowLeft className="size-3" />Previous</span><span className="mt-1 block font-semibold text-ink group-hover:text-brand-700">{prev.title}</span></Link> : <span />}
            {next && <Link href={`/help/article/${next.slug}`} className="group rounded-xl border border-line bg-white p-4 text-right shadow-card hover:border-gold-500"><span className="flex items-center justify-end gap-1 text-xs text-muted">Next<ArrowRight className="size-3" /></span><span className="mt-1 block font-semibold text-ink group-hover:text-brand-700">{next.title}</span></Link>}
          </nav>
        </article>

        <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
          {headings.length >= 2 && (
            <nav aria-label="On this page" className="rounded-xl border border-line bg-white p-4 shadow-card">
              <p className="eyebrow mb-2">On this page</p>
              <ul className="space-y-1.5 text-sm">{headings.map((h) => <li key={h}><a href={`#${slugify(h)}`} className="text-ink-2 hover:text-brand-700">{h}</a></li>)}</ul>
            </nav>
          )}
          {related.length > 0 && (
            <nav aria-label="Related articles" className="rounded-xl border border-line bg-white p-4 shadow-card">
              <p className="eyebrow mb-2">Related</p>
              <ul className="space-y-2 text-sm">{related.map((r) => <li key={r.slug}><Link href={`/help/article/${r.slug}`} className="text-ink-2 hover:text-brand-700">{r.title}</Link></li>)}</ul>
            </nav>
          )}
          <div className="rounded-xl border border-line bg-paper p-4">
            <p className="text-sm font-semibold text-ink">Still stuck?</p>
            <p className="mt-1 text-xs text-muted">Send the support team a report. The page and app version are added for you.</p>
            <Link href={`/help/report?module=${a.module}&article=${a.slug}`} className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-700 px-3 text-sm font-semibold text-white hover:bg-brand-800"><FileWarning className="size-3.5" />Report a problem</Link>
            <div className="mt-2"><SuggestTopicButton article={a.slug} variant="link" /></div>
          </div>
        </aside>
      </div>
    </div>
  );
}
