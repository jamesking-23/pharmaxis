import Link from "next/link";
import { accessDaysLeft } from "@pharmaxis/core";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { StatCard } from "@/components/ui/stat-card";
import { Badge, type Tone } from "@/components/ui/badge";
import { LinkTabs } from "@/components/ui/tabs";
import { fmtDate, fmtDateTime, formatMoney, formatNumber } from "@/lib/format";
import { accessEnd, requirePlatformAdmin, listPharmacies, STATE_LABEL, type PlatformPharmacy } from "@/lib/platform";

export const metadata = { title: "Pharmacies" };

const TONE: Record<PlatformPharmacy["state"], Tone> = { trial: "info", active: "success", pending_payment: "danger", suspended: "warning" };
const DAY = 86_400_000;

type Filter = "all" | "trial" | "ending" | "active" | "pending_payment" | "suspended" | "quiet";

export default async function PlatformHome({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requirePlatformAdmin();
  const show = ((await searchParams).show ?? "all") as Filter;
  const all = await listPharmacies();
  const now = new Date().getTime();
  const ending = (p: PlatformPharmacy) => p.state !== "pending_payment" && p.state !== "suspended" && !!accessEnd(p) && new Date(accessEnd(p)!).getTime() - now < 7 * DAY;
  const quiet = (p: PlatformPharmacy) => !p.last_activity_at || now - new Date(p.last_activity_at).getTime() > 7 * DAY;
  const tests: Record<Filter, (p: PlatformPharmacy) => boolean> = {
    all: () => true,
    trial: (p) => p.state === "trial",
    ending,
    active: (p) => p.state === "active",
    pending_payment: (p) => p.state === "pending_payment",
    suspended: (p) => p.state === "suspended",
    quiet,
  };
  const count = (f: Filter) => all.filter(tests[f]).length;
  const rows = all.filter(tests[show] ?? tests.all);
  const newThisWeek = all.filter((p) => now - new Date(p.created_at).getTime() < 7 * DAY).length;
  const tab = (key: Filter, label: string) => ({ key, label, href: key === "all" ? "/platform" : `/platform?show=${key}`, count: count(key) });

  return (
    <>
      <PageHeader title="Pharmacies" description="Every pharmacy using PharmAxis: its access, owner and recent activity. Counts and totals only — no patient or sale-line details." />
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Pharmacies" value={formatNumber(all.length)} sub={`${newThisWeek} signed up this week`} />
        <StatCard label="On trial" value={formatNumber(count("trial"))} href="/platform?show=trial" />
        <StatCard label="Ending within 7 days" value={formatNumber(count("ending"))} href="/platform?show=ending" tone={count("ending") ? "warning" : "default"} />
        <StatCard label="Pending payment" value={formatNumber(count("pending_payment"))} href="/platform?show=pending_payment" tone={count("pending_payment") ? "danger" : "default"} />
        <StatCard label="No activity for 7+ days" value={formatNumber(count("quiet"))} href="/platform?show=quiet" />
      </div>
      <LinkTabs
        active={show}
        tabs={[tab("all", "All"), tab("trial", "Trial"), tab("ending", "Ending soon"), tab("active", "Active"), tab("pending_payment", "Pending payment"), tab("suspended", "On hold"), tab("quiet", "Quiet")]}
      />
      <Card className="mt-3">
        <DataTable
          rows={rows}
          rowKey={(p) => p.id}
          empty="No pharmacies here."
          columns={[
            {
              key: "n",
              header: "Pharmacy",
              cell: (p) => (
                <Link href={`/platform/${p.id}`} className="block">
                  <span className="font-medium text-brand-700 hover:underline">{p.name}</span>
                  <span className="block text-xs text-muted">{[p.owner_name, p.owner_email].filter(Boolean).join(" · ") || "No owner"}</span>
                </Link>
              ),
            },
            { key: "s", header: "Access", cell: (p) => <Badge tone={TONE[p.state]} dot>{STATE_LABEL[p.state]}</Badge> },
            {
              key: "e",
              header: "Ends",
              cell: (p) => {
                const end = accessEnd(p);
                if (p.access_status === "active" && !end) return <span className="text-sm">Lifetime</span>;
                if (!end || p.state === "suspended") return "—";
                const days = accessDaysLeft(end);
                return <span className="text-sm">{fmtDate(end)}<span className="block text-xs text-muted">{p.state === "pending_payment" ? "ended" : `${days} day${days === 1 ? "" : "s"} left`}</span></span>;
              },
            },
            { key: "a", header: "Last activity", cell: (p) => <span className="text-sm">{p.last_activity_at ? fmtDateTime(p.last_activity_at) : "Never"}</span> },
            { key: "7", header: "Sales (7 days)", align: "right", cell: (p) => <span>{formatNumber(p.sales_7d)}<span className="block text-xs text-muted">{formatMoney(p.sales_7d_total, p.currency_code)}</span></span> },
            { key: "30", header: "Sales (30 days)", align: "right", cell: (p) => <span>{formatNumber(p.sales_30d)}<span className="block text-xs text-muted">{formatMoney(p.sales_30d_total, p.currency_code)}</span></span> },
            { key: "z", header: "Branches · users · products", align: "right", cell: (p) => <span className="tabular-nums">{p.branches} · {p.users} · {formatNumber(p.products)}</span> },
            { key: "c", header: "Signed up", cell: (p) => <span className="text-sm">{fmtDate(p.created_at)}</span> },
          ]}
        />
      </Card>
    </>
  );
}
