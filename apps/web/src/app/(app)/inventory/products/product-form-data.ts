import "server-only";
import { getServerSupabase } from "@/lib/supabase/server";

export async function loadProductFormOptions(orgId: string) {
  const supabase = await getServerSupabase();
  const [c, b, d, t] = await Promise.all([
    supabase.from("product_categories").select("id, name").eq("org_id", orgId).eq("status", "active").order("name"),
    supabase.from("product_brands").select("id, name").eq("org_id", orgId).order("name"),
    supabase.from("dosage_forms").select("name").eq("org_id", orgId).order("name"),
    supabase.from("tax_rates").select("id, name, rate_pct").eq("org_id", orgId).eq("status", "active"),
  ]);
  return { categories: c.data ?? [], brands: b.data ?? [], dosageForms: (d.data ?? []).map((x) => x.name), taxRates: t.data ?? [] };
}
