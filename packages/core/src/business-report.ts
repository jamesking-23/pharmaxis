/**
 * The owner's business report (public.business_report): types, CSV export and a printable HTML
 * document. Shared by the web app, the Android app (PDF via the print dialog) and future emails.
 */
import { formatMoney } from "./money";

type Num = number | string | null;
export interface BusinessReport {
  organisation: { name: string; currency: string; timezone: string };
  branch: { name: string; code: string } | null;
  from: string; to: string; days: number; generated_at: string; includes_costs: boolean;
  sales: { count: Num; items?: Num; offline_items?: Num; gross: Num; discounts: Num; tax: Num; total: Num; average: Num; offline: Num; per_day: Num; customers_named: Num };
  refunds: { count: Num; total: Num };
  net_sales: Num;
  profit: { revenue_ex_tax: Num; cost_of_sales: Num; gross_profit: Num; margin_pct: Num } | null;
  daily: { day: string; count: Num; items?: Num; total: Num }[];
  hourly: { hour: number; count: Num; items?: Num; total: Num }[];
  payments: { name: string; kind: string; amount: Num; count: Num }[];
  top_products: { product_id: string; name: string; qty: Num; revenue: Num; sales: Num; profit: Num; unit: string }[];
  slow_movers: { product_id: string; name: string; qty: Num; unit: string; value: Num }[];
  categories: { name: string; revenue: Num; qty: Num }[];
  staff: { name: string | null; sales: Num; items?: Num; total: Num; discounts: Num; price_overrides: Num; refunds: Num; refunds_total: Num }[];
  branches: { name: string; count: Num; items?: Num; total: Num }[] | null;
  cash: { sessions: { session_number: string; cashier: string | null; opened_at: string; closed_at: string; expected_cash: Num; counted_cash: Num; variance: Num }[]; total_variance: Num; open_now: Num };
  stock: {
    value: Num; products_in_stock: Num; out_of_stock: Num;
    low: { product_id: string; name: string; qty: Num; reorder_level: Num; unit: string }[];
    expiring: { name: string; batch_number: string; expiry_date: string; qty: Num; unit: string }[];
    expired: { name: string; batch_number: string; expiry_date: string; qty: Num; unit: string }[];
  };
  shrinkage: { adjustments_out: Num; disposals: Num; stocktake_losses: Num; value: Num };
  purchasing: { receipts: Num; received_value: Num; open_orders: Num; payables: Num; payables_overdue: Num };
  expenses: Num;
  attention: { pending_approvals: Num; sync_conflicts: Num; discounted_sales: Num; price_overrides: Num };
}

const n = (v: Num) => Number(v ?? 0);
/** Products sold (sum of quantities in the unit sold, migration 0037); older data falls back to the sale count. */
export const productsSold = (x: { items?: Num; count?: Num; sales?: Num }) => n(x.items ?? x.count ?? x.sales ?? 0);

