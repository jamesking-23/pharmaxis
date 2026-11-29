import { Plus } from "lucide-react";
import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { ilikeAny } from "@/lib/query";
import { fmtDate, formatMoney } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable, Pagination } from "@/components/ui/table";
import { FilterBar, SearchFilter } from "@/components/ui/filters";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";

export const metadata = { title: "Customers" };
const PAGE = 50;

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const ctx = await requirePermission("customers.view");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const supabase = await getServerSupabase();
  let q = supabase.from("customers").select("id, full_name, phone, email, allow_credit, created_at, status", { count: "exact" }).eq("org_id", ctx.org.id).order("full_name").range((page - 1) * PAGE, page * PAGE - 1);
  const s = ilikeAny(["full_name", "phone", "email"], sp.q);
  if (s) q = q.or(s);
  const [{ data, count }, { data: balances }] = await Promise.all([q, supabase.from("v_customer_balances").select("customer_id, balance").eq("org_id", ctx.org.id).neq("balance", 0)]);
  const bal = new Map((balances ?? []).map((b) => [b.customer_id, Number(b.balance)]));
  return (
    <>
      <PageHeader title="Customers" description="Customer and patient records. Clinical details and prescriptions are visible only to staff with patient access." actions={ctx.canAnywhere("customers.manage") && <LinkButton href="/customers/new" variant="primary" icon={<Plus className="size-4" />}>New customer</LinkButton>} />
      <Card>
        <FilterBar><SearchFilter placeholder="Search name, phone or email…" /></FilterBar>
        <DataTable rows={data ?? []} rowKey={(r) => r.id} rowHref={(r) => `/customers/${r.id}`} empty={<EmptyState title="No customers found" />} columns={[
          { key: "n", header: "Name", cell: (r) => r.full_name },
          { key: "p", header: "Phone", cell: (r) => r.phone ?? "—" },
          { key: "e", header: "Email", cell: (r) => r.email ?? "—" },
          { key: "c", header: "Credit", cell: (r) => (r.allow_credit ? <Badge tone="info">Credit allowed</Badge> : "—") },
          { key: "b", header: "Balance owed", align: "right", cell: (r) => (bal.get(r.id) ? <span className="font-semibold">{formatMoney(bal.get(r.id), ctx.org.currency_code)}</span> : "—") },
          { key: "d", header: "Since", cell: (r) => fmtDate(r.created_at, ctx.org.timezone) },
        ]} />
        {(count ?? 0) > PAGE && <Pagination page={page} pageSize={PAGE} total={count ?? 0} baseHref="/customers" params={{ q: sp.q }} />}
      </Card>
    </>
  );
}
