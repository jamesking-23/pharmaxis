import Link from "next/link";
import { ArrowRight, CircleAlert, FileWarning, Wrench } from "lucide-react";
import { ERROR_MESSAGES } from "@pharmaxis/core";
import { HELP_ISSUES, SUPPORT_CATEGORIES, articleForSection, helpModule } from "@pharmaxis/core/help-center";
import { requireContext } from "@/lib/session";
import { getHelpArticles, getPlatformRole, canSupport } from "@/lib/help";
import { HelpNav } from "@/components/help/chrome";
import { HelpSearch } from "@/components/help/search";
import { RichText } from "@/components/help/blocks";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Troubleshooting · Help" };

export default async function TroubleshootingPage() {
  const [, articles, role] = await Promise.all([requireContext(), getHelpArticles(), getPlatformRole()]);
  const link = (n: string) => { const a = articleForSection(n, articles); return a ? `/help/article/${a.slug}` : undefined; };
  const errors = Object.values(ERROR_MESSAGES).length;
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader breadcrumbs={[{ label: "Help", href: "/help" }, { label: "Troubleshooting" }]} title="Troubleshooting" info={false}
        description="Pick the kind of problem for quick checks that solve most issues, look up an error message, or report the problem to support." />
      <HelpNav active="troubleshooting" staff={canSupport(role) || role === "editor"} />

      <section aria-labelledby="lookup" className="mb-10 rounded-2xl border border-line bg-white p-5 shadow-card">
        <h2 id="lookup" className="flex items-center gap-2 font-semibold text-ink"><CircleAlert className="size-4 text-gold-600" />Look up a message or problem</h2>
        <p className="mb-3 mt-0.5 text-sm text-muted">Type a few words of the message you saw. All {errors} PharmAxis error messages are listed with what to do.</p>
        <HelpSearch articles={articles} size="md" placeholder="e.g. not enough sellable stock, PIN locked, receipt won’t print" />
      </section>

      <section aria-labelledby="cats" className="mb-10">
        <h2 id="cats" className="display mb-3 text-2xl text-ink">By kind of problem</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {SUPPORT_CATEGORIES.filter((c) => c.selfHelp.length).map((c) => (
            <section key={c.id} id={c.id} className="scroll-mt-24 rounded-xl border border-line bg-white p-5 shadow-card target:ring-2 target:ring-gold-500">
              <h3 className="flex items-center gap-2 font-semibold text-ink"><Wrench className="size-4 text-gold-600" />{c.label}</h3>
              <p className="text-xs text-muted">{c.description}</p>
              <ol className="mt-3 space-y-1.5">
                {c.selfHelp.map((s, i) => (
                  <li key={s} className="flex gap-2.5 text-sm text-ink-2"><span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-forest-900 text-2xs font-bold text-ivory">{i + 1}</span>{s}</li>
                ))}
              </ol>
              <Link href={`/help/report?category=${c.id}`} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">Still not solved? Report it <ArrowRight className="size-3" /></Link>
            </section>
          ))}
        </div>
      </section>

      <section aria-labelledby="known" className="mb-10">
        <h2 id="known" className="display mb-3 text-2xl text-ink">Known problems and fixes</h2>
        <div className="overflow-hidden rounded-xl border border-line bg-white shadow-card">
          <table className="w-full text-left text-sm">
            <thead className="bg-cloud"><tr><th className="px-4 py-2 text-xs font-bold uppercase tracking-wide text-ink-2">Problem</th><th className="px-4 py-2 text-xs font-bold uppercase tracking-wide text-ink-2">Likely cause and what to do</th><th className="hidden px-4 py-2 text-xs font-bold uppercase tracking-wide text-ink-2 md:table-cell">Module</th></tr></thead>
            <tbody className="divide-y divide-line">
              {HELP_ISSUES.map((i) => (
                <tr key={i.id} id={i.id} className="scroll-mt-24 align-top target:bg-gold-50">
                  <td className="w-1/3 px-4 py-3 font-semibold text-ink">{i.problem}</td>
                  <td className="px-4 py-3 leading-relaxed text-ink-2"><RichText text={i.answer} link={link} /></td>
                  <td className="hidden px-4 py-3 md:table-cell"><Link href={`/help/${i.module}`} className="text-xs font-medium text-brand-700 hover:underline">{helpModule(i.module)?.title}</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-forest-900 p-6 text-ivory">
        <div><p className="display text-xl text-white">Still stuck?</p><p className="text-sm text-ivory/75">Send a report. You’ll review it before it is sent and get a reference number.</p></div>
        <Link href="/help/report" className="inline-flex h-10 items-center gap-1.5 rounded-md bg-gold-500 px-4 text-sm font-bold text-forest-950 hover:bg-gold-300"><FileWarning className="size-4" />Report a problem</Link>
      </section>
    </div>
  );
}
