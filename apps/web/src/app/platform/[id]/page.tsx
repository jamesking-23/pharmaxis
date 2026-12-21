import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, DescriptionList } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { Badge, type Tone } from "@/components/ui/badge";
import { fmtDate, fmtDateTime, formatMoney, formatNumber } from "@/lib/format";
import { getServerSupabase } from "@/lib/supabase/server";
import { accessEnd, requirePlatformAdmin, listPharmacies, STATE_LABEL, type PlatformPharmacy } from "@/lib/platform";
import { ExtendTrialButton, GrantAccessButton, ReinstateButton, SuspendButton } from "../client";

const TONE: Record<PlatformPharmacy["state"], Tone> = { trial: "info", active: "success", pending_payment: "danger", suspended: "warning" };
const PERIOD: Record<string, string> = { "1m": "1 month", "2m": "2 months", "3m": "3 months", "6m": "6 months", "12m": "12 months", custom: "Custom date", lifetime: "Lifetime" };
const ACTION: Record<string, string> = { grant_access: "Access granted", extend_trial: "Trial extended", suspend: "Put on hold", reinstate: "Hold lifted" };

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = (await listPharmacies().catch(() => [])).find((x) => x.id === id);
  return { title: p?.name ?? "Pharmacy" };
}

export default async function PlatformPharmacyPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePlatformAdmin();
  const { id } = await params;
  const p = (await listPharmacies()).find((x) => x.id === id);
  if (!p) notFound();
  const supabase = await getServerSupabase();
  const [payments, actions, activity] = await Promise.all([
    supabase.from("platform_payments").select("id, amount, currency_code, reference, period, paid_until_after, note, created_at, recorder:recorded_by(full_name)").eq("org_id", id).order("created_at", { ascending: false }).limit(50),
    supabase.from("platform_actions").select("id, action, note, created_at, actor:actor_id(full_name)").eq("org_id", id).order("created_at", { ascending: false }).limit(50),
    supabase.rpc("platform_org_activity", { p_org: id, p_limit: 50 }),
  ]);
  const end = accessEnd(p);
  const lifetime = p.access_status === "active" && !p.paid_until;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Pharmacies", href: "/platform" }, { label: p.name }]}
        title={p.name}
        meta={<Badge tone={TONE[p.state]} dot>{STATE_LABEL[p.state]}</Badge>}
        actions={
          <div className="flex flex-wrap gap-2">
            <GrantAccessButton orgId={p.id} currency={p.currency_code} />
            {p.access_status === "trial" && <ExtendTrialButton orgId={p.id} current={p.trial_ends_at} />}
            {p.access_status === "suspended" ? <ReinstateButton orgId={p.id} name={p.name} /> : <SuspendButton orgId={p.id} name={p.name} />}
          </div>
        }
      />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Access" />
          <CardBody>
            <DescriptionList
              items={[
                { label: "State", value: STATE_LABEL[p.state] },
                { label: p.access_status === "trial" ? "Trial ends" : "Paid until", value: lifetime ? "Lifetime" : end ? fmtDateTime(end) : "—" },
                { label: "Owner", value: [p.owner_name, p.owner_email].filter(Boolean).join(" · ") || "—" },
                { label: "Signed up", value: fmtDate(p.created_at) },
                ...(p.suspended_reason ? [{ label: "Reason for hold", value: p.suspended_reason }] : []),
              ]}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Usage" />
          <CardBody>
            <DescriptionList
              columns={1}
              items={[
                { label: "Last activity", value: p.last_activity_at ? fmtDateTime(p.last_activity_at) : "Never" },
                { label: "Sales, last 7 days", value: `${formatNumber(p.sales_7d)} · ${formatMoney(p.sales_7d_total, p.currency_code)}` },
                { label: "Sales, last 30 days", value: `${formatNumber(p.sales_30d)} · ${formatMoney(p.sales_30d_total, p.currency_code)}` },
                { label: "Branches · users · products", value: `${p.branches} · ${p.users} · ${formatNumber(p.products)}` },
              ]}
            />
          </CardBody>
        </Card>
      </div>

      <Card className="mt-5">
        <CardHeader title="Payments" description="Recorded when you grant access with an amount." />
        <DataTable
          rows={payments.data ?? []}
          rowKey={(r) => String(r.id)}
          empty={<p className="px-5 py-4 text-sm text-muted">No payments recorded.</p>}
          columns={[
            { key: "d", header: "Date", cell: (r) => fmtDateTime(r.created_at) },
            { key: "a", header: "Amount", align: "right", cell: (r) => formatMoney(Number(r.amount), r.currency_code ?? p.currency_code) },
            { key: "p", header: "Period", cell: (r) => PERIOD[r.period] ?? r.period },
            { key: "u", header: "Paid until", cell: (r) => (r.paid_until_after ? fmtDate(r.paid_until_after) : "Lifetime") },
            { key: "r", header: "Reference", cell: (r) => r.reference ?? "—" },
            { key: "b", header: "Recorded by", cell: (r) => (r.recorder as { full_name: string } | null)?.full_name ?? "—" },
          ]}
        />
      </Card>

      <Card className="mt-5">
        <CardHeader title="Access history" />
        <DataTable
          rows={actions.data ?? []}
          rowKey={(r) => String(r.id)}
          empty={<p className="px-5 py-4 text-sm text-muted">No changes yet.</p>}
          columns={[
            { key: "d", header: "Date", cell: (r) => fmtDateTime(r.created_at) },
            { key: "a", header: "Change", cell: (r) => ACTION[r.action] ?? r.action },
            { key: "n", header: "Note", cell: (r) => r.note ?? "—" },
            { key: "b", header: "By", cell: (r) => (r.actor as { full_name: string } | null)?.full_name ?? "—" },
          ]}
        />
      </Card>

      <Card className="mt-5">
        <CardHeader title="Recent activity" description="The pharmacy's own audit log: what was done and by whom." />
        <DataTable
          rows={activity.data ?? []}
          rowKey={(r) => `${r.created_at}-${r.action}-${r.summary}`}
          empty={<p className="px-5 py-4 text-sm text-muted">No activity yet.</p>}
          columns={[
            { key: "d", header: "When", cell: (r) => fmtDateTime(r.created_at) },
            { key: "w", header: "Who", cell: (r) => r.actor_name ?? "—" },
            { key: "s", header: "What", cell: (r) => r.summary ?? `${r.action} ${r.entity_type}` },
          ]}
        />
      </Card>
    </>
  );
}
