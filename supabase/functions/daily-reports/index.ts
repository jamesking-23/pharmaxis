// Supabase Edge Function: sends due end-of-day reports.
// Invoked every 15 minutes by pg_cron (see docs/DEPLOYMENT.md → "Daily email reports").
// Also "Send report now": a signed-in user posts {"send_now": "<org id>"} with their own access token;
// the database checks their permission (request_daily_report_now) and the report is emailed at once.
//
// Secrets (supabase secrets set …):
//   CRON_SECRET        optional shared secret in the x-cron-secret header. Without it, the header must carry
//                      the Vault token "daily_reports_cron_token" (migration 0017), which pg_cron sends.
//   RESEND_API_KEY     email provider key (optional — without it runs are recorded as
//                      skipped_no_provider and remain viewable in the app)
//   REPORT_FROM_EMAIL  verified sender, e.g. "PharmAxis Reports <reports@yourdomain.com>"
//   APP_URL            web app base URL for links in the email
import { createClient } from "jsr:@supabase/supabase-js@2";

type Report = Record<string, any>;

const money = (v: unknown, currency: string) =>
  `${currency} ${Number(v ?? 0).toLocaleString("en-UG", { maximumFractionDigits: currency === "UGX" ? 0 : 2 })}`;
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function renderReport(r: Report, appUrl: string): { subject: string; html: string; text: string } {
  const cur = r.organisation.currency as string;
  const m = (v: unknown) => money(v, cur);
  const n = (v: unknown) => Number(v ?? 0).toLocaleString("en-UG");
  const gp = Number(r.gross_profit.revenue) - Number(r.gross_profit.cogs);
  const day = new Date(`${r.date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const asked = r.on_demand ? new Date(r.generated_at).toLocaleTimeString("en-GB", { timeZone: r.organisation.timezone, hour: "2-digit", minute: "2-digit" }) : null;
  const subject = asked
    ? `${r.organisation.name} — report so far today (${asked}): ${m(r.sales.total)} sales`
    : `${r.organisation.name} — daily report for ${day}: ${m(r.sales.total)} sales`;
  const stat = (label: string, value: string, sub = "") =>
    `<td style="padding:12px 14px;border:1px solid #E3E8EE;border-radius:8px;background:#fff;vertical-align:top"><div style="font-size:12px;color:#64748B">${label}</div><div style="font-size:20px;font-weight:700;color:#0B2E24;margin-top:4px">${value}</div>${sub ? `<div style="font-size:12px;color:#64748B;margin-top:2px">${sub}</div>` : ""}</td>`;
  // A titled table: header row, one row per item; columns after the first are right-aligned unless listed in `left`.
  const table = (title: string, items: any[] | undefined, cols: [string, (x: any) => string][], left: number[] = [0]) =>
    `<h3 style="font-size:14px;margin:20px 0 6px">${title}${items && items.length ? ` <span style="font-weight:400;color:#64748B">(${items.length})</span>` : ""}</h3>` +
    (!items || items.length === 0 ? `<p style="color:#64748B;font-size:13px;margin:0">None</p>` :
    `<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:13px"><tr>${cols.map(([h], i) => `<th style="padding:6px 4px;border-bottom:2px solid #E3E8EE;font-size:11px;color:#64748B;font-weight:600;text-align:${left.includes(i) ? "left" : "right"}">${h}</th>`).join("")}</tr>${items.map((x) => `<tr>${cols.map(([, f], i) => `<td style="padding:6px 4px;border-bottom:1px solid #EEF1F4;vertical-align:top;${left.includes(i) ? "text-align:left" : "text-align:right;white-space:nowrap"}">${f(x)}</td>`).join("")}</tr>`).join("")}</table>`);
  const products = (r.products_sold ?? r.top_products ?? []) as any[];
  const attention = [
    Number(r.expired_in_stock) > 0 && `${r.expired_in_stock} expired batch(es) still in stock`,
    Number(r.expiring_30_days) > 0 && `${r.expiring_30_days} batch(es) expire within 30 days`,
    Number(r.low_stock) > 0 && `${r.low_stock} product(s) at or below reorder level`,
    Number(r.pending_approvals) > 0 && `${r.pending_approvals} approval(s) waiting`,
    Number(r.open_sync_conflicts) > 0 && `${r.open_sync_conflicts} offline sync conflict(s) to review`,
    Number(r.open_cash_sessions) > 0 && `${r.open_cash_sessions} cash session(s) still open`,
  ].filter(Boolean) as string[];
  const batchCols: [string, (x: any) => string][] = [["Product", (x) => esc(x.name)], ["Batch", (x) => esc(x.batch_number)], ["Branch", (x) => esc(x.branch)], ["Expiry", (x) => esc(x.expiry_date)], ["Qty", (x) => n(x.qty)]];
  const html = `<!doctype html><html><body style="margin:0;background:#F6F8FA;font-family:Inter,Segoe UI,Roboto,Arial,sans-serif;color:#0B2E24">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table width="680" cellpadding="0" cellspacing="0" style="max-width:680px;width:100%">
<tr><td style="background:#0B2E24;color:#fff;padding:18px 22px;border-radius:12px 12px 0 0">
<div style="font-size:13px;opacity:.75">PharmAxis · Daily report</div>
<div style="font-size:20px;font-weight:700;margin-top:2px">${esc(r.organisation.name)}</div>
<div style="font-size:13px;opacity:.75;margin-top:2px">${esc(day)}${asked ? ` · so far, as of ${esc(asked)} (sent on request)` : ""}</div></td></tr>
<tr><td style="background:#fff;padding:20px 22px;border:1px solid #E3E8EE;border-top:0">
<table width="100%" cellpadding="0" cellspacing="8" style="border-collapse:separate"><tr>
${stat("Sales", m(r.sales.total), `${r.sales.count} transaction(s)`)}
${stat("Gross profit", m(gp), Number(r.gross_profit.revenue) > 0 ? `${((gp / Number(r.gross_profit.revenue)) * 100).toFixed(1)}% margin` : "")}
${stat("Refunds", m(r.refunds.total), `${r.refunds.count} refund(s)`)}
${stat("Expenses", m(r.expenses), `${(r.expenses_list ?? []).length || ""}${(r.expenses_list ?? []).length ? " expense(s)" : ""}`)}
</tr></table>
<p style="font-size:13px;margin:10px 0 0;color:#334155">Average sale: ${m(r.sales.average)} · Discounts given: ${m(r.sales.discounts)} · Tax: ${m(r.sales.tax)} · Offline sales: ${n(r.sales.offline)}</p>
${attention.length ? `<div style="margin:16px 0;padding:12px 14px;background:#FFF7E8;border:1px solid #F1D9A6;border-radius:8px;font-size:13px"><strong>Needs attention</strong><ul style="margin:6px 0 0;padding-left:18px">${attention.map((a) => `<li>${esc(a)}</li>`).join("")}</ul></div>` : ""}
${table("Payments", r.payments, [["Method", (x) => esc(x.name)], ["Payments", (x) => n(x.count)], ["Amount", (x) => m(x.amount)]])}
${table("Branches", r.branches, [["Branch", (x) => esc(x.name)], ["Sales", (x) => n(x.count)], ["Amount", (x) => m(x.total)]])}
${r.staff ? table("Sales by staff", r.staff, [["Staff", (x) => esc(x.name)], ["Sales", (x) => n(x.count)], ["Amount", (x) => m(x.total)]]) : ""}
${table("Products sold", products, [["Product", (x) => esc(x.name)], ["Qty", (x) => `${n(x.qty)}${x.unit ? ` ${esc(x.unit)}` : ""}`], ["Sales", (x) => (x.sales == null ? "" : n(x.sales))], ["Revenue", (x) => m(x.revenue)]])}
${r.sales_list ? table("All sales", r.sales_list, [["Time", (x) => `${esc(x.time)}<div style="font-size:11px;color:#64748B">${esc(x.number)}${x.origin === "offline" ? " · offline" : ""}</div>`], ["Items", (x) => `${esc(x.items)}<div style="font-size:11px;color:#64748B">${esc([x.cashier, x.customer, x.branch].filter(Boolean).join(" · "))}</div>`], ["Paid by", (x) => esc(x.paid_by ?? "")], ["Total", (x) => `${m(x.total)}${Number(x.refunded) > 0 ? `<div style="font-size:11px;color:#C44545">refunded ${m(x.refunded)}</div>` : ""}`]], [0, 1, 2]) : ""}
${r.refunds_list ? table("Refunds", r.refunds_list, [["Time", (x) => `${esc(x.time)}<div style="font-size:11px;color:#64748B">${esc(x.number)}</div>`], ["Details", (x) => `${esc(x.items ?? "")}<div style="font-size:11px;color:#64748B">${esc([x.sale_number && `sale ${x.sale_number}`, x.reason, x.by_name].filter(Boolean).join(" · "))}</div>`], ["Amount", (x) => m(x.total)]], [0, 1]) : ""}
${r.expenses_list ? table("Expenses", r.expenses_list, [["Expense", (x) => `${esc(x.category ?? "")}<div style="font-size:11px;color:#64748B">${esc([x.number, x.payee, x.description].filter(Boolean).join(" · "))}</div>`], ["Amount", (x) => m(x.amount)]]) : ""}
${r.goods_received ? table("Goods received", r.goods_received, [["Receipt", (x) => esc(x.number)], ["Supplier", (x) => esc(x.supplier ?? "")], ["Invoice", (x) => esc(x.invoice ?? "")], ["Items", (x) => n(x.lines)]], [0, 1, 2]) : ""}
${(r.cash_sessions ?? []).length ? table("Cash sessions closed", r.cash_sessions, [["Session", (x) => `${esc(x.session_number)} · ${esc(x.cashier)}`], ["Variance", (x) => `<span style="color:${Number(x.variance) === 0 ? "#16845B" : "#C44545"}">${m(x.variance)}</span>`]]) : ""}
${(r.low_stock_list ?? []).length ? table("Low stock", r.low_stock_list, [["Product", (x) => esc(x.name)], ["On hand", (x) => `${n(x.on_hand)} ${esc(x.unit ?? "")}`], ["Reorder level", (x) => n(x.reorder_level)]]) : ""}
${(r.expiring_list ?? []).length ? table("Expiring within 30 days", r.expiring_list, batchCols, [0, 1, 2]) : ""}
${(r.expired_list ?? []).length ? table("Expired, still in stock", r.expired_list, batchCols, [0, 1, 2]) : ""}
${appUrl ? `<p style="margin-top:18px"><a href="${esc(appUrl)}/dashboard" style="display:inline-block;background:#1B6B4F;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600;font-size:14px">Open PharmAxis</a></p>` : ""}
</td></tr>
<tr><td style="padding:14px 22px;font-size:11px;color:#64748B">Times use ${esc(r.organisation.timezone)}. Figures come from recorded transactions at ${esc(new Date(r.generated_at).toISOString().slice(0, 16).replace("T", " "))} UTC. Change recipients or business hours in Settings → Daily report.</td></tr>
</table></td></tr></table></body></html>`;
  const text = [
    `${r.organisation.name} — daily report for ${day}${asked ? ` (so far, as of ${asked})` : ""}`,
    `Sales: ${m(r.sales.total)} (${r.sales.count})`, `Gross profit: ${m(gp)}`, `Refunds: ${m(r.refunds.total)} (${r.refunds.count})`, `Expenses: ${m(r.expenses)}`,
    ...attention.map((a) => `! ${a}`),
    "", "Products sold:", ...products.map((p) => `- ${p.name}: ${n(p.qty)}${p.unit ? ` ${p.unit}` : ""} · ${m(p.revenue)}`),
    ...(r.sales_list ? ["", "All sales:", ...r.sales_list.map((s: any) => `- ${s.time} ${s.number}: ${s.items ?? ""} · ${s.paid_by ?? ""} · ${m(s.total)}`)] : []),
  ].join("\n");
  return { subject, html, text };
}

type Run = { id: string; recipients: string[]; payload: Report; attempts: number };

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const key = Deno.env.get("RESEND_API_KEY");
  // Default sender: pharmaxis.shop is a verified Resend domain (DKIM + SPF records in Hostinger DNS).
  const from = Deno.env.get("REPORT_FROM_EMAIL") ?? "PharmAxis Reports <reports@pharmaxis.shop>";
  const appUrl = Deno.env.get("APP_URL") ?? "https://app.pharmaxis.shop";

  const send = async (run: Run): Promise<string> => {
    if (!key || !from) {
      await db.rpc("complete_daily_report_run", { p_id: run.id, p_status: "skipped_no_provider", p_error: "No email provider configured" });
      return "skipped_no_provider";
    }
    const mail = renderReport(run.payload, appUrl);
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": `daily-report-${run.id}-${run.attempts}` },
      body: JSON.stringify({ from, to: run.recipients, subject: mail.subject, html: mail.html, text: mail.text }),
    });
    const ok = res.ok;
    const detail = ok ? null : `${res.status} ${(await res.text()).slice(0, 300)}`;
    await db.rpc("complete_daily_report_run", { p_id: run.id, p_status: ok ? "sent" : "failed", p_error: detail });
    return ok ? "sent" : `failed: ${detail}`;
  };

  // "Send report now" from the app: the caller's own token; the database checks the permission.
  const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
  if (typeof body?.send_now === "string") {
    const auth = req.headers.get("Authorization") ?? "";
    const asUser = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false }, global: { headers: { Authorization: auth } } });
    const { data: id, error: reqErr } = await asUser.rpc("request_daily_report_now", { p_org: body.send_now });
    if (reqErr) return Response.json({ error: reqErr.message }, { status: 400, headers: cors });
    const { data: claimed } = await db.rpc("claim_daily_report_run", { p_id: id });
    const run = (claimed ?? [])[0] as Run | undefined;
    if (!run) return Response.json({ id, status: "queued" }, { headers: cors });
    const status = await send(run);
    return Response.json({ id, status, recipients: run.recipients }, { status: status.startsWith("failed") ? 502 : 200, headers: cors });
  }

  const presented = req.headers.get("x-cron-secret") ?? "";
  const envSecret = Deno.env.get("CRON_SECRET");
  const authorised = (envSecret && presented === envSecret) || (presented.length >= 32 && (await db.rpc("verify_report_scheduler_token", { p_token: presented })).data === true);
  if (!authorised) {
    return new Response("Forbidden", { status: 403 });
  }
  const { data: runs, error } = await db.rpc("claim_due_daily_reports");
  if (error) return Response.json({ error: error.message }, { status: 500 });
  const results: { id: string; status: string }[] = [];
  for (const run of (runs ?? []) as Run[]) results.push({ id: run.id, status: await send(run) });
  return Response.json({ processed: results.length, results });
});
