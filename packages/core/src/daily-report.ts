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
  const gp = Number(r.gross_profit.revenue) - Number(r.gross_profit.cogs);
  const day = new Date(`${r.date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const asked = r.on_demand ? new Date(r.generated_at).toLocaleTimeString("en-GB", { timeZone: r.organisation.timezone, hour: "2-digit", minute: "2-digit" }) : null;
  const subject = asked
    ? `${r.organisation.name} — report so far today (${asked}): ${money(r.sales.total, cur)} sales`
    : `${r.organisation.name} — daily report for ${day}: ${money(r.sales.total, cur)} sales`;
  const stat = (label: string, value: string, sub = "") =>
    `<td style="padding:12px 14px;border:1px solid #E3E8EE;border-radius:8px;background:#fff;vertical-align:top"><div style="font-size:12px;color:#64748B">${label}</div><div style="font-size:20px;font-weight:700;color:#0B2E24;margin-top:4px">${value}</div>${sub ? `<div style="font-size:12px;color:#64748B;margin-top:2px">${sub}</div>` : ""}</td>`;
  const rows = (items: any[], cols: [string, (x: any) => string][]) =>
    items.length === 0 ? `<p style="color:#64748B;font-size:13px">None</p>` :
    `<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:13px">${items.map((x) => `<tr>${cols.map(([, f], i) => `<td style="padding:6px 0;border-bottom:1px solid #EEF1F4;${i ? "text-align:right" : ""}">${f(x)}</td>`).join("")}</tr>`).join("")}</table>`;
  const attention = [
    Number(r.expired_in_stock) > 0 && `${r.expired_in_stock} expired batch(es) still in stock`,
    Number(r.expiring_30_days) > 0 && `${r.expiring_30_days} batch(es) expire within 30 days`,
    Number(r.low_stock) > 0 && `${r.low_stock} product(s) at or below reorder level`,
    Number(r.pending_approvals) > 0 && `${r.pending_approvals} approval(s) waiting`,
    Number(r.open_sync_conflicts) > 0 && `${r.open_sync_conflicts} offline sync conflict(s) to review`,
    Number(r.open_cash_sessions) > 0 && `${r.open_cash_sessions} cash session(s) still open`,
  ].filter(Boolean) as string[];
  const html = `<!doctype html><html><body style="margin:0;background:#F6F8FA;font-family:Inter,Segoe UI,Roboto,Arial,sans-serif;color:#0B2E24">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%">
<tr><td style="background:#0B2E24;color:#fff;padding:18px 22px;border-radius:12px 12px 0 0">
<div style="font-size:13px;opacity:.75">PharmAxis · Daily report</div>
<div style="font-size:20px;font-weight:700;margin-top:2px">${esc(r.organisation.name)}</div>
<div style="font-size:13px;opacity:.75;margin-top:2px">${esc(day)}${asked ? ` · so far, as of ${esc(asked)} (sent on request)` : ""}</div></td></tr>
<tr><td style="background:#fff;padding:20px 22px;border:1px solid #E3E8EE;border-top:0">
<table width="100%" cellpadding="0" cellspacing="8" style="border-collapse:separate"><tr>
${stat("Sales", money(r.sales.total, cur), `${r.sales.count} transaction(s)`)}
${stat("Gross profit", money(gp, cur), Number(r.gross_profit.revenue) > 0 ? `${((gp / Number(r.gross_profit.revenue)) * 100).toFixed(1)}% margin` : "")}
${stat("Refunds", money(r.refunds.total, cur), `${r.refunds.count} refund(s)`)}
</tr></table>
${attention.length ? `<div style="margin:16px 0;padding:12px 14px;background:#FFF7E8;border:1px solid #F1D9A6;border-radius:8px;font-size:13px"><strong>Needs attention</strong><ul style="margin:6px 0 0;padding-left:18px">${attention.map((a) => `<li>${esc(a)}</li>`).join("")}</ul></div>` : ""}
<h3 style="font-size:14px;margin:18px 0 6px">Payments</h3>${rows(r.payments, [["Method", (x) => esc(x.name)], ["Amount", (x) => money(x.amount, cur)]])}
<h3 style="font-size:14px;margin:18px 0 6px">Branches</h3>${rows(r.branches, [["Branch", (x) => esc(x.name)], ["Sales", (x) => `${money(x.total, cur)} · ${x.count}`]])}
<h3 style="font-size:14px;margin:18px 0 6px">Top products</h3>${rows(r.top_products, [["Product", (x) => esc(x.name)], ["Revenue", (x) => `${money(x.revenue, cur)} · ${x.qty}`]])}
${(r.cash_sessions ?? []).length ? `<h3 style="font-size:14px;margin:18px 0 6px">Cash sessions closed</h3>${rows(r.cash_sessions, [["Session", (x) => `${esc(x.session_number)} · ${esc(x.cashier)}`], ["Variance", (x) => `<span style="color:${Number(x.variance) === 0 ? "#16845B" : "#C44545"}">${money(x.variance, cur)}</span>`]])}` : ""}
<p style="font-size:13px;margin-top:18px">Expenses recorded: ${money(r.expenses, cur)} · Offline sales: ${r.sales.offline}</p>
${appUrl ? `<p style="margin-top:18px"><a href="${esc(appUrl)}/dashboard" style="display:inline-block;background:#1B6B4F;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600;font-size:14px">Open PharmAxis</a></p>` : ""}
</td></tr>
<tr><td style="padding:14px 22px;font-size:11px;color:#64748B">Times use ${esc(r.organisation.timezone)}. Figures come from recorded transactions at ${esc(new Date(r.generated_at).toISOString().slice(0, 16).replace("T", " "))} UTC. Change recipients or business hours in Settings → Daily report.</td></tr>
</table></td></tr></table></body></html>`;
  const text = [`${r.organisation.name} — daily report for ${day}${asked ? ` (so far, as of ${asked})` : ""}`, `Sales: ${money(r.sales.total, cur)} (${r.sales.count})`, `Gross profit: ${money(gp, cur)}`, `Refunds: ${money(r.refunds.total, cur)} (${r.refunds.count})`, ...attention.map((a) => `! ${a}`)].join("\n");
  return { subject, html, text };
}
