import { recordId } from "@/lib/query";
import { notFound } from "next/navigation";
import { Pencil, Plus } from "lucide-react";
import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDate, fmtDateTime, formatMoney } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, DescriptionList } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { Badge, StatusBadge, humanize } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { StatCard } from "@/components/ui/stat-card";
import { LinkTabs } from "@/components/ui/tabs";
import { CustomerPaymentButton } from "./payment";

export const metadata = { title: "Customer" };

export default async function CustomerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const id = await recordId(params);
  const { tab = "purchases" } = await searchParams;
  const ctx = await requirePermission("customers.view");
  const supabase = await getServerSupabase();
  const canClinical = ctx.canAnywhere("patients.view");
  const [{ data: c }, { data: sales }, { data: bal }, { data: entries }, rx] = await Promise.all([
    supabase.from("customers").select("*").eq("id", id).maybeSingle(),
    ctx.canAnywhere("sales.view") ? supabase.from("sales").select("id, sale_number, sold_at, total, status").eq("customer_id", id).order("sold_at", { ascending: false }).limit(100) : Promise.resolve({ data: [] }),
    supabase.from("v_customer_balances").select("balance, credit_limit").eq("customer_id", id).maybeSingle(),
    supabase.from("customer_account_entries").select("id, entry_type, amount, created_at, reference, sales(sale_number)").eq("customer_id", id).order("created_at", { ascending: false }).limit(100),
    canClinical ? supabase.from("prescriptions").select("id, prescription_number, prescriber_name, prescription_date, status").eq("customer_id", id).order("prescription_date", { ascending: false }) : Promise.resolve({ data: [] }),
  ]);
  if (!c) notFound();
  const cur = ctx.org.currency_code;
  const totalSpend = (sales ?? []).reduce((s, x) => s + Number(x.total), 0);
  const { data: methods } = await supabase.from("payment_methods").select("id, name, kind").eq("org_id", ctx.org.id).eq("status", "active").neq("kind", "credit").order("sort_order");
  const payBranches = ctx.branches.filter((b) => ctx.can("sales.credit", b.id));
  return (
    <>
      <PageHeader
        title={c.full_name}
        breadcrumbs={[{ label: "Customers", href: "/customers" }, { label: c.full_name }]}
        meta={<>{c.allow_credit && <Badge tone="info">Credit allowed</Badge>}<StatusBadge status={c.status} /></>}
        actions={
          <>
            {canClinical && ctx.canAnywhere("prescriptions.manage") && <LinkButton href={`/prescriptions/new?customer=${id}`} icon={<Plus className="size-4" />}>Record prescription</LinkButton>}
            {payBranches.length > 0 && Number(bal?.balance ?? 0) > 0 && <CustomerPaymentButton customerId={id} branches={payBranches} defaultBranch={ctx.workingBranch?.id ?? payBranches[0]!.id} methods={methods ?? []} />}
            {ctx.canAnywhere("customers.manage") && <LinkButton href={`/customers/${id}/edit`} icon={<Pencil className="size-4" />}>Edit</LinkButton>}
          </>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Purchases (last 100)" value={formatMoney(totalSpend, cur)} sub={`${sales?.length ?? 0} sales`} />
        <StatCard label="Balance owed" value={formatMoney(bal?.balance ?? 0, cur)} sub={c.allow_credit ? `Limit ${formatMoney(c.credit_limit, cur)}` : "Credit not enabled"} tone={Number(bal?.balance ?? 0) > 0 ? "warning" : "default"} />
        {canClinical && <StatCard label="Prescriptions" value={String(rx.data?.length ?? 0)} />}
        <StatCard label="Customer since" value={fmtDate(c.created_at, ctx.org.timezone)} />
      </div>
      <Card className="mb-4">
        <CardHeader title="Details" />
        <CardBody>
          <DescriptionList columns={4} items={[
            { label: "Phone", value: c.phone }, { label: "Email", value: c.email }, { label: "Date of birth", value: fmtDate(c.date_of_birth) }, { label: "Sex", value: c.sex ? humanize(c.sex) : null },
            { label: "Address", value: c.address }, ...(canClinical ? [{ label: "Allergies", value: c.allergies ? <span className="font-medium text-danger-700">{c.allergies}</span> : "None recorded" }] : []), { label: "Notes", value: c.notes },
          ]} />
        </CardBody>
      </Card>
      <LinkTabs active={tab} tabs={[
        { key: "purchases", label: "Purchase history", href: "?tab=purchases" },
        ...(canClinical ? [{ key: "rx", label: "Prescriptions", href: "?tab=rx" }] : []),
        { key: "account", label: "Credit account", href: "?tab=account" },
      ]} />
      <Card>
        {tab === "purchases" && <DataTable rows={sales ?? []} rowKey={(s) => s.id} rowHref={(s) => `/sales/${s.id}`} columns={[
          { key: "n", header: "Receipt", cell: (s) => s.sale_number }, { key: "d", header: "Date", cell: (s) => fmtDateTime(s.sold_at, ctx.org.timezone) },
          { key: "s", header: "Status", cell: (s) => <StatusBadge status={s.status} /> }, { key: "t", header: "Total", align: "right", cell: (s) => formatMoney(s.total, cur) },
        ]} />}
        {tab === "rx" && canClinical && <DataTable rows={rx.data ?? []} rowKey={(r) => r.id} rowHref={(r) => `/prescriptions/${r.id}`} columns={[
          { key: "n", header: "Prescription", cell: (r) => r.prescription_number }, { key: "p", header: "Prescriber", cell: (r) => r.prescriber_name },
          { key: "d", header: "Date", cell: (r) => fmtDate(r.prescription_date) }, { key: "s", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
        ]} />}
        {tab === "account" && <DataTable rows={entries ?? []} rowKey={(e) => e.id} columns={[
          { key: "d", header: "Date", cell: (e) => fmtDateTime(e.created_at, ctx.org.timezone) }, { key: "t", header: "Entry", cell: (e) => humanize(e.entry_type) },
          { key: "r", header: "Reference", cell: (e) => (e.sales as unknown as { sale_number: string } | null)?.sale_number ?? e.reference ?? "—" },
          { key: "a", header: "Amount", align: "right", cell: (e) => <span className={Number(e.amount) > 0 ? "text-danger-700" : "text-success-700"}>{formatMoney(e.amount, cur)}</span> },
        ]} />}
      </Card>
    </>
  );
}
