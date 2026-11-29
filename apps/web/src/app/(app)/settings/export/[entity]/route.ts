import { NextResponse, type NextRequest } from "next/server";
import { toCsv } from "@pharmaxis/core";
import { getContext, branchScope } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { shiftDate, today } from "@/lib/format";

/** Organisation data export (CSV). Data access is governed by RLS for the signed-in user. */
export async function GET(_: NextRequest, { params }: { params: Promise<{ entity: string }> }) {
  const { entity } = await params;
  const ctx = await getContext();
  if (!ctx?.org || !ctx.canAnywhere("settings.manage")) return new NextResponse("Forbidden", { status: 403 });
  const sb = await getServerSupabase();
  const since = shiftDate(today(ctx.org.timezone), -365);
  const queries: Record<string, () => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>> = {
    products: () => sb.from("products").select("sku, name, generic_name, kind, strength, dosage_form, base_unit, selling_price, prescription_class, reorder_level, status, created_at").eq("org_id", ctx.org.id).order("name"),
    customers: () => sb.from("customers").select("full_name, phone, email, date_of_birth, sex, address, allow_credit, credit_limit, status, created_at").eq("org_id", ctx.org.id).order("full_name"),
    suppliers: () => sb.from("suppliers").select("name, contact_person, phone, email, address, tax_identification_number, license_number, payment_terms_days, status").eq("org_id", ctx.org.id).order("name"),
    batches: () => sb.from("batches").select("batch_number, expiry_date, qty_received, qty_on_hand, status, received_at, branch_id, products(sku, name)").eq("org_id", ctx.org.id).in("branch_id", branchScope(ctx)).order("received_at"),
    sales: () => sb.from("sales").select("sale_number, sold_at, origin, status, subtotal, discount_total, tax_total, total, refunded_total, branch_id").eq("org_id", ctx.org.id).in("branch_id", branchScope(ctx)).gte("sold_at", since).order("sold_at"),
    journal: () => sb.from("journal_lines").select("debit, credit, memo, branch_id, accounts(code, name), journal_entries(entry_number, entry_date, source_type, memo)").eq("org_id", ctx.org.id).order("id"),
  };
  const q = queries[entity];
  if (!q) return new NextResponse("Unknown export", { status: 404 });
  const { data, error } = await q();
  if (error) return new NextResponse(error.message, { status: 500 });
  const flat = (data ?? []).map((row) => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row as Record<string, unknown>)) {
      if (v && typeof v === "object" && !Array.isArray(v)) for (const [k2, v2] of Object.entries(v)) out[`${k}_${k2}`] = v2;
      else out[k] = v;
    }
    return out;
  });
  return new NextResponse("﻿" + toCsv(flat), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="pharmaxis-${entity}-${today(ctx.org.timezone)}.csv"` } });
}
