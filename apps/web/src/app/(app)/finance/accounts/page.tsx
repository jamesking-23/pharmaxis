import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { formatMoney, today } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { Badge, humanize } from "@/components/ui/badge";
import { AddAccount } from "./add-account";

export const metadata = { title: "Chart of accounts" };

export default async function AccountsPage() {
  const ctx = await requirePermission("finance.view");
  const supabase = await getServerSupabase();
  const { data: tb } = ctx.can("finance.view", null)
    ? await supabase.rpc("report_trial_balance", { p_org: ctx.org.id, p_as_of: today(ctx.org.timezone) })
    : { data: null };
  const { data: accounts } = await supabase.from("accounts").select("id, code, name, account_type, system_key, status").eq("org_id", ctx.org.id).order("code");
  const bal = new Map((tb ?? []).map((r) => [r.account_code, r]));
  const cur = ctx.org.currency_code;
  const dr = (tb ?? []).reduce((s, r) => s + Number(r.debit), 0);
  const cr = (tb ?? []).reduce((s, r) => s + Number(r.credit), 0);
  return (
    <>
      <PageHeader title="Chart of accounts & trial balance" description={tb ? `Trial balance as at today · Debits ${formatMoney(dr, cur)} = Credits ${formatMoney(cr, cur)}` : "Organisation-wide finance access is needed to see balances."} actions={ctx.can("finance.manage_accounts", null) && <AddAccount />} />
      <Card>
        <DataTable rows={accounts ?? []} rowKey={(a) => a.id} columns={[
          { key: "c", header: "Code", cell: (a) => <span className="font-mono">{a.code}</span> },
          { key: "n", header: "Account", cell: (a) => <span>{a.name}{a.system_key && <Badge className="ml-2">System</Badge>}</span> },
          { key: "t", header: "Type", cell: (a) => humanize(a.account_type) },
          ...(tb ? [
            { key: "d", header: "Debits", align: "right" as const, cell: (a: { code: string }) => formatMoney(bal.get(a.code)?.debit ?? 0, cur) },
            { key: "cr", header: "Credits", align: "right" as const, cell: (a: { code: string }) => formatMoney(bal.get(a.code)?.credit ?? 0, cur) },
            { key: "b", header: "Balance", align: "right" as const, cell: (a: { code: string }) => <span className="font-semibold">{formatMoney(bal.get(a.code)?.balance ?? 0, cur)}</span> },
          ] : []),
        ]} />
      </Card>
    </>
  );
}
