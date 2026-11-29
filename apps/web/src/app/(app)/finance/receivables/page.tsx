import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { EmptyState, Notice } from "@/components/ui/states";

export const metadata = { title: "Receivables" };

export default async function ReceivablesPage() {
  const ctx = await requirePermission("finance.view");
  const supabase = await getServerSupabase();
  const [{ data }, { data: settings }] = await Promise.all([
    supabase.from("v_customer_balances").select("customer_id, full_name, credit_limit, balance").eq("org_id", ctx.org.id).neq("balance", 0).order("balance", { ascending: false }),
    supabase.from("organisation_settings").select("allow_credit_sales").eq("org_id", ctx.org.id).single(),
  ]);
  const cur = ctx.org.currency_code;
  return (
    <>
      <PageHeader title="Customer receivables" description={`Total owed: ${formatMoney((data ?? []).reduce((s, r) => s + Number(r.balance), 0), cur)}`} />
      {!settings?.allow_credit_sales && <div className="mb-4"><Notice tone="info">Credit sales are disabled. Enable them in Settings, then allow credit on individual customers.</Notice></div>}
      <Card>
        <DataTable rows={data ?? []} rowKey={(r) => r.customer_id!} rowHref={(r) => `/customers/${r.customer_id}?tab=account`} empty={<EmptyState title="No outstanding customer balances" />} columns={[
          { key: "n", header: "Customer", cell: (r) => r.full_name },
          { key: "l", header: "Credit limit", align: "right", cell: (r) => formatMoney(r.credit_limit, cur) },
          { key: "b", header: "Balance owed", align: "right", cell: (r) => <span className={Number(r.balance) > Number(r.credit_limit) ? "font-semibold text-danger-700" : "font-semibold"}>{formatMoney(r.balance, cur)}</span> },
        ]} />
      </Card>
    </>
  );
}
