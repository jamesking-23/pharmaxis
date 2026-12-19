import { NextResponse, type NextRequest } from "next/server";
import { isReportPeriod, renderDailyReport, reportRange, type DailyReportData } from "@pharmaxis/core";
import { getContext } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { today } from "@/lib/format";

/**
 * The report for any day, week, month or year, on demand: the same document the daily email contains.
 * `?period=day|week|month|year` (default day) and `?date=YYYY-MM-DD` (default today) pick the range
 * (week = Monday to Sunday around the date). `?view=1` opens it in the browser for printing / saving as PDF
 * instead of downloading the .html file. The period_report RPC enforces permissions.
 */
export async function GET(req: NextRequest) {
  const ctx = await getContext();
  if (!ctx?.org || !ctx.canAnywhere("settings.manage")) return new NextResponse("Forbidden", { status: 403 });
  const params = req.nextUrl.searchParams;
  const date = params.get("date") || today(ctx.org.timezone);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) return new NextResponse("Invalid date", { status: 400 });
  const asked = params.get("period");
  const period = isReportPeriod(asked) ? asked : "day";
  const { from, to } = reportRange(period, date);
  const sb = await getServerSupabase();
  const { data, error } = await sb.rpc("period_report", { p_org: ctx.org.id, p_from: from, p_to: to });
  if (error || !data) return new NextResponse(error?.message ?? "No report available", { status: error ? 500 : 404 });
  const { subject, html } = renderDailyReport(data as DailyReportData, req.nextUrl.origin);
  // Give the standalone file a title so it reads well in a browser tab and when printed.
  const doc = html.replace("<html><body", `<html><head><meta charset="utf-8"><title>${subject.replace(/[<>&]/g, "")}</title></head><body`);
  const slug = ctx.org.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "pharmacy";
  const inline = params.get("view") === "1";
  const name = period === "day" ? `pharmaxis-daily-report-${slug}-${from}` : `pharmaxis-${period}ly-report-${slug}-${from}-to-${to}`;
  return new NextResponse(doc, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${name}.html"`,
      "Cache-Control": "private, no-store",
    },
  });
}
