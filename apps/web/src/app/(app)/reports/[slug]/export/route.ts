import { NextResponse, type NextRequest } from "next/server";
import { toCsv } from "@pharmaxis/core";
import { getContext } from "@/lib/session";
import { reportBySlug } from "@/lib/reports";
import { dateRange } from "@/lib/format";

export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const def = reportBySlug(slug);
  const ctx = await getContext();
  if (!def || !ctx?.org) return new NextResponse("Not found", { status: 404 });
  if (!def.permission.some((p) => ctx.canAnywhere(p)) || (!ctx.canAnywhere("reports.export") && !ctx.canAnywhere("finance.export"))) return new NextResponse("Forbidden: reports.export required", { status: 403 });
  const sp = Object.fromEntries(request.nextUrl.searchParams);
  const { from, to } = dateRange(sp, ctx.org.timezone, 30);
  const result = await def.load(ctx, { from, to, days: Number(sp.days) || 90 });
  const meta = [
    `# ${def.title}`,
    `# Organisation: ${ctx.org.name}`,
    `# Branch: ${ctx.branch?.name ?? "All accessible branches"}`,
    `# Period: ${def.period ? `${from} to ${to}` : "Current position"}`,
    `# Currency: ${ctx.org.currency_code}`,
    `# Method: ${def.method}`,
    `# Generated: ${new Date().toISOString()}`,
  ].map((l) => `"${l.replace(/"/g, '""')}"`).join("\r\n");
  const csv = toCsv(result.rows, result.columns.map((c) => ({ key: c.key, label: c.label })));
  return new NextResponse(`﻿${meta}\r\n${csv}\r\n`, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${slug}-${from}-${to}.csv"` } });
}
