import Link from "next/link";
import { Clock, Download, MessageCircle, MonitorSmartphone } from "lucide-react";
import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { LinkButton } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { BusinessForm, OperationsForm, PaymentMethods, TaxRates } from "./client";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const ctx = await requirePermission("settings.manage");
  const supabase = await getServerSupabase();
  const [{ data: org }, { data: settings }, { data: methods }, { data: taxes }] = await Promise.all([
    supabase.from("organisations").select("name, legal_name, registration_number, tax_identification_number, phone, email, address, timezone, currency_code, plan_code").eq("id", ctx.org.id).single(),
    supabase.from("organisation_settings").select("*").eq("org_id", ctx.org.id).single(),
    supabase.from("payment_methods").select("id, code, name, kind, requires_reference, status, provider_integration").eq("org_id", ctx.org.id).order("sort_order"),
    supabase.from("tax_rates").select("id, name, rate_pct, is_inclusive, status").eq("org_id", ctx.org.id).order("name"),
  ]);
  return (
    <div className="max-w-5xl space-y-5">
      <PageHeader title="Settings" description={`${ctx.org.name} · currency ${org?.currency_code} · plan: ${org?.plan_code}`} actions={<><LinkButton href="/settings/daily-report" icon={<Clock className="size-4" />}>Hours & daily report</LinkButton><LinkButton href="/settings/whatsapp" icon={<MessageCircle className="size-4" />}>WhatsApp</LinkButton><LinkButton href="/settings/devices" icon={<MonitorSmartphone className="size-4" />}>Devices</LinkButton><LinkButton href="#export" icon={<Download className="size-4" />}>Data export</LinkButton></>} />
      {org && <BusinessForm org={org} />}
      {settings && <OperationsForm s={settings} />}
      <PaymentMethods methods={methods ?? []} creditEnabled={!!settings?.allow_credit_sales} />
      <TaxRates rates={taxes ?? []} />
      <section id="export" className="card p-4">
        <h2 className="text-sm font-semibold">Data export</h2>
        <p className="mt-0.5 text-xs text-muted">Download your data as CSV at any time. Exports respect your permissions.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {[["products", "Products"], ["customers", "Customers"], ["suppliers", "Suppliers"], ["batches", "Batches"], ["sales", "Sales (last 365 days)"], ["journal", "Journal lines (last 365 days)"]].map(([k, l]) => (
            <Link key={k} href={`/settings/export/${k}`} prefetch={false} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line-strong bg-white px-3 text-xs font-medium hover:bg-cloud"><Download className="size-3.5" />{l}</Link>
          ))}
        </div>
      </section>
    </div>
  );
}
