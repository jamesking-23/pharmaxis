import { NextResponse, type NextRequest } from "next/server";
import { toCsv } from "@pharmaxis/core";
import { getContext, branchScope } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { dateRange, dayRange } from "@/lib/format";

export async function GET(request: NextRequest) {
  const ctx = await getContext();
  if (!ctx?.org || !ctx.canAnywhere("compliance.view")) return new NextResponse("Forbidden", { status: 403 });
  const sp = Object.fromEntries(request.nextUrl.searchParams);
  const { from, to } = dateRange(sp, ctx.org.timezone, 30);
  const [start, end] = dayRange(from, to, ctx.org.timezone);
  const supabase = await getServerSupabase();
  const scope = branchScope(ctx);
  let rows: Record<string, unknown>[] = [];
  if (sp.register === "prescriptions") {
    const { data } = await supabase.from("prescriptions").select("prescription_number, created_at, prescription_date, prescriber_name, prescriber_registration_no, prescriber_facility, status, customers(full_name)").eq("org_id", ctx.org.id).in("branch_id", scope).gte("created_at", start).lt("created_at", end).order("created_at");
    rows = (data ?? []).map((r) => ({ ...r, patient: (r.customers as unknown as { full_name: string }).full_name, customers: undefined }));
  } else if (sp.register === "disposals") {
    const { data } = await supabase.from("disposal_records").select("disposal_number, disposed_at, qty, reason, method, witness_name, authority_reference, products(name), batches(batch_number, expiry_date)").eq("org_id", ctx.org.id).in("branch_id", scope).gte("disposed_at", start).lt("disposed_at", end).order("disposed_at");
    rows = (data ?? []).map((r) => ({ disposal_number: r.disposal_number, disposed_at: r.disposed_at, product: (r.products as unknown as { name: string }).name, batch: (r.batches as unknown as { batch_number: string }).batch_number, expiry: (r.batches as unknown as { expiry_date: string }).expiry_date, qty: r.qty, reason: r.reason, method: r.method, witness: r.witness_name, reference: r.authority_reference }));
  } else {
    let q = supabase.from("dispensing_records").select("dispensed_at, qty, batch_numbers, products!inner(name, prescription_class), prescriptions(prescription_number, prescriber_name, prescriber_registration_no, customers(full_name)), sales(sale_number), dispenser:dispensed_by(full_name)").eq("org_id", ctx.org.id).in("branch_id", scope).gte("dispensed_at", start).lt("dispensed_at", end).order("dispensed_at");
    if (sp.register === "controlled") q = q.eq("products.prescription_class", "controlled");
    const { data } = await q;
    rows = (data ?? []).map((r) => { const p = r.prescriptions as unknown as { prescription_number: string; prescriber_name: string; prescriber_registration_no: string | null; customers: { full_name: string } }; return { dispensed_at: r.dispensed_at, patient: p.customers.full_name, product: (r.products as unknown as { name: string }).name, qty: r.qty, batches: r.batch_numbers, prescription: p.prescription_number, prescriber: p.prescriber_name, prescriber_reg: p.prescriber_registration_no, dispensed_by: (r.dispenser as unknown as { full_name: string } | null)?.full_name, sale: (r.sales as unknown as { sale_number: string }).sale_number }; });
  }
  const head = `# ${ctx.org.name} — ${sp.register ?? "dispensing"} register — ${ctx.branch?.name ?? "All branches"} — ${from} to ${to} — generated ${new Date().toISOString()}\r\n`;
  return new NextResponse("﻿" + head + toCsv(rows.map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined)))), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${sp.register ?? "dispensing"}-register-${from}-${to}.csv"` } });
}
