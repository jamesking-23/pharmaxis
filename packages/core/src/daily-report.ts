/**
 * End-of-day report as a standalone HTML document — the same layout the daily email uses.
 * Mirrors renderReport() in supabase/functions/daily-reports/index.ts; keep the two in step
 * (core/test/daily-report.test.ts compares them).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type DailyReportData = Record<string, any>;
type Report = DailyReportData;

const money = (v: unknown, currency: string) =>
  `${currency} ${Number(v ?? 0).toLocaleString("en-UG", { maximumFractionDigits: currency === "UGX" ? 0 : 2 })}`;
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function renderDailyReport(r: Report, appUrl: string): { subject: string; html: string; text: string } {
  const cur = r.organisation.currency as string;
  const m = (v: unknown) => money(v, cur);
  const n = (v: unknown) => Number(v ?? 0).toLocaleString("en-UG");
  const gp = Number(r.gross_profit.revenue) - Number(r.gross_profit.cogs);
  const fmtDay = (d: string, opts: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", ...opts });
  // A report covers one day (the daily email) or a period (week, month, year) when `to` is a later date.
  const multi = !!r.to && r.to !== r.date;
  const day = multi
    ? `${fmtDay(r.date, { day: "numeric", month: "long", year: "numeric" })} – ${fmtDay(r.to, { day: "numeric", month: "long", year: "numeric" })}`
    : fmtDay(r.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const asked = r.on_demand ? new Date(r.generated_at).toLocaleTimeString("en-GB", { timeZone: r.organisation.timezone, hour: "2-digit", minute: "2-digit" }) : null;
  const subject = asked
    ? `${r.organisation.name} — report so far today (${asked}): ${m(r.sales.total)} sold`
    : `${r.organisation.name} — ${multi ? "report" : "daily report"} for ${day}: ${m(r.sales.total)} sold`;
  // Every product sold, one row per product line. Reports stored before migration 0038 list receipts instead.
  const lines: any[] = r.sold_list ?? (r.sales_list ?? []).map((x: any) => ({ ...x, product: x.items, qty: null }));
  const refundsList: any[] = r.refunds_list ?? [];
  const expensesList: any[] = r.expenses_list ?? [];
  const received: any[] = r.goods_received ?? [];
  const when = (x: any) => (multi && x.day ? `${fmtDay(x.day, { day: "numeric", month: "short" })} ${x.time ?? ""}` : x.time ?? "");
  const stat = (label: string, value: string, sub = "") =>
    `<td style="padding:12px 14px;border:1px solid #E3E8EE;border-radius:8px;background:#fff;vertical-align:top"><div style="font-size:12px;color:#64748B">${label}</div><div style="font-size:20px;font-weight:700;color:#0B2E24;margin-top:4px">${value}</div>${sub ? `<div style="font-size:12px;color:#64748B;margin-top:2px">${sub}</div>` : ""}</td>`;
  // A titled table: header row, one row per item; columns after the first are right-aligned unless listed in `left`.
  const table = (title: string, items: any[] | undefined, cols: [string, (x: any) => string][], left: number[] = [0]) =>
    `<h3 style="font-size:14px;margin:20px 0 6px">${title}</h3>` +
    (!items || items.length === 0 ? `<p style="color:#64748B;font-size:13px;margin:0">None</p>` :
    `<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:13px"><tr>${cols.map(([h], i) => `<th style="padding:6px 4px;border-bottom:2px solid #E3E8EE;font-size:11px;color:#64748B;font-weight:600;text-align:${left.includes(i) ? "left" : "right"}">${h}</th>`).join("")}</tr>${items.map((x) => `<tr>${cols.map(([, f], i) => `<td style="padding:6px 4px;border-bottom:1px solid #EEF1F4;vertical-align:top;${left.includes(i) ? "text-align:left" : "text-align:right;white-space:nowrap"}">${f(x)}</td>`).join("")}</tr>`).join("")}</table>`);
  const muted = (s: string) => (s ? `<div style="font-size:11px;color:#64748B">${s}</div>` : "");
  const attention = [
    Number(r.expired_in_stock) > 0 && `${r.expired_in_stock} expired batch(es) still in stock`,
    Number(r.expiring_30_days) > 0 && `${r.expiring_30_days} batch(es) expire within 30 days`,
    Number(r.low_stock) > 0 && `${r.low_stock} product(s) at or below reorder level`,
    Number(r.pending_approvals) > 0 && `${r.pending_approvals} approval(s) waiting`,
    Number(r.open_sync_conflicts) > 0 && `${r.open_sync_conflicts} offline sync conflict(s) to review`,
  ].filter(Boolean) as string[];
  const batchCols: [string, (x: any) => string][] = [["Product", (x) => esc(x.name)], ["Batch", (x) => esc(x.batch_number)], ["Branch", (x) => esc(x.branch)], ["Expiry", (x) => esc(x.expiry_date)], ["Qty", (x) => n(x.qty)]];
  const extras = [Number(r.sales.discounts) > 0 && `Discounts given: ${m(r.sales.discounts)}`, Number(r.sales.tax) > 0 && `Tax: ${m(r.sales.tax)}`].filter(Boolean).join(" · ");
  const html = `<!doctype html><html><body style="margin:0;background:#F6F8FA;font-family:Inter,Segoe UI,Roboto,Arial,sans-serif;color:#0B2E24">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table width="680" cellpadding="0" cellspacing="0" style="max-width:680px;width:100%">
<tr><td style="background:#0B2E24;color:#fff;padding:18px 22px;border-radius:12px 12px 0 0">
<div style="font-size:13px;opacity:.75">PharmAxis · ${multi ? "Report" : "Daily report"}</div>
<div style="font-size:20px;font-weight:700;margin-top:2px">${esc(r.organisation.name)}</div>
<div style="font-size:13px;opacity:.75;margin-top:2px">${esc(day)}${asked ? ` · so far, as of ${esc(asked)} (sent on request)` : ""}</div></td></tr>
<tr><td style="background:#fff;padding:20px 22px;border:1px solid #E3E8EE;border-top:0">
<table width="100%" cellpadding="0" cellspacing="8" style="border-collapse:separate"><tr>
${stat("Total sold", m(r.sales.total))}
${stat("Gross profit", m(gp), Number(r.gross_profit.revenue) > 0 ? `${((gp / Number(r.gross_profit.revenue)) * 100).toFixed(1)}% margin` : "")}
${Number(r.refunds.count) > 0 ? stat("Refunds", m(r.refunds.total)) : ""}
${Number(r.expenses) > 0 ? stat("Expenses", m(r.expenses)) : ""}
</tr></table>
${extras ? `<p style="font-size:13px;margin:10px 0 0;color:#334155">${extras}</p>` : ""}
${attention.length ? `<div style="margin:16px 0;padding:12px 14px;background:#FFF7E8;border:1px solid #F1D9A6;border-radius:8px;font-size:13px"><strong>Needs attention</strong><ul style="margin:6px 0 0;padding-left:18px">${attention.map((a) => `<li>${esc(a)}</li>`).join("")}</ul></div>` : ""}
${table("Products sold", lines, [["Time", (x) => `${esc(when(x))}${muted(`${esc(x.number)}${x.origin === "offline" ? " · offline" : ""}`)}`], ["Product", (x) => `${esc(x.product)}${x.qty != null ? ` <span style="color:#64748B">× ${n(x.qty)}${x.unit ? ` ${esc(x.unit)}` : ""}</span>` : ""}${muted(esc([x.cashier, x.branch].filter(Boolean).join(" · ")))}`], ["Paid by", (x) => esc(x.paid_by ?? "")], ["Total", (x) => `${m(x.total)}${Number(x.refunded) > 0 ? `<div style="font-size:11px;color:#C44545">refunded ${m(x.refunded)}</div>` : ""}`]], [0, 1, 2])}
${r.sold_list_truncated ? `<p style="color:#64748B;font-size:12px;margin:6px 0 0">Showing the first ${n(lines.length)} products. Choose a shorter period to see the rest.</p>` : ""}
${multi && r.days ? table("Sales by day", r.days.filter((x: any) => Number(x.total) > 0), [["Day", (x) => esc(fmtDay(x.day, { weekday: "short", day: "numeric", month: "short" }))], ["Amount", (x) => m(x.total)]]) : ""}
${table("Payments", r.payments, [["Method", (x) => esc(x.name)], ["Amount", (x) => m(x.amount)]])}
${(r.branches ?? []).length > 1 ? table("Branches", r.branches, [["Branch", (x) => esc(x.name)], ["Amount", (x) => m(x.total)]]) : ""}
${(r.staff ?? []).length ? table("Sales by staff", r.staff, [["Staff", (x) => esc(x.name)], ["Amount", (x) => m(x.total)]]) : ""}
${refundsList.length ? table("Refunds", refundsList, [["Time", (x) => `${esc(when(x))}${muted(esc(x.number))}`], ["Details", (x) => `${esc(x.items ?? "")}${muted(esc([x.sale_number && `sale ${x.sale_number}`, x.reason, x.by_name].filter(Boolean).join(" · ")))}`], ["Amount", (x) => m(x.total)]], [0, 1]) : ""}
${expensesList.length ? table("Expenses", expensesList, [["Expense", (x) => `${esc(x.category ?? "")}${muted(esc([x.number, x.payee, x.description].filter(Boolean).join(" · ")))}`], ["Amount", (x) => m(x.amount)]]) : ""}
${received.length ? table("Goods received", received, [["Receipt", (x) => esc(x.number)], ["Supplier", (x) => esc(x.supplier ?? "")], ["Invoice", (x) => esc(x.invoice ?? "")], ["Items", (x) => n(x.lines)]], [0, 1, 2]) : ""}
${(r.expired_list ?? []).length ? table("Expired, still in stock", r.expired_list, batchCols, [0, 1, 2]) : ""}
${r.stock_review ? `<h3 style="font-size:15px;margin:26px 0 0;padding-top:14px;border-top:2px solid #E3E8EE">${multi ? "Stock check" : "Weekly stock check"}</h3>
${table("Low stock", r.low_stock_list ?? [], [["Product", (x) => esc(x.name)], ["On hand", (x) => `${n(x.on_hand)} ${esc(x.unit ?? "")}`], ["Reorder level", (x) => n(x.reorder_level)]])}
${table("Expiring within 30 days", r.expiring_list ?? [], batchCols, [0, 1, 2])}` : ""}
${appUrl ? `<p style="margin-top:18px"><a href="${esc(appUrl)}/dashboard" style="display:inline-block;background:#1B6B4F;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600;font-size:14px">Open PharmAxis</a></p>` : ""}
</td></tr>
<tr><td style="padding:14px 22px;font-size:11px;color:#64748B">Times use ${esc(r.organisation.timezone)}. Figures come from recorded transactions at ${esc(new Date(r.generated_at).toISOString().slice(0, 16).replace("T", " "))} UTC.${multi ? "" : " Low stock and expiring items are listed on the last open day of each week."} Change recipients or business hours in Settings → Daily report.</td></tr>
</table></td></tr></table></body></html>`;
  const text = [
    `${r.organisation.name} — ${multi ? "report" : "daily report"} for ${day}${asked ? ` (so far, as of ${asked})` : ""}`,
    `Total sold: ${m(r.sales.total)}`, `Gross profit: ${m(gp)}`,
    ...(Number(r.refunds.count) > 0 ? [`Refunds: ${m(r.refunds.total)}`] : []),
    ...(Number(r.expenses) > 0 ? [`Expenses: ${m(r.expenses)}`] : []),
    ...attention.map((a) => `! ${a}`),
    "", "Products sold:",
    ...lines.map((x) => `- ${when(x)} ${x.product ?? ""}${x.qty != null ? ` × ${n(x.qty)}${x.unit ? ` ${x.unit}` : ""}` : ""} · ${x.paid_by ?? ""} · ${m(x.total)}`),
  ].join("\n");
  return { subject, html, text };
}


export type ReportPeriod = "day" | "week" | "month" | "year";
export const REPORT_PERIODS: { value: ReportPeriod; label: string }[] = [
  { value: "day", label: "Day" }, { value: "week", label: "Week" }, { value: "month", label: "Month" }, { value: "year", label: "Year" },
];

/** The dates a report covers: the day itself, its week (Monday to Sunday), its calendar month or its year. Dates are YYYY-MM-DD. */
export function reportRange(period: ReportPeriod, date: string): { from: string; to: string } {
  const d = new Date(`${date}T00:00:00Z`);
  const iso = (x: Date) => x.toISOString().slice(0, 10);
  const y = d.getUTCFullYear(), mo = d.getUTCMonth();
  if (period === "week") {
    const monday = new Date(d); monday.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    const sunday = new Date(monday); sunday.setUTCDate(monday.getUTCDate() + 6);
    return { from: iso(monday), to: iso(sunday) };
  }
  if (period === "month") return { from: iso(new Date(Date.UTC(y, mo, 1))), to: iso(new Date(Date.UTC(y, mo + 1, 0))) };
  if (period === "year") return { from: `${y}-01-01`, to: `${y}-12-31` };
  return { from: date, to: date };
}

export const isReportPeriod = (v: unknown): v is ReportPeriod => v === "day" || v === "week" || v === "month" || v === "year";