/** Plain-language highlights an owner reads first. */
export function reportHighlights(r: BusinessReport): string[] {
  const m = (v: Num) => formatMoney(n(v), r.organisation.currency);
  const out: string[] = [];
  out.push(`${productsSold(r.sales)} products sold worth ${m(r.sales.total)} (${m(r.sales.per_day)} a day on average).`);
  if (r.profit) out.push(`Gross profit ${m(r.profit.gross_profit)} at a ${n(r.profit.margin_pct)}% margin.`);
  if (r.top_products[0]) out.push(`Best seller: ${r.top_products[0].name} (${m(r.top_products[0].revenue)}).`);
  const peak = [...r.hourly].sort((a, b) => n(b.total) - n(a.total))[0];
  if (peak) out.push(`Busiest hour: ${String(peak.hour).padStart(2, "0")}:00–${String((peak.hour + 1) % 24).padStart(2, "0")}:00.`);
  if (n(r.refunds.count)) out.push(`${n(r.refunds.count)} refund(s) totalling ${m(r.refunds.total)}.`);
  if (n(r.cash.total_variance)) out.push(`Cash variance across closed tills: ${m(r.cash.total_variance)}.`);
  if (r.stock.expired.length) out.push(`${r.stock.expired.length} expired batch(es) still on the shelf — remove and dispose.`);
  if (r.stock.low.length) out.push(`${r.stock.low.length} product(s) at or below their reorder level.`);
  if (n(r.stock.out_of_stock)) out.push(`${n(r.stock.out_of_stock)} product(s) out of stock.`);
  if (n(r.attention.pending_approvals)) out.push(`${n(r.attention.pending_approvals)} approval(s) waiting for you.`);
  return out;
}

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** CSV with one section per block (opens in Excel / Google Sheets). */
export function businessReportCsv(r: BusinessReport): string {
  const rows: (string | number)[][] = [];
  const cell = (v: unknown) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const sec = (title: string, head: string[], body: (string | number | null)[][]) => { rows.push([title]); rows.push(head); body.forEach((b) => rows.push(b.map((x) => x ?? ""))); rows.push([]); };
  sec(`${r.organisation.name}${r.branch ? ` — ${r.branch.name}` : ""} business report ${r.from} to ${r.to}`, ["Measure", "Value"], [
    ["Products sold", productsSold(r.sales)], ["Products sold value", n(r.sales.total)], ["Discounts", n(r.sales.discounts)], ["Refunds", n(r.refunds.total)], ["Net sales", n(r.net_sales)],
    ...(r.profit ? [["Cost of sales", n(r.profit.cost_of_sales)], ["Gross profit", n(r.profit.gross_profit)], ["Margin %", n(r.profit.margin_pct)]] as (string | number)[][] : []),
    ["Expenses", n(r.expenses)], ["Stock value", n(r.stock.value)],
  ]);
  sec("Products sold by day", ["Day", "Products sold", "Total"], r.daily.map((d) => [d.day, productsSold(d), n(d.total)]));
  sec("Payments", ["Method", "Count", "Amount"], r.payments.map((p) => [p.name, n(p.count), n(p.amount)]));
  sec("Top products", ["Product", "Qty", "Unit", "Revenue", "Profit"], r.top_products.map((p) => [p.name, n(p.qty), p.unit, n(p.revenue), p.profit == null ? "" : n(p.profit)]));
  sec("Not selling (in stock, no sales)", ["Product", "Qty", "Unit"], r.slow_movers.map((p) => [p.name, n(p.qty), p.unit]));
  sec("Staff", ["Name", "Products sold", "Total", "Discounts", "Price overrides", "Refunds"], r.staff.map((s) => [s.name ?? "", productsSold(s), n(s.total), n(s.discounts), n(s.price_overrides), n(s.refunds)]));
  sec("Cash tills", ["Session", "Cashier", "Expected", "Counted", "Variance"], r.cash.sessions.map((c) => [c.session_number, c.cashier ?? "", n(c.expected_cash), n(c.counted_cash), n(c.variance)]));
  sec("Low stock", ["Product", "On hand", "Reorder level", "Unit"], r.stock.low.map((p) => [p.name, n(p.qty), n(p.reorder_level), p.unit]));
  sec("Expiring (60 days)", ["Product", "Batch", "Expiry", "Qty"], r.stock.expiring.map((b) => [b.name, b.batch_number, b.expiry_date, n(b.qty)]));
  sec("Expired on shelf", ["Product", "Batch", "Expiry", "Qty"], r.stock.expired.map((b) => [b.name, b.batch_number, b.expiry_date, n(b.qty)]));
  return rows.map((row) => row.map(cell).join(",")).join("\n");
}

