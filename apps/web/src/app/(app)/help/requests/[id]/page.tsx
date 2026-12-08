import { notFound } from "next/navigation";
import { Paperclip, ShieldCheck } from "lucide-react";
import { SUPPORT_STATUS_LABELS, describeDiagnostics, helpModule, supportCategory, type SupportDiagnostics } from "@pharmaxis/core/help-center";
import { requireContext } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { getPlatformRole, canSupport, supportChannels } from "@/lib/help";
import { HelpNav } from "@/components/help/chrome";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/components/ui/cn";
import { ReplyBox, StatusControls } from "./client";

export const metadata = { title: "Request · Help" };

interface Detail {
  ticket: { id: string; reference: string; kind: string; category: string; module: string | null; subject: string; description: string; trying_to: string | null; expected: string | null; actual: string | null;
    diagnostics: Partial<SupportDiagnostics>; contact_preference: string; status: string; created_at: string; updated_at: string; resolved_at: string | null; org_name: string; reporter_name: string | null; branch_name: string | null };
  messages: { id: string; body: string; from_support: boolean; created_at: string; author_name: string | null }[];
  attachments: { id: string; path: string; file_name: string; content_type: string; size_bytes: number }[];
  can_support: boolean; is_reporter: boolean;
}

const when = (s: string) => new Date(s).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default async function RequestDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [, role] = await Promise.all([requireContext(), getPlatformRole()]);
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.rpc("get_support_ticket", { p_ticket: id });
  if (error || !data) notFound();
  const d = data as unknown as Detail;
  const t = d.ticket;
  const files = await Promise.all(d.attachments.map(async (a) => ({ ...a, url: (await supabase.storage.from("support-attachments").createSignedUrl(a.path, 600)).data?.signedUrl ?? null })));
  const s = SUPPORT_STATUS_LABELS[t.status] ?? { label: t.status, tone: "neutral" as const };
  const ch = supportChannels();
  const staffView = d.can_support;

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader breadcrumbs={[{ label: "Help", href: "/help" }, staffView ? { label: "Support console", href: "/help/admin" } : { label: "My requests", href: "/help/requests" }, { label: t.reference }]}
        title={t.subject} info={false}
        meta={<><span className="font-mono text-sm font-bold text-gold-700" data-testid="ticket-reference">{t.reference}</span><Badge tone={s.tone}>{s.label}</Badge>
          <span className="text-xs text-muted">{[t.kind === "question" ? "Question" : "Problem", supportCategory(t.category)?.label, helpModule(t.module)?.title].filter(Boolean).join(" · ")}</span></>} />
      <HelpNav active={staffView ? "admin" : "requests"} staff={canSupport(role) || role === "editor"} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-4">
          <section className="card p-5">
            <p className="text-xs text-muted">Sent {when(t.created_at)} by {t.reporter_name ?? "a staff member"} · {t.org_name}{t.branch_name ? ` · ${t.branch_name}` : ""}</p>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-ink">{t.description}</p>
            {(t.trying_to || t.expected || t.actual) && (
              <dl className="mt-4 grid gap-3 text-sm md:grid-cols-3">
                {[["Trying to", t.trying_to], ["Expected", t.expected], ["What happened", t.actual]].filter(([, v]) => v).map(([k, v]) => (
                  <div key={k} className="rounded-lg bg-cloud p-3"><dt className="eyebrow">{k}</dt><dd className="mt-1 whitespace-pre-wrap text-ink-2">{v}</dd></div>
                ))}
              </dl>
            )}
            {files.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2">
                {files.map((f) => (
                  <li key={f.id}>{f.url
                    ? <a href={f.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-2.5 py-1.5 text-xs font-medium text-brand-700 hover:bg-cloud"><Paperclip className="size-3.5" />{f.file_name} · {(f.size_bytes / 1024).toFixed(0)} KB</a>
                    : <span className="text-xs text-muted">{f.file_name} (unavailable)</span>}</li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="conv" className="space-y-3">
            <h2 id="conv" className="eyebrow">Conversation</h2>
            {d.messages.length === 0 && <p className="rounded-xl border border-dashed border-line-strong bg-paper p-4 text-sm text-muted">No replies yet. {staffView ? "Reply below; the reporter sees it under My requests." : "Replies from PharmAxis support will appear here."}</p>}
            {d.messages.map((m) => (
              <article key={m.id} className={cn("rounded-xl border p-4 text-sm", m.from_support ? "border-brand-200 bg-brand-50" : "border-line bg-white")}>
                <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">{m.from_support && <ShieldCheck className="size-3.5 text-brand-700" />}{m.author_name ?? "Staff member"}<span className="font-normal text-muted">· {when(m.created_at)}</span></p>
                <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-ink-2">{m.body}</p>
              </article>
            ))}
            {t.status !== "closed" ? <ReplyBox ticketId={t.id} asSupport={staffView} /> : <p className="text-sm text-muted">This request is closed. Reopen it to add a message.</p>}
          </section>
        </div>

        <aside className="space-y-4">
          <StatusControls ticketId={t.id} status={t.status} support={staffView} />
          {!staffView && (ch.email || ch.whatsapp) && (
            <div className="rounded-xl border border-line bg-white p-4 text-sm shadow-card">
              <p className="font-semibold text-ink">Need to talk to someone?</p>
              <p className="mt-1 text-xs text-muted">Quote {t.reference} so support can find your report.</p>
              <div className="mt-2 flex flex-col gap-1.5">
                {ch.whatsapp && <a className="font-medium text-brand-700 hover:underline" href={`https://wa.me/${ch.whatsapp}?text=${encodeURIComponent(`PharmAxis support request ${t.reference}: `)}`} target="_blank" rel="noreferrer">WhatsApp support</a>}
                {ch.email && <a className="font-medium text-brand-700 hover:underline" href={`mailto:${ch.email}?subject=${encodeURIComponent(`[${t.reference}] ${t.subject}`)}`}>Email support</a>}
              </div>
            </div>
          )}
          <details className="rounded-xl border border-line bg-white p-4 text-xs shadow-card" open={staffView}>
            <summary className="cursor-pointer text-sm font-semibold text-ink">Technical details</summary>
            {Object.keys(t.diagnostics ?? {}).length === 0 ? <p className="mt-2 text-muted">Not included by the sender.</p> : (
              <dl className="mt-2 space-y-1.5">{describeDiagnostics(t.diagnostics).map(([k, v]) => <div key={k}><dt className="text-muted">{k}</dt><dd className="break-all text-ink-2">{v}</dd></div>)}</dl>
            )}
          </details>
          {staffView && <p className="text-xs text-muted">Reply preference: {t.contact_preference === "email" ? "in app and by email" : "in app"}.</p>}
        </aside>
      </div>
    </div>
  );
}
