import "server-only";
import type { Permission } from "@pharmaxis/core";
import type { AppContext } from "./session";
import { branchScope } from "./session";
import { getServerSupabase } from "./supabase/server";
import { dayRange, today } from "./format";

export type ColType = "text" | "money" | "number" | "date" | "datetime" | "percent";
export interface ReportColumn { key: string; label: string; type?: ColType }
export interface ReportResult { columns: ReportColumn[]; rows: Record<string, unknown>[]; totals?: Record<string, number>; note?: string }
export interface ReportParams { from: string; to: string; days?: number }
export interface ReportDef {
  slug: string;
  title: string;
  category: "Sales" | "Inventory" | "Purchasing" | "Finance" | "Staff" | "Compliance";
  description: string;
  permission: Permission[];
  period: boolean;
  method: string;
  load: (ctx: AppContext, p: ReportParams) => Promise<ReportResult>;
}

const br = (ctx: AppContext) => (ctx.branch?.id ?? null) as string;
const sumCols = (rows: Record<string, unknown>[], keys: string[]) => Object.fromEntries(keys.map((k) => [k, rows.reduce((s, r) => s + Number(r[k] ?? 0), 0)]));

async function salesGrouped(ctx: AppContext, p: ReportParams, group: string): Promise<ReportResult> {
  const sb = await getServerSupabase();
  const { data, error } = await sb.rpc("report_sales", { p_org: ctx.org.id, p_branch: br(ctx), p_from: p.from, p_to: p.to, p_group: group });
  if (error) throw new Error(error.message);
  const costs = ctx.canAnywhere("inventory.view_costs");
  const rows = (data ?? []).map((r) => ({ ...r, margin: costs && r.net_sales ? (Number(r.gross_profit) / (Number(r.net_sales) - Number(r.tax) - Number(r.refunds))) * 100 : null }));
  const columns: ReportColumn[] = [
    { key: "group_label", label: { day: "Date", month: "Month", cashier: "Cashier", product: "Product", category: "Category", branch: "Branch", payment_method: "Payment method" }[group] ?? "Group" },
    ...(group === "payment_method" ? [{ key: "transactions", label: "Receipts", type: "number" as const }] : [{ key: "items", label: "Products sold", type: "number" as const }]),
    ...(group === "payment_method" ? [] : [...(group === "product" ? [{ key: "quantity", label: "Smallest units", type: "number" as const }] : []), { key: "gross_sales", label: "Gross sales", type: "money" as const }, { key: "discounts", label: "Discounts", type: "money" as const }, { key: "tax", label: "Tax", type: "money" as const }]),
    { key: "net_sales", label: group === "payment_method" ? "Amount collected" : "Sales (incl. tax)", type: "money" },
    ...(group === "payment_method" ? [] : [{ key: "refunds", label: "Refunds", type: "money" as const }]),
    ...(costs && group !== "payment_method" ? [{ key: "cost", label: "Cost of goods", type: "money" as const }, { key: "gross_profit", label: "Gross profit", type: "money" as const }, { key: "margin", label: "Margin", type: "percent" as const }] : []),
  ];
  return { columns, rows, totals: sumCols(rows, ["transactions", "items", "quantity", "gross_sales", "discounts", "tax", "net_sales", "refunds", "cost", "gross_profit"]) };
}

const SALES_METHOD = "Sales are grouped by business date in the organisation's timezone. Gross profit = sales excluding tax, less refunds (excluding tax), less the actual cost of the specific batches allocated (FEFO) net of returned cost.";

