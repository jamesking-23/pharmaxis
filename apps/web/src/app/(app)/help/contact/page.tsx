import Link from "next/link";
import { Clock, FileWarning, Mail, MessageCircle, MessageSquareText, UserCog } from "lucide-react";
import { requireContext } from "@/lib/session";
import { getPlatformRole, canSupport, supportChannels } from "@/lib/help";
import { HelpNav } from "@/components/help/chrome";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Contact support · Help" };

export default async function ContactPage() {
  const [ctx, role] = await Promise.all([requireContext(), getPlatformRole()]);
  const ch = supportChannels();
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader breadcrumbs={[{ label: "Help", href: "/help" }, { label: "Contact support" }]} title="Contact support" info={false}
        description="The quickest way to get help is a request from inside PharmAxis: it carries the details support needs and keeps the whole conversation in one place." />
      <HelpNav active="contact" staff={canSupport(role) || role === "editor"} />
      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-xl border-2 border-gold-500 bg-white p-5 shadow-card">
          <MessageSquareText className="size-6 text-gold-600" aria-hidden />
          <h2 className="mt-2 font-semibold text-ink">In PharmAxis <span className="ml-1 rounded-full bg-gold-100 px-2 py-0.5 text-2xs font-bold uppercase text-gold-800">Recommended</span></h2>
          <p className="mt-1 text-sm text-ink-2">Report a problem or ask a question. You get a reference number, and replies appear under My requests.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/help/report" className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-700 px-3 text-sm font-semibold text-white hover:bg-brand-800"><FileWarning className="size-4" />Report a problem</Link>
            <Link href="/help/report?category=how_to" className="inline-flex h-9 items-center rounded-md border border-line-strong bg-white px-3 text-sm font-medium hover:bg-cloud">Ask a question</Link>
          </div>
        </section>
        <section className="rounded-xl border border-line bg-white p-5 shadow-card">
          <UserCog className="size-6 text-brand-700" aria-hidden />
          <h2 className="mt-2 font-semibold text-ink">Your pharmacy’s administrator</h2>
          <p className="mt-1 text-sm text-ink-2">For access, roles, PINs, branches and settings, contact the owner or administrator of {ctx.org.name}. Only they can change these for you.</p>
        </section>
        {ch.whatsapp && (
          <section className="rounded-xl border border-line bg-white p-5 shadow-card">
            <MessageCircle className="size-6 text-success-600" aria-hidden />
            <h2 className="mt-2 font-semibold text-ink">WhatsApp</h2>
            <p className="mt-1 text-sm text-ink-2">Message the PharmAxis support team. If you already sent a report, include its reference.</p>
            <a href={`https://wa.me/${ch.whatsapp}?text=${encodeURIComponent("Hello PharmAxis support, ")}`} target="_blank" rel="noreferrer" className="mt-3 inline-flex h-9 items-center rounded-md border border-line-strong bg-white px-3 text-sm font-medium hover:bg-cloud">Open WhatsApp</a>
          </section>
        )}
        {ch.email && (
          <section className="rounded-xl border border-line bg-white p-5 shadow-card">
            <Mail className="size-6 text-brand-700" aria-hidden />
            <h2 className="mt-2 font-semibold text-ink">Email</h2>
            <p className="mt-1 text-sm text-ink-2">Write to <a className="font-medium text-brand-700 hover:underline" href={`mailto:${ch.email}`}>{ch.email}</a>. Put your request reference in the subject if you have one.</p>
          </section>
        )}
      </div>
      {ch.hours && <p className="mt-4 flex items-center gap-1.5 text-sm text-muted"><Clock className="size-4" />Support hours: {ch.hours}</p>}
      {!ch.email && !ch.whatsapp && <p className="mt-4 text-sm text-muted">Email and WhatsApp support have not been set up for this PharmAxis installation, so requests are handled inside the app.</p>}
      <p className="mt-6 text-xs text-muted">Never share your password or PIN with anyone, including support. PharmAxis support will never ask for them.</p>
    </div>
  );
}
