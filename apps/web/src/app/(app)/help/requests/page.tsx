import Link from "next/link";
import { FileWarning, Inbox } from "lucide-react";
import { requireContext } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { getPlatformRole, canSupport } from "@/lib/help";
import { HelpNav } from "@/components/help/chrome";
import { TicketList, type TicketRow } from "@/components/help/ticket-list";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { LinkTabs } from "@/components/ui/tabs";

export const metadata = { title: "My requests · Help" };

export default async function RequestsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const [{ view }, ctx, role] = await Promise.all([searchParams, requireContext(), getPlatformRole()]);
  const scope = view === "pharmacy" && ctx.isOwner ? "org" : "mine";
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.rpc("list_support_tickets", { p_scope: scope, p_org: scope === "org" ? ctx.org.id : undefined, p_status: undefined });
  const rows = (data ?? []) as unknown as TicketRow[];
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader breadcrumbs={[{ label: "Help", href: "/help" }, { label: "My requests" }]} title={scope === "org" ? "Pharmacy requests" : "My requests"} info={false}
        description={scope === "org" ? `Every problem report and question raised by staff of ${ctx.org.name}.` : "Problem reports and questions you have sent, with replies from PharmAxis support."}
        actions={<Link href="/help/report" className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-700 px-3 text-sm font-semibold text-white hover:bg-brand-800"><FileWarning className="size-4" />Report a problem</Link>} />
      <HelpNav active="requests" staff={canSupport(role) || role === "editor"} />
      {ctx.isOwner && <div className="mb-4"><LinkTabs active={scope === "org" ? "pharmacy" : "mine"} tabs={[{ key: "mine", label: "Raised by me", href: "/help/requests" }, { key: "pharmacy", label: `All of ${ctx.org.name}`, href: "/help/requests?view=pharmacy" }]} /></div>}
      {error ? <ErrorState message="Your requests could not be loaded. Check your connection and reload the page." />
        : rows.length === 0 ? <div className="card"><EmptyState icon={<Inbox className="size-5" />} title="No requests yet" description="When you report a problem or ask a question, it appears here with every reply from support." action={<Link href="/help/report" className="text-sm font-semibold text-brand-700 hover:underline">Report a problem</Link>} /></div>
        : <TicketList rows={rows} showReporter={scope === "org"} />}
    </div>
  );
}