export const REPORTS: ReportDef[] = [
  { slug: "sales-daily", title: "Daily sales", category: "Sales", description: "Sales, discounts, refunds and margin per day.", permission: ["reports.view", "sales.view"], period: true, method: SALES_METHOD, load: (c, p) => salesGrouped(c, p, "day") },
  { slug: "sales-monthly", title: "Monthly sales", category: "Sales", description: "Sales and margin per calendar month.", permission: ["reports.view", "sales.view"], period: true, method: SALES_METHOD, load: (c, p) => salesGrouped(c, p, "month") },
  { slug: "sales-product", title: "Sales by product", category: "Sales", description: "Units, revenue and margin for each product.", permission: ["reports.view", "sales.view"], period: true, method: SALES_METHOD, load: (c, p) => salesGrouped(c, p, "product") },
  { slug: "sales-category", title: "Sales by category", category: "Sales", description: "Revenue and margin by product category.", permission: ["reports.view", "sales.view"], period: true, method: SALES_METHOD, load: (c, p) => salesGrouped(c, p, "category") },
  { slug: "sales-cashier", title: "Sales by cashier", category: "Sales", description: "Products sold and revenue per cashier.", permission: ["reports.view", "sales.view"], period: true, method: SALES_METHOD, load: (c, p) => salesGrouped(c, p, "cashier") },
  { slug: "sales-branch", title: "Sales by branch", category: "Sales", description: "Branch comparison for the period.", permission: ["reports.view", "sales.view"], period: true, method: SALES_METHOD, load: (c, p) => salesGrouped(c, p, "branch") },
  { slug: "payment-methods", title: "Payment methods", category: "Sales", description: "Amounts collected by payment method (manually recorded).", permission: ["reports.view", "sales.view"], period: true, method: "Payments recorded on sales in the period. Mobile money and card payments are recorded by staff and are not provider-verified.", load: (c, p) => salesGrouped(c, p, "payment_method") },
  {
    slug: "refunds", title: "Refunds and reversals", category: "Sales", description: "Every refund and reversal with reason and staff member.", permission: ["reports.view", "sales.view"], period: true,
    method: "Refunds recorded in the period (by refund date).",
    load: async (ctx, p) => {
      const sb = await getServerSupabase();
      const [s, e] = dayRange(p.from, p.to, ctx.org.timezone);
      const { data } = await sb.from("refunds").select("refund_number, kind, reason, total, created_at, sales(sale_number), creator:created_by(full_name), payment_methods(name)").eq("org_id", ctx.org.id).in("branch_id", branchScope(ctx)).gte("created_at", s).lt("created_at", e).order("created_at");
      const rows = (data ?? []).map((r) => ({ number: r.refund_number, kind: r.kind, sale: (r.sales as unknown as { sale_number: string }).sale_number, at: r.created_at, by: (r.creator as unknown as { full_name: string } | null)?.full_name, method: (r.payment_methods as unknown as { name: string }).name, reason: r.reason, total: r.total }));
      return { columns: [{ key: "number", label: "Refund" }, { key: "kind", label: "Type" }, { key: "sale", label: "Sale" }, { key: "at", label: "When", type: "datetime" }, { key: "by", label: "By" }, { key: "method", label: "Paid by" }, { key: "reason", label: "Reason" }, { key: "total", label: "Amount", type: "money" }], rows, totals: sumCols(rows, ["total"]) };
    },
  },
  {
    slug: "valuation", title: "Stock valuation", category: "Inventory", description: "Quantity and value at cost per product and branch.", permission: ["inventory.view_costs"], period: false,
    method: "Value = quantity on hand × the unit cost of each batch (specific identification). Includes restricted and expired batches, shown separately. Retail value uses current base-unit selling price for sellable stock only.",
    load: async (ctx) => {
      const sb = await getServerSupabase();
      const { data, error } = await sb.rpc("report_inventory_valuation", { p_org: ctx.org.id, p_branch: br(ctx) });
      if (error) throw new Error(error.message);
      const rows = data ?? [];
      return { columns: [{ key: "branch_name", label: "Branch" }, { key: "sku", label: "Code" }, { key: "product_name", label: "Product" }, { key: "category", label: "Category" }, { key: "qty_sellable", label: "Sellable", type: "number" }, { key: "qty_restricted", label: "Restricted", type: "number" }, { key: "qty_expired", label: "Expired", type: "number" }, { key: "stock_value", label: "Value at cost", type: "money" }, { key: "retail_value", label: "Retail value", type: "money" }], rows, totals: sumCols(rows, ["qty_sellable", "qty_restricted", "qty_expired", "stock_value", "retail_value"]) };
    },
  },
  {
    slug: "low-stock", title: "Low stock and reorder", category: "Inventory", description: "Products at or below reorder level with days of cover.", permission: ["inventory.view"], period: false,
    method: "Sellable stock compared with each product's reorder level. Average daily sales use the last 30 days.",
    load: async (ctx) => {
      const sb = await getServerSupabase();
      const { data, error } = await sb.rpc("report_low_stock", { p_org: ctx.org.id, p_branch: br(ctx) });
      if (error) throw new Error(error.message);
      return { columns: [{ key: "branch_name", label: "Branch" }, { key: "sku", label: "Code" }, { key: "product_name", label: "Product" }, { key: "qty_sellable", label: "Sellable", type: "number" }, { key: "reorder_level", label: "Reorder level", type: "number" }, { key: "reorder_quantity", label: "Reorder qty", type: "number" }, { key: "avg_daily_sales", label: "Avg daily sales", type: "number" }, { key: "days_of_cover", label: "Days of cover", type: "number" }], rows: data ?? [] };
    },
  },
  {
    slug: "expiring", title: "Expiring stock", category: "Inventory", description: "Batches expiring within the chosen number of days.", permission: ["inventory.view"], period: false,
    method: "Batches with stock on hand whose expiry date falls on or before today plus the window. Negative days = already expired.",
    load: async (ctx, p) => {
      const sb = await getServerSupabase();
      const { data, error } = await sb.rpc("report_expiry", { p_org: ctx.org.id, p_branch: br(ctx), p_days: p.days ?? 90 });
      if (error) throw new Error(error.message);
      const rows = data ?? [];
      return { columns: [{ key: "branch_name", label: "Branch" }, { key: "product_name", label: "Product" }, { key: "batch_number", label: "Batch" }, { key: "expiry_date", label: "Expiry", type: "date" }, { key: "days_to_expiry", label: "Days", type: "number" }, { key: "status", label: "Status" }, { key: "qty_on_hand", label: "On hand", type: "number" }, ...(ctx.canAnywhere("inventory.view_costs") ? [{ key: "stock_value", label: "Value at cost", type: "money" as const }] : [])], rows, totals: sumCols(rows, ["qty_on_hand", "stock_value"]) };
    },
  },
  {
    slug: "stocktake-variance", title: "Stocktake variances", category: "Inventory", description: "Counted vs expected for posted stocktakes.", permission: ["inventory.view"], period: true,
    method: "Lines of stocktakes approved in the period where counted quantity differs from the expected quantity captured at the start of the count.",
    load: async (ctx, p) => {
      const sb = await getServerSupabase();
      const [s, e] = dayRange(p.from, p.to, ctx.org.timezone);
      const { data } = await sb.from("stocktake_lines").select("expected_qty, counted_qty, products(name), batches(batch_number), stocktakes!inner(stocktake_number, approved_at, org_id, branch_id, status)").eq("stocktakes.org_id", ctx.org.id).eq("stocktakes.status", "posted").in("stocktakes.branch_id", branchScope(ctx)).gte("stocktakes.approved_at", s).lt("stocktakes.approved_at", e);
      const rows = (data ?? []).filter((l) => l.counted_qty !== l.expected_qty).map((l) => ({ stocktake: (l.stocktakes as unknown as { stocktake_number: string }).stocktake_number, product: (l.products as unknown as { name: string }).name, batch: (l.batches as unknown as { batch_number: string }).batch_number, expected: l.expected_qty, counted: l.counted_qty, variance: (l.counted_qty ?? 0) - l.expected_qty }));
      return { columns: [{ key: "stocktake", label: "Stocktake" }, { key: "product", label: "Product" }, { key: "batch", label: "Batch" }, { key: "expected", label: "Expected", type: "number" }, { key: "counted", label: "Counted", type: "number" }, { key: "variance", label: "Variance", type: "number" }], rows, totals: sumCols(rows, ["variance"]) };
    },
  },
  {
    slug: "purchases", title: "Goods received", category: "Purchasing", description: "Posted goods receipts and their value.", permission: ["purchasing.view"], period: true,
    method: "Goods receipts posted with a received date in the period. Value = quantity received × unit cost (free goods at zero).",
    load: async (ctx, p) => {
      const sb = await getServerSupabase();
      const { data } = await sb.from("goods_receipts").select("grn_number, received_date, supplier_invoice_number, total_cost, suppliers(name), purchase_orders(po_number)").eq("org_id", ctx.org.id).in("branch_id", branchScope(ctx)).eq("status", "posted").gte("received_date", p.from).lte("received_date", p.to).order("received_date");
      const rows = (data ?? []).map((g) => ({ grn: g.grn_number, date: g.received_date, supplier: (g.suppliers as unknown as { name: string }).name, po: (g.purchase_orders as unknown as { po_number: string } | null)?.po_number ?? "Direct", invoice: g.supplier_invoice_number, value: g.total_cost }));
      return { columns: [{ key: "grn", label: "GRN" }, { key: "date", label: "Received", type: "date" }, { key: "supplier", label: "Supplier" }, { key: "po", label: "PO" }, { key: "invoice", label: "Supplier invoice" }, { key: "value", label: "Value", type: "money" }], rows, totals: sumCols(rows, ["value"]) };
    },
  },
  {
    slug: "supplier-balances", title: "Supplier balances", category: "Purchasing", description: "Invoiced, paid, returned and outstanding per supplier.", permission: ["purchasing.view", "finance.view"], period: false,
    method: "Balance = supplier invoices created on goods receipt − payments − returns credited. All time, current position.",
    load: async (ctx) => {
      const sb = await getServerSupabase();
      const { data } = await sb.from("v_supplier_balances").select("name, total_invoiced, total_paid, total_returned, balance_due, oldest_due_date").eq("org_id", ctx.org.id).order("balance_due", { ascending: false });
      const rows = data ?? [];
      return { columns: [{ key: "name", label: "Supplier" }, { key: "total_invoiced", label: "Invoiced", type: "money" }, { key: "total_paid", label: "Paid", type: "money" }, { key: "total_returned", label: "Returns", type: "money" }, { key: "balance_due", label: "Balance due", type: "money" }, { key: "oldest_due_date", label: "Oldest due", type: "date" }], rows, totals: sumCols(rows, ["total_invoiced", "total_paid", "total_returned", "balance_due"]) };
    },
  },
  {
    slug: "outstanding-orders", title: "Outstanding purchase orders", category: "Purchasing", description: "Approved orders not yet fully received.", permission: ["purchasing.view"], period: false,
    method: "Purchase orders with status approved or partially received; outstanding = ordered − received per line.",
    load: async (ctx) => {
      const sb = await getServerSupabase();
      const { data } = await sb.from("purchase_order_lines").select("qty_ordered, qty_received, unit_cost_estimate, products(name), purchase_orders!inner(po_number, expected_date, status, org_id, branch_id, suppliers(name))").eq("purchase_orders.org_id", ctx.org.id).in("purchase_orders.status", ["approved", "partially_received"]).in("purchase_orders.branch_id", branchScope(ctx));
      const rows = (data ?? []).filter((l) => l.qty_received < l.qty_ordered).map((l) => { const po = l.purchase_orders as unknown as { po_number: string; expected_date: string | null; suppliers: { name: string } }; return { po: po.po_number, supplier: po.suppliers.name, expected: po.expected_date, product: (l.products as unknown as { name: string }).name, ordered: l.qty_ordered, received: l.qty_received, outstanding: l.qty_ordered - l.qty_received, value: (l.qty_ordered - l.qty_received) * Number(l.unit_cost_estimate) }; });
      return { columns: [{ key: "po", label: "PO" }, { key: "supplier", label: "Supplier" }, { key: "expected", label: "Expected", type: "date" }, { key: "product", label: "Product" }, { key: "ordered", label: "Ordered", type: "number" }, { key: "received", label: "Received", type: "number" }, { key: "outstanding", label: "Outstanding", type: "number" }, { key: "value", label: "Est. value", type: "money" }], rows, totals: sumCols(rows, ["outstanding", "value"]) };
    },
  },
  {
    slug: "profit", title: "Profit and loss", category: "Finance", description: "Revenue, cost of sales and expenses from the journal.", permission: ["finance.view"], period: true,
    method: "Sums of journal lines on revenue and expense accounts for entries dated in the period. Revenue excludes tax collected. COGS is the actual batch cost of goods sold.",
    load: async (ctx, p) => {
      const sb = await getServerSupabase();
      const { data, error } = await sb.rpc("report_profit_and_loss", { p_org: ctx.org.id, p_branch: br(ctx), p_from: p.from, p_to: p.to });
      if (error) throw new Error(error.message);
      const label: Record<string, string> = { "1_revenue": "Revenue", "2_cost_of_sales": "Cost of sales", "3_expenses": "Expenses" };
      const rows = (data ?? []).map((r) => ({ section: label[r.section] ?? r.section, account: `${r.account_code} · ${r.account_name}`, amount: r.amount }));
      const rev = rows.filter((r) => r.section === "Revenue").reduce((s, r) => s + Number(r.amount), 0);
      const exp = rows.filter((r) => r.section !== "Revenue").reduce((s, r) => s + Number(r.amount), 0);
      return { columns: [{ key: "section", label: "Section" }, { key: "account", label: "Account" }, { key: "amount", label: "Amount", type: "money" }], rows, totals: { amount: rev - exp }, note: `Net result (revenue − cost of sales − expenses): ${rev - exp}` };
    },
  },
  {
    slug: "trial-balance", title: "Trial balance", category: "Finance", description: "Debits, credits and balances for every account.", permission: ["finance.view"], period: false,
    method: "All journal lines dated on or before today. Total debits must equal total credits.",
    load: async (ctx) => {
      const sb = await getServerSupabase();
      const { data, error } = await sb.rpc("report_trial_balance", { p_org: ctx.org.id, p_as_of: today(ctx.org.timezone) });
      if (error) throw new Error(error.message);
      const rows = data ?? [];
      return { columns: [{ key: "account_code", label: "Code" }, { key: "account_name", label: "Account" }, { key: "account_type", label: "Type" }, { key: "debit", label: "Debits", type: "money" }, { key: "credit", label: "Credits", type: "money" }, { key: "balance", label: "Balance", type: "money" }], rows, totals: sumCols(rows, ["debit", "credit"]) };
    },
  },
  {
    slug: "expenses", title: "Expenses by category", category: "Finance", description: "Posted expenses grouped by category.", permission: ["finance.view"], period: true,
    method: "Expenses with status posted and an expense date in the period.",
    load: async (ctx, p) => {
      const sb = await getServerSupabase();
      const { data } = await sb.from("expenses").select("amount, accounts(code, name)").eq("org_id", ctx.org.id).in("branch_id", branchScope(ctx)).eq("status", "posted").gte("expense_date", p.from).lte("expense_date", p.to);
      const m = new Map<string, { category: string; count: number; amount: number }>();
      for (const e of data ?? []) { const a = e.accounts as unknown as { code: string; name: string }; const k = `${a.code} · ${a.name}`; const cur = m.get(k) ?? { category: k, count: 0, amount: 0 }; cur.count++; cur.amount += Number(e.amount); m.set(k, cur); }
      const rows = [...m.values()].sort((a, b) => b.amount - a.amount);
      return { columns: [{ key: "category", label: "Category" }, { key: "count", label: "Entries", type: "number" }, { key: "amount", label: "Amount", type: "money" }], rows, totals: sumCols(rows, ["count", "amount"]) };
    },
  },
  {
    slug: "cash-sessions", title: "Cash session variances", category: "Finance", description: "Expected vs counted cash per closed session.", permission: ["cash.view_all_sessions", "finance.view"], period: true,
    method: "Expected = opening float + cash payments − cash refunds ± cash movements. Variance = counted − expected.",
    load: async (ctx, p) => {
      const sb = await getServerSupabase();
      const [s, e] = dayRange(p.from, p.to, ctx.org.timezone);
      const { data } = await sb.from("cash_sessions").select("session_number, closed_at, opening_float, expected_cash, counted_cash, variance, opener:opened_by(full_name)").eq("org_id", ctx.org.id).in("branch_id", branchScope(ctx)).eq("status", "closed").gte("closed_at", s).lt("closed_at", e).order("closed_at");
      const rows = (data ?? []).map((r) => ({ session: r.session_number, cashier: (r.opener as unknown as { full_name: string } | null)?.full_name, closed: r.closed_at, float: r.opening_float, expected: r.expected_cash, counted: r.counted_cash, variance: r.variance }));
      return { columns: [{ key: "session", label: "Session" }, { key: "cashier", label: "Cashier" }, { key: "closed", label: "Closed", type: "datetime" }, { key: "float", label: "Float", type: "money" }, { key: "expected", label: "Expected", type: "money" }, { key: "counted", label: "Counted", type: "money" }, { key: "variance", label: "Variance", type: "money" }], rows, totals: sumCols(rows, ["expected", "counted", "variance"]) };
    },
  },
  {
    slug: "staff-activity", title: "Staff activity", category: "Staff", description: "Products sold, refunds, adjustments, approvals and cash variance per staff member.", permission: ["reports.view"], period: true,
    method: "Activity attributed to the signed-in user who performed each action, in the period.",
    load: async (ctx, p) => {
      const sb = await getServerSupabase();
      const { data, error } = await sb.rpc("report_staff_activity", { p_org: ctx.org.id, p_branch: br(ctx), p_from: p.from, p_to: p.to });
      if (error) throw new Error(error.message);
      const rows = data ?? [];
      return { columns: [{ key: "full_name", label: "Staff member" }, { key: "items_sold", label: "Products sold", type: "number" }, { key: "sales_total", label: "Value sold", type: "money" }, { key: "refunds_count", label: "Refunds", type: "number" }, { key: "refunds_total", label: "Refund value", type: "money" }, { key: "adjustments_requested", label: "Adjustments", type: "number" }, { key: "approvals", label: "Approvals", type: "number" }, { key: "cash_variance", label: "Cash variance", type: "money" }], rows, totals: sumCols(rows, ["items_sold", "sales_total", "refunds_count", "refunds_total"]) };
    },
  },
  {
    slug: "adjustments", title: "Inventory adjustments", category: "Staff", description: "Adjustment lines with reasons, requesters and approvers.", permission: ["inventory.view"], period: true,
    method: "Adjustment requests made in the period and their outcome.",
    load: async (ctx, p) => {
      const sb = await getServerSupabase();
      const [s, e] = dayRange(p.from, p.to, ctx.org.timezone);
      const { data } = await sb.from("stock_adjustment_lines").select("qty_change, reason_code, note, batches(batch_number, products(name)), stock_adjustments!inner(adjustment_number, status, requested_at, org_id, branch_id, requester:requested_by(full_name), decider:decided_by(full_name))").eq("stock_adjustments.org_id", ctx.org.id).in("stock_adjustments.branch_id", branchScope(ctx)).gte("stock_adjustments.requested_at", s).lt("stock_adjustments.requested_at", e);
      const rows = (data ?? []).map((l) => { const a = l.stock_adjustments as unknown as { adjustment_number: string; status: string; requested_at: string; requester: { full_name: string } | null; decider: { full_name: string } | null }; const b = l.batches as unknown as { batch_number: string; products: { name: string } }; return { number: a.adjustment_number, at: a.requested_at, product: b.products.name, batch: b.batch_number, change: l.qty_change, reason: l.reason_code, requested_by: a.requester?.full_name, decided_by: a.decider?.full_name, status: a.status }; });
      return { columns: [{ key: "number", label: "Adjustment" }, { key: "at", label: "Requested", type: "datetime" }, { key: "product", label: "Product" }, { key: "batch", label: "Batch" }, { key: "change", label: "Change", type: "number" }, { key: "reason", label: "Reason" }, { key: "requested_by", label: "Requested by" }, { key: "decided_by", label: "Decided by" }, { key: "status", label: "Status" }], rows };
    },
  },
];

export function reportBySlug(slug: string) {
  return REPORTS.find((r) => r.slug === slug);
}
