import { Plus } from "lucide-react";
import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { ilikeAny } from "@/lib/query";
import { fmtDate, formatMoney } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { FilterBar, SearchFilter } from "@/components/ui/filters";
import { StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { today } from "@/lib/format";

export const metadata = { title: "Suppliers" };

export default async function SuppliersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const ctx = await requirePermission("purchasing.view");
  const sp = await searchParams;
  const supabase = await getServerSupabase();
  let q = supabase.from("suppliers").select("id, name, contact_person, phone, payment_terms_days, status").eq("org_id", ctx.org.id).order("name").limit(500);
  const s = ilikeAny(["name", "contact_person", "phone"], sp.q);
  if (s) q = q.or(s);
  const [{ data }, { data: balances }] = await Promise.all([q, supabase.from("v_supplier_balances").select("supplier_id, balance_due, oldest_due_date").eq("org_id", ctx.org.id)]);
  const bal = new Map((balances ?? []).map((b) => [b.supplier_id, b]));
  const t = today(ctx.org.timezone);
  return (
    <>
      <PageHeader title="Suppliers" actions={ctx.canAnywhere("suppliers.manage") && <LinkButton href="/purchasing/suppliers/new" variant="primary" icon={<Plus className="size-4" />}>New supplier</LinkButton>} />
      <Card>
        <FilterBar><SearchFilter placeholder="Search suppliers…" /></FilterBar>
        <DataTable
          rows={data ?? []}
          rowKey={(r) => r.id}
          rowHref={(r) => `/purchasing/suppliers/${r.id}`}
          empty={<EmptyState title="No suppliers yet" action={ctx.canAnywhere("suppliers.manage") ? <LinkButton href="/purchasing/suppliers/new" variant="primary">Add supplier</LinkButton> : undefined} />}
          columns={[
            { key: "name", header: "Supplier", cell: (r) => r.name },
            { key: "contact", header: "Contact", cell: (r) => [r.contact_person, r.phone].filter(Boolean).join(" · ") || "—" },
            { key: "terms", header: "Terms", cell: (r) => `${r.payment_terms_days} days` },
            { key: "balance", header: "Balance due", align: "right", cell: (r) => { const b = bal.get(r.id); return b && Number(b.balance_due) ? <span className="font-semibold">{formatMoney(b.balance_due, ctx.org.currency_code)}</span> : <span className="text-faint">—</span>; } },
            { key: "due", header: "Oldest due", cell: (r) => { const d = bal.get(r.id)?.oldest_due_date; return d ? <span className={d < t ? "font-medium text-danger-700" : ""}>{fmtDate(d)}</span> : "—"; } },
            { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
      </Card>
    </>
  );
}
