import Link from "next/link";
import { ArrowRight, MessageSquare } from "lucide-react";
import { SUPPORT_STATUS_LABELS, helpModule, supportCategory } from "@pharmaxis/core/help-center";
import { Badge } from "@/components/ui/badge";

export interface TicketRow {
  id: string; reference: string; kind: string; category: string; module: string | null; subject: string; status: string;
  created_at: string; updated_at: string; org_name: string; reporter_name: string | null; branch_name: string | null;
  message_count: number; last_from_support: boolean | null;
}

const when = (s: string) => new Date(s).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function TicketList({ rows, showOrg, showReporter }: { rows: TicketRow[]; showOrg?: boolean; showReporter?: boolean }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white shadow-card">
      {rows.map((t) => {
        const s = SUPPORT_STATUS_LABELS[t.status] ?? { label: t.status, tone: "neutral" as const };
        return (
          <li key={t.id}>
            <Link href={`/help/requests/${t.id}`} className="group flex items-start gap-4 px-5 py-4 hover:bg-cloud">
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-gold-700">{t.reference}</span>
                  <Badge tone={s.tone}>{s.label}</Badge>
                  {t.last_from_support && t.status !== "closed" && <Badge tone="gold" dot>New reply</Badge>}
                </span>
                <span className="mt-1 block font-semibold text-ink group-hover:text-brand-700">{t.subject}</span>
                <span className="mt-0.5 block text-xs text-muted">
                  {[supportCategory(t.category)?.label, helpModule(t.module)?.title, showOrg ? t.org_name : null, t.branch_name, showReporter ? t.reporter_name : null].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="shrink-0 text-right text-xs text-muted">
                <span className="block">Updated {when(t.updated_at)}</span>
                {t.message_count > 0 && <span className="mt-1 inline-flex items-center gap-1"><MessageSquare className="size-3" />{t.message_count}</span>}
              </span>
              <ArrowRight className="mt-1 size-4 shrink-0 text-faint" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