/** Self-contained printable HTML (A4), used for PDF export on Android and printing on the web. */
export function businessReportHtml(r: BusinessReport): string {
  const m = (v: Num) => esc(formatMoney(n(v), r.organisation.currency));
  const table = (head: string[], body: (string | number)[][], right: number[] = []) => body.length === 0
    ? `<p class="muted">None</p>`
    : `<table><thead><tr>${head.map((h, i) => `<th${right.includes(i) ? ' class="r"' : ""}>${esc(h)}</th>`).join("")}</tr></thead><tbody>${body.map((row) => `<tr>${row.map((c, i) => `<td${right.includes(i) ? ' class="r"' : ""}>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const kpi = (label: string, value: string, sub = "") => `<div class="kpi"><span>${esc(label)}</span><b>${value}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</div>`;
  const maxDay = Math.max(1, ...r.daily.map((d) => n(d.total)));
  const bars = r.daily.map((d) => `<i style="height:${Math.max(2, Math.round((n(d.total) / maxDay) * 60))}px" title="${esc(d.day)}"></i>`).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(r.organisation.name)} report ${esc(r.from)} – ${esc(r.to)}</title>
<style>
@page{size:A4;margin:14mm}body{font-family:Inter,Roboto,Arial,sans-serif;color:#191C1A;font-size:11.5px;margin:0}
h1{font-size:22px;margin:0}h2{font-size:14px;margin:22px 0 8px;color:#0C3F2D;border-bottom:2px solid #C8ECD9;padding-bottom:4px}
.muted{color:#5D6560}.head{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #1B6B4F;padding-bottom:10px}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:12px}.kpi{background:#EEF3EF;border-radius:10px;padding:10px}
.kpi span{display:block;color:#5D6560;font-size:10.5px}.kpi b{display:block;font-size:16px;margin-top:2px}.kpi small{color:#5D6560}
ul.hl{background:#E3F4EA;border-radius:10px;padding:10px 10px 10px 26px;margin:14px 0}ul.hl li{margin:3px 0}
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:5px 6px;border-bottom:1px solid #DFE5E0}th{font-size:10.5px;color:#5D6560;text-transform:uppercase;letter-spacing:.04em}
.r{text-align:right}.bars{display:flex;align-items:flex-end;gap:2px;height:64px;margin-top:8px}.bars i{flex:1;background:#1B6B4F;border-radius:2px 2px 0 0;opacity:.85}
.two{display:grid;grid-template-columns:1fr 1fr;gap:16px}.warn{color:#A15C00}.bad{color:#BA1A1A}
</style></head><body>
<div class="head"><div><h1>${esc(r.organisation.name)}</h1><div class="muted">${r.branch ? esc(r.branch.name) : "All branches"} · Business report</div></div>
<div class="muted" style="text-align:right">${esc(r.from)} to ${esc(r.to)} (${r.days} day${r.days === 1 ? "" : "s"})<br>Generated ${esc(new Date(r.generated_at).toLocaleString("en-GB", { timeZone: r.organisation.timezone }))}</div></div>
<ul class="hl">${reportHighlights(r).map((h) => `<li>${esc(h)}</li>`).join("")}</ul>
<div class="kpis">
${kpi("Products sold", String(productsSold(r.sales)), `worth ${formatMoney(n(r.sales.total), r.organisation.currency)}`)}${kpi("Net after refunds", m(r.net_sales), `${n(r.refunds.count)} refunds`)}
${r.profit ? kpi("Gross profit", m(r.profit.gross_profit), `${n(r.profit.margin_pct)}% margin`) : kpi("Refunds", m(r.refunds.total), `${n(r.refunds.count)} refund(s)`)}
${kpi("Stock value", r.stock.value == null ? "—" : m(r.stock.value), `${n(r.stock.products_in_stock)} products in stock`)}
${kpi("Discounts", m(r.sales.discounts), `on ${n(r.attention.discounted_sales)} receipt(s)`)}${kpi("Cash variance", m(r.cash.total_variance), `${n(r.cash.open_now)} till(s) open now`)}
${kpi("Expenses", r.expenses == null ? "—" : m(r.expenses))}${kpi("Supplier payables", r.purchasing.payables == null ? "—" : m(r.purchasing.payables), r.purchasing.payables_overdue ? `${formatMoney(n(r.purchasing.payables_overdue), r.organisation.currency)} overdue` : "")}
</div>
<h2>Products sold by day (value)</h2><div class="bars">${bars}</div>
<div class="two"><div><h2>Payments</h2>${table(["Method", "Count", "Amount"], r.payments.map((p) => [esc(p.name), n(p.count), m(p.amount)]), [1, 2])}</div>
<div><h2>Busiest hours</h2>${table(["Hour", "Products sold", "Total"], [...r.hourly].sort((a, b) => n(b.total) - n(a.total)).slice(0, 6).map((h) => [`${String(h.hour).padStart(2, "0")}:00`, productsSold(h), m(h.total)]), [1, 2])}</div></div>
<h2>Top products</h2>${table(["Product", "Qty sold", "Revenue", ...(r.includes_costs ? ["Profit"] : [])], r.top_products.map((p) => [esc(p.name), `${n(p.qty)} ${esc(p.unit)}`, m(p.revenue), ...(r.includes_costs ? [m(p.profit)] : [])]), [1, 2, 3])}
<h2>In stock but not selling</h2>${table(["Product", "On hand", ...(r.includes_costs ? ["Value"] : [])], r.slow_movers.map((p) => [esc(p.name), `${n(p.qty)} ${esc(p.unit)}`, ...(r.includes_costs ? [m(p.value)] : [])]), [1, 2])}
<h2>Staff</h2>${table(["Name", "Products sold", "Total", "Discounts", "Price overrides", "Refunds"], r.staff.map((s) => [esc(s.name ?? "—"), productsSold(s), m(s.total), m(s.discounts), n(s.price_overrides), `${n(s.refunds)} (${formatMoney(n(s.refunds_total), r.organisation.currency)})`]), [1, 2, 3, 4, 5])}
${r.branches ? `<h2>Branches</h2>${table(["Branch", "Products sold", "Total"], r.branches.map((b) => [esc(b.name), productsSold(b), m(b.total)]), [1, 2])}` : ""}
<h2>Cash tills closed</h2>${table(["Session", "Cashier", "Expected", "Counted", "Variance"], r.cash.sessions.map((c) => [esc(c.session_number), esc(c.cashier ?? "—"), m(c.expected_cash), m(c.counted_cash), `<span class="${n(c.variance) ? "bad" : ""}">${m(c.variance)}</span>`]), [2, 3, 4])}
<div class="two"><div><h2>Low stock</h2>${table(["Product", "On hand", "Reorder at"], r.stock.low.map((p) => [esc(p.name), `<span class="warn">${n(p.qty)} ${esc(p.unit)}</span>`, n(p.reorder_level)]), [1, 2])}</div>
<div><h2>Expiring within 60 days</h2>${table(["Product", "Batch", "Expiry", "Qty"], r.stock.expiring.map((b) => [esc(b.name), esc(b.batch_number), esc(b.expiry_date), n(b.qty)]), [3])}</div></div>
${r.stock.expired.length ? `<h2 class="bad">Expired stock still on the shelf</h2>${table(["Product", "Batch", "Expired", "Qty"], r.stock.expired.map((b) => [esc(b.name), esc(b.batch_number), esc(b.expiry_date), n(b.qty)]), [3])}` : ""}
<div class="two"><div><h2>Losses</h2>${table(["Type", "Units"], [["Adjustments out", n(r.shrinkage.adjustments_out)], ["Disposals", n(r.shrinkage.disposals)], ["Stocktake losses", n(r.shrinkage.stocktake_losses)], ...(r.shrinkage.value == null ? [] : [["Value lost", m(r.shrinkage.value)]])] as (string | number)[][], [1])}</div>
<div><h2>Purchasing</h2>${table(["Measure", "Value"], [["Deliveries received", n(r.purchasing.receipts)], ...(r.purchasing.received_value == null ? [] : [["Value received", m(r.purchasing.received_value)]]), ["Open purchase orders", n(r.purchasing.open_orders)]] as (string | number)[][], [1])}</div></div>
<p class="muted" style="margin-top:18px">PharmAxis · figures from recorded transactions. ${r.includes_costs ? "" : "Costs and profit are hidden for your role."}</p>
</body></html>`;
}

/** Account codes counted as losses rather than running costs: stock adjustments and shrinkage, write-offs and disposals, cash short. */
export const LOSS_ACCOUNT_CODES = ["5100", "5200", "5300"] as const;

/**
 * Profit and loss in plain words, from report_profit_and_loss rows:
 * total sold (sales less returns, excluding tax), losses (stock lost or written off, cash short),
 * other expenses, and the profit (sold − cost of the goods sold − losses − expenses; negative is a loss).
 */
export function simpleProfitAndLoss(rows: { section: string; account_code: string; amount: number | string }[]) {
  const sum = (f: (r: (typeof rows)[number]) => boolean) => Math.round(rows.filter(f).reduce((s, r) => s + Number(r.amount ?? 0), 0) * 100) / 100;
  const isLoss = (r: (typeof rows)[number]) => (LOSS_ACCOUNT_CODES as readonly string[]).includes(r.account_code);
  const sold = sum((r) => r.section === "1_revenue");
  const costOfGoods = sum((r) => r.section === "2_cost_of_sales");
  const losses = sum((r) => r.section === "3_expenses" && isLoss(r));
  const expenses = sum((r) => r.section === "3_expenses" && !isLoss(r));
  const profit = Math.round((sold - costOfGoods - losses - expenses) * 100) / 100;
  return { sold, costOfGoods, losses, expenses, profit };
}

/** The plain-words rows shown on the Profit and loss report: losses and expenses only when there are any. */
export function simpleProfitAndLossRows(rows: Parameters<typeof simpleProfitAndLoss>[0]) {
  const p = simpleProfitAndLoss(rows);
  return [
    { item: "Total sold", amount: p.sold },
    ...(p.losses > 0 ? [{ item: "Loss (stock lost, damaged or written off, cash short)", amount: p.losses }] : []),
    ...(p.expenses > 0 ? [{ item: "Expenses", amount: p.expenses }] : []),
    { item: p.profit < 0 ? "Overall loss" : "Total profit", amount: p.profit < 0 ? -p.profit : p.profit },
  ];
}
