import Link from "next/link";
import { BarChart3, Boxes, Landmark, ShieldCheck, Truck, Users } from "lucide-react";
import { requireContext } from "@/lib/session";
import { REPORTS } from "@/lib/reports";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";

export const metadata = { title: "Reports" };
const ICONS = { Sales: BarChart3, Inventory: Boxes, Purchasing: Truck, Finance: Landmark, Staff: Users, Compliance: ShieldCheck };

export default async function ReportsPage() {
  const ctx = await requireContext();
  const visible = REPORTS.filter((r) => r.permission.some((p) => ctx.canAnywhere(p)));
  const cats = [...new Set(visible.map((r) => r.category))];
  return (
    <>
      <PageHeader title="Reports & analytics" description="Every report states its period, organisation, branch, currency and calculation method, and can be printed (or saved as PDF) and exported to CSV for Excel." />
      {(ctx.canAnywhere("reports.view") || ctx.canAnywhere("finance.view")) && (
        <Link href="/reports/business" className="mb-4 block rounded-xl border border-gold-500/40 bg-ivory p-5 transition-colors hover:border-gold-500">
          <span className="eyebrow">Start here</span>
          <span className="display mt-1 block text-2xl text-ink">Business report</span>
          <span className="mt-1 block text-sm text-muted">The complete picture for any period: sales, profit, top products, payments, staff, cash tills, stock, expiry, losses and purchasing. Export to CSV or PDF.</span>
        </Link>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {cats.map((c) => {
          const Icon = ICONS[c];
          return (
            <Card key={c}>
              <CardHeader title={<span className="flex items-center gap-2"><Icon className="size-4 text-brand-600" />{c}</span>} />
              <ul className="divide-y divide-line">
                {visible.filter((r) => r.category === c).map((r) => (
                  <li key={r.slug}><Link href={`/reports/${r.slug}`} className="block px-4 py-3 hover:bg-cloud/70"><span className="text-sm font-medium text-ink">{r.title}</span><span className="block text-xs text-muted">{r.description}</span></Link></li>
                ))}
                {c === "Compliance" && null}
              </ul>
            </Card>
          );
        })}
        {ctx.canAnywhere("compliance.view") && (
          <Card>
            <CardHeader title={<span className="flex items-center gap-2"><ShieldCheck className="size-4 text-brand-600" />Compliance registers</span>} />
            <ul className="divide-y divide-line">
              {[["prescriptions", "Prescription register"], ["dispensing", "Dispensing register"], ["disposals", "Disposal register"], ["controlled", "Restricted medicines dispensing"]].map(([k, t]) => (
                <li key={k}><Link href={`/compliance?register=${k}`} className="block px-4 py-3 text-sm font-medium hover:bg-cloud/70">{t}</Link></li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </>
  );
}
