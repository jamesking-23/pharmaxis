import { ArrowLeft } from "lucide-react";
import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDateTime } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { PriceVariations } from "./price-variations";

export const metadata = { title: "Price variations" };

export default async function PriceVariationsPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const ctx = await requirePermission("products.manage");
  const sp = await searchParams;
  const supabase = await getServerSupabase();
  // Cost columns are hidden by column grants: list columns explicitly.
  let pq = supabase.from("products").select("id, sku, name, base_unit, selling_price, category_id").eq("org_id", ctx.org.id).eq("status", "active").order("name").limit(5000);
  if (sp.category) pq = pq.eq("category_id", sp.category);
  const [{ data: products }, { data: categories }, { data: units }, { data: history }] = await Promise.all([
    pq,
    supabase.from("product_categories").select("id, name").eq("org_id", ctx.org.id).order("name"),
    supabase.from("product_units").select("product_id, name, factor, selling_price").eq("org_id", ctx.org.id).eq("status", "active").order("factor"),
    supabase.from("price_adjustments").select("id, pct, product_count, created_at, category:category_id(name), creator:created_by(full_name)").eq("org_id", ctx.org.id).order("created_at", { ascending: false }).limit(10),
  ]);
  const ids = new Set((products ?? []).map((p) => p.id));
  const unitsByProduct: Record<string, { name: string; selling_price: number }[]> = {};
  for (const u of units ?? []) if (ids.has(u.product_id)) (unitsByProduct[u.product_id] ??= []).push({ name: u.name, selling_price: Number(u.selling_price) });

  return (
    <>
      <PageHeader
        title="Price variations"
        description="Raise or lower the selling price of many products at once. Strip and box prices change by the same percentage."
        actions={<LinkButton href="/inventory" icon={<ArrowLeft className="size-4" />}>Stock overview</LinkButton>}
      />
      <PriceVariations
        key={sp.category ?? "all"}
        currency={ctx.org.currency_code}
        categoryId={sp.category ?? null}
        categories={(categories ?? []).map((c) => ({ value: c.id, label: c.name }))}
        products={(products ?? []).map((p) => ({ id: p.id, sku: p.sku, name: p.name, base_unit: p.base_unit, selling_price: Number(p.selling_price), units: unitsByProduct[p.id] ?? [] }))}
      />
      {history && history.length > 0 && (
        <Card className="mt-4">
          <CardHeader title="Recent price changes" />
          <ul className="divide-y divide-line text-sm">
            {history.map((h) => {
              const cat = (h.category as { name: string } | null)?.name;
              const who = (h.creator as { full_name: string | null } | null)?.full_name;
              return (
                <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                  <span>
                    <span className={Number(h.pct) > 0 ? "font-semibold text-brand-700" : "font-semibold text-danger-700"}>{Number(h.pct) > 0 ? "+" : ""}{Number(h.pct)}%</span>{" "}
                    on {h.product_count} product{h.product_count === 1 ? "" : "s"}{cat ? ` in ${cat}` : ""}
                  </span>
                  <span className="text-xs text-muted">{fmtDateTime(h.created_at, ctx.org.timezone)}{who ? ` · ${who}` : ""}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </>
  );
}
