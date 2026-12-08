import Link from "next/link";
import { notFound } from "next/navigation";
import { Inbox, Plus, ThumbsDown, ThumbsUp } from "lucide-react";
import { HELP_MODULES, MANUAL_ARTICLES, helpModule } from "@pharmaxis/core/help-center";
import { requireContext } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { getHelpArticles, getManagedRows, getPlatformRole, canEditHelp, canSupport } from "@/lib/help";
import { HelpNav } from "@/components/help/chrome";
import { TicketList, type TicketRow } from "@/components/help/ticket-list";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { LinkTabs } from "@/components/ui/tabs";
import { ReviewedButton } from "./client";

export const metadata = { title: "Support console · Help" };

const STATUS_FILTERS = [["active", "Needs attention"], ["waiting_on_customer", "Waiting for pharmacy"], ["resolved", "Resolved"], ["closed", "Closed"], ["all", "All"]] as const;

export default async function SupportConsole({ searchParams }: { searchParams: Promise<{ tab?: string; status?: string; module?: string }> }) {
  const [sp, , role] = await Promise.all([searchParams, requireContext(), getPlatformRole()]);
  if (!role) notFound();
  const tabs = [...(canSupport(role) ? [{ key: "requests", label: "Requests", href: "/help/admin" }] : []), { key: "feedback", label: "Feedback", href: "/help/admin?tab=feedback" }, ...(canEditHelp(role) ? [{ key: "content", label: "Content", href: "/help/admin?tab=content" }] : [])];
  const tab = tabs.some((t) => t.key === sp.tab) ? sp.tab! : tabs[0]!.key;
  const supabase = await getServerSupabase();

  let body: React.ReactNode = null;
  if (tab === "requests") {
    const status = STATUS_FILTERS.some(([k]) => k === sp.status) ? sp.status! : "active";
    const { data } = await supabase.rpc("list_support_tickets", { p_scope: "support", p_org: undefined, p_status: status === "all" ? undefined : status });
    const rows = (data ?? []) as unknown as TicketRow[];
    body = (
      <>
        <div className="mb-3 flex flex-wrap gap-1.5">{STATUS_FILTERS.map(([k, l]) => <Link key={k} href={`/help/admin?status=${k}`} className={`rounded-full px-3 py-1 text-xs font-semibold ${status === k ? "bg-forest-900 text-ivory" : "bg-cloud text-ink-2 hover:bg-line"}`}>{l}</Link>)}</div>
        {rows.length ? <TicketList rows={rows} showOrg showReporter /> : <div className="card"><EmptyState icon={<Inbox className="size-5" />} title="Nothing here" description="No requests match this filter." /></div>}
      </>
    );
  } else if (tab === "feedback") {
    const [{ data: summary }, { data: items }] = await Promise.all([
      supabase.rpc("help_feedback_summary"),
      supabase.from("help_feedback").select("id, kind, article_slug, helpful, comment, platform, app_version, status, updated_at").order("updated_at", { ascending: false }).limit(100),
    ]);
    const title = (s: string | null) => MANUAL_ARTICLES.find((a) => a.slug === s)?.title ?? s ?? "—";
    const sum = (summary ?? []) as { article_slug: string; helpful: number; not_helpful: number }[];
    body = (
      <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
        <section>
          <h2 className="eyebrow mb-2">Ratings by article</h2>
          {sum.length === 0 ? <p className="text-sm text-muted">No ratings yet.</p> : (
            <ul className="divide-y divide-line rounded-xl border border-line bg-white shadow-card">
              {sum.map((s) => (
                <li key={s.article_slug} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <Link href={`/help/article/${s.article_slug}`} className="min-w-0 flex-1 truncate font-medium text-ink hover:text-brand-700">{title(s.article_slug)}</Link>
                  <span className="inline-flex items-center gap-1 text-success-700"><ThumbsUp className="size-3.5" />{s.helpful}</span>
                  <span className="inline-flex items-center gap-1 text-danger-700"><ThumbsDown className="size-3.5" />{s.not_helpful}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h2 className="eyebrow mb-2">Comments and topic suggestions</h2>
          <ul className="space-y-2">
            {(items ?? []).filter((f) => f.comment).map((f) => (
              <li key={f.id} className="rounded-xl border border-line bg-white p-4 text-sm shadow-card">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <Badge tone={f.kind === "suggestion" ? "gold" : f.helpful ? "success" : "danger"}>{f.kind === "suggestion" ? "Suggested topic" : f.helpful ? "Helpful" : "Not helpful"}</Badge>
                  {f.article_slug && <span>{title(f.article_slug)}</span>}<span>· {f.platform} {f.app_version}</span><span>· {new Date(f.updated_at).toLocaleDateString("en-GB")}</span>
                  {f.status === "reviewed" ? <Badge tone="neutral">Reviewed</Badge> : <ReviewedButton id={f.id} />}
                </div>
                <p className="mt-1.5 whitespace-pre-wrap text-ink-2">{f.comment}</p>
              </li>
            ))}
            {!(items ?? []).some((f) => f.comment) && <p className="text-sm text-muted">No comments or suggestions yet.</p>}
          </ul>
        </section>
      </div>
    );
  } else {
    const [articles, rows] = await Promise.all([getHelpArticles(true), getManagedRows()]);
    const status = new Map(rows.map((r) => [r.slug, r.status]));
    const hidden = rows.filter((r) => r.status === "hidden");
    const mod = HELP_MODULES.some((m) => m.id === sp.module) ? sp.module : undefined;
    body = (
      <>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            <Link href="/help/admin?tab=content" className={`rounded-full px-3 py-1 text-xs font-semibold ${!mod ? "bg-forest-900 text-ivory" : "bg-cloud text-ink-2"}`}>All</Link>
            {HELP_MODULES.map((m) => <Link key={m.id} href={`/help/admin?tab=content&module=${m.id}`} className={`rounded-full px-3 py-1 text-xs font-semibold ${mod === m.id ? "bg-forest-900 text-ivory" : "bg-cloud text-ink-2"}`}>{m.title}</Link>)}
          </div>
          <Link href="/help/admin/articles/new" className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-700 px-3 text-sm font-semibold text-white hover:bg-brand-800"><Plus className="size-4" />New article</Link>
        </div>
        <ul className="divide-y divide-line rounded-xl border border-line bg-white shadow-card">
          {[...articles, ...hidden.map((h) => ({ slug: h.slug, title: h.title, module: h.module, manual: MANUAL_ARTICLES.find((a) => a.slug === h.slug)?.manual ?? "", source: "managed" }))].filter((a) => !mod || a.module === mod).map((a) => {
            const st = status.get(a.slug);
            return (
              <li key={a.slug} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="w-10 shrink-0 text-right text-xs font-bold text-gold-700">{a.manual}</span>
                <Link href={`/help/admin/articles/${a.slug}`} className="min-w-0 flex-1 truncate font-medium text-ink hover:text-brand-700">{a.title}</Link>
                <span className="hidden text-xs text-muted sm:inline">{helpModule(a.module)?.title}</span>
                {st ? <Badge tone={st === "published" ? "brand" : st === "outdated" ? "warning" : st === "hidden" ? "danger" : "neutral"}>{st === "published" ? "Edited" : st}</Badge> : <Badge tone="neutral">Manual</Badge>}
              </li>
            );
          })}
        </ul>
      </>
    );
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader breadcrumbs={[{ label: "Help", href: "/help" }, { label: "Support console" }]} title="Support console" info={false}
        description={`For the PharmAxis support team (${role}). Requests from every pharmacy, help feedback and official help content.`} />
      <HelpNav active="admin" staff />
      <LinkTabs active={tab} tabs={tabs} />
      {body}
    </div>
  );
}
