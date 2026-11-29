import { NextResponse, type NextRequest } from "next/server";
import { toCsv } from "@pharmaxis/core";
import { getContext, branchScope } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";

/** CSV export of current stock levels (respects RLS and branch scope). */
export async function GET(request: NextRequest) {
  const ctx = await getContext();
  if (!ctx?.org || !ctx.canAnywhere("inventory.view")) return new NextResponse("Forbidden", { status: 403 });
  const supabase = await getServerSupabase();
  const { data, error } = await supabase
    .from("v_stock_levels")
    .select("branch_id, sku, name, generic_name, base_unit, qty_sellable, qty_restricted, qty_expired, qty_total, reorder_level, next_expiry")
    .eq("org_id", ctx.org.id)
    .in("branch_id", branchScope(ctx))
    .order("name")
    .limit(20000);
  if (error) return new NextResponse(error.message, { status: 500 });
  const branchName = new Map(ctx.branches.map((b) => [b.id, b.name]));
  let rows = (data ?? []).map((r) => ({ ...r, branch: branchName.get(r.branch_id) ?? r.branch_id }));
  const view = request.nextUrl.searchParams.get("view");
  if (view === "low") rows = rows.filter((r) => r.reorder_level > 0 && (r.qty_sellable ?? 0) <= r.reorder_level);
  if (view === "restricted") rows = rows.filter((r) => (r.qty_restricted ?? 0) > 0 || (r.qty_expired ?? 0) > 0);
  const csv = toCsv(rows, [
    { key: "branch", label: "Branch" },
    { key: "sku", label: "Product code" },
    { key: "name", label: "Product" },
    { key: "generic_name", label: "Generic name" },
    { key: "base_unit", label: "Unit" },
    { key: "qty_sellable", label: "Sellable" },
    { key: "qty_restricted", label: "Restricted" },
    { key: "qty_expired", label: "Expired" },
    { key: "qty_total", label: "Total on hand" },
    { key: "reorder_level", label: "Reorder level" },
    { key: "next_expiry", label: "Next expiry" },
  ]);
  const header = `# ${ctx.org.name} — Stock levels — ${ctx.branch?.name ?? "All branches"} — generated ${new Date().toISOString()}\r\n`;
  return new NextResponse("﻿" + header + csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="stock-levels-${new Date().toISOString().slice(0, 10)}.csv"` },
  });
}
