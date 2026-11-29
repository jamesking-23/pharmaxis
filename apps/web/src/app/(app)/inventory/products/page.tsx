import { Plus, Upload } from "lucide-react";
import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { ilikeAny } from "@/lib/query";
import { formatMoney } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable, Pagination } from "@/components/ui/table";
import { FilterBar, SearchFilter, SelectFilter } from "@/components/ui/filters";
import { Badge, StatusBadge, humanize } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { CategoryQuickAdd } from "./category-quick-add";

export const metadata = { title: "Products" };
const PAGE = 50;

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; status?: string; rx?: string; page?: string }> }) {
  const ctx = await requirePermission("inventory.view");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const supabase = await getServerSupabase();
  let q = supabase
    .from("products")
    .select("id, sku, name, generic_name, strength, dosage_form, base_unit, selling_price, prescription_class, kind, status, product_categories(name)", { count: "exact" })
    .eq("org_id", ctx.org.id)
    .order("name")
    .range((page - 1) * PAGE, page * PAGE - 1);
  const search = ilikeAny(["name", "sku", "generic_name", "active_ingredients"], sp.q);
  if (search) q = q.or(search);
  if (sp.category) q = q.eq("category_id", sp.category);
  q = q.eq("status", (sp.status as "active" | "inactive") ?? "active");
  if (sp.rx) q = q.eq("prescription_class", sp.rx as "none");
  const [{ data, count }, { data: categories }] = await Promise.all([q, supabase.from("product_categories").select("id, name").eq("org_id", ctx.org.id).order("name")]);
  const canManage = ctx.canAnywhere("products.manage");
  return (
    <>
      <PageHeader
        title="Product catalogue"
        description="Medicines and other products. Batch, expiry and cost details live on each product's batches."
        actions={
          canManage && (
            <>
              <CategoryQuickAdd />
              <LinkButton href="/inventory/import" icon={<Upload className="size-4" />}>Import</LinkButton>
              <LinkButton href="/inventory/products/new" variant="primary" icon={<Plus className="size-4" />}>New product</LinkButton>
            </>
          )
        }
      />
      <Card>
        <FilterBar>
          <SearchFilter placeholder="Search name, generic, ingredient, code…" />
          <SelectFilter param="category" label="Category" allLabel="All categories" options={(categories ?? []).map((c) => ({ value: c.id, label: c.name }))} />
          <SelectFilter param="rx" label="Classification" allLabel="All classifications" options={[{ value: "none", label: "Unrestricted" }, { value: "pharmacy_only", label: "Pharmacy only" }, { value: "prescription_only", label: "Prescription only" }, { value: "controlled", label: "Controlled" }]} />
          <SelectFilter param="status" label="Status" allLabel="Active" options={[{ value: "inactive", label: "Inactive" }]} />
        </FilterBar>
        <DataTable
          rows={data ?? []}
          rowKey={(r) => r.id}
          rowHref={(r) => `/inventory/products/${r.id}`}
          empty={<EmptyState title="No products found" description={canManage ? "Create a product or import your catalogue from a spreadsheet." : undefined} action={canManage ? <LinkButton href="/inventory/products/new" variant="primary">New product</LinkButton> : undefined} />}
          columns={[
            { key: "name", header: "Product", cell: (r) => <span>{r.name}<span className="block text-xs font-normal text-muted">{[r.generic_name, r.strength, r.dosage_form].filter(Boolean).join(" · ") || r.sku}</span></span> },
            { key: "sku", header: "Code", cell: (r) => <span className="font-mono text-xs">{r.sku}</span> },
            { key: "category", header: "Category", cell: (r) => (r.product_categories as unknown as { name: string } | null)?.name ?? <span className="text-faint">—</span> },
            { key: "kind", header: "Type", cell: (r) => humanize(r.kind) },
            { key: "rx", header: "Classification", cell: (r) => (r.prescription_class === "none" ? <span className="text-faint">—</span> : <Badge tone={r.prescription_class === "controlled" ? "danger" : r.prescription_class === "prescription_only" ? "warning" : "info"}>{humanize(r.prescription_class)}</Badge>) },
            { key: "price", header: "Price", align: "right", cell: (r) => <span>{formatMoney(r.selling_price, ctx.org.currency_code)}<span className="text-xs text-muted"> /{r.base_unit}</span></span> },
            { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
        {(count ?? 0) > PAGE && <Pagination page={page} pageSize={PAGE} total={count ?? 0} baseHref="/inventory/products" params={{ q: sp.q, category: sp.category, status: sp.status, rx: sp.rx }} />}
      </Card>
    </>
  );
}
