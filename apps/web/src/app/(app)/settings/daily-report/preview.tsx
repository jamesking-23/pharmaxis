import { formatMoney } from "@pharmaxis/core";

export interface DailyReport {
  organisation: { name: string; currency: string; timezone: string };
  date: string;
  sales: { count: number; total: number; discounts: number; tax: number; average: number; offline: number };
  refunds: { count: number; total: number };
  gross_profit: { revenue: number; cogs: number };
  payments: { name: string; amount: number; count: number }[];
  branches: { name: string; code: string; count: number; total: number }[];
  top_products: { name: string; qty: number; revenue: number }[];
  cash_sessions: { session_number: string; cashier: string | null; expected_cash: number; counted_cash: number; variance: number }[];
  open_cash_sessions: number;
  low_stock: number;
  expiring_30_days: number;
  expired_in_stock: number;
  pending_approvals: number;
  open_sync_conflicts: number;
  expenses: number;
  // Full detail (migration 0034); missing on reports stored before it.
  products_sold?: { name: string; unit: string | null; qty: number; net_qty: number; revenue: number; discount: number; sales: number }[];
  sales_list?: { number: string; time: string; branch: string; cashier: string | null; customer: string | null; status: string; origin: string; total: number; discount: number; refunded: number; items: string | null; paid_by: string | null }[];
  staff?: { name: string; count: number; total: number }[];
  refunds_list?: { number: string; time: string; sale_number: string | null; reason: string | null; total: number; by_name: string | null; items: string | null }[];
  expenses_list?: { number: string; category: string | null; payee: string | null; description: string | null; amount: number }[];
  goods_received?: { number: string; supplier: string | null; branch: string; invoice: string | null; lines: number }[];
  low_stock_list?: { name: string; unit: string | null; reorder_level: number; on_hand: number }[];
  expiring_list?: { name: string; batch_number: string; expiry_date: string; qty: number; branch: string }[];
  expired_list?: { name: string; batch_number: string; expiry_date: string; qty: number; branch: string }[];
}

type Cell = React.ReactNode;
/** A titled table; the first column (and any listed in `left`) is left-aligned, the rest right-aligned. */
function Table({ title, head, rows, left = [0] }: { title: string; head: string[]; rows: Cell[][]; left?: number[] }) {
  return (
    <div>
      <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{title}{rows.length > 0 && <span className="font-normal normal-case"> ({rows.length})</span>}</h4>
      {rows.length === 0 ? <p className="text-sm text-muted">None</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-line text-xs text-muted">{head.map((h, i) => <th key={h} className={`py-1.5 pr-3 font-medium ${left.includes(i) ? "text-left" : "text-right"}`}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={`py-1.5 pr-3 align-top ${left.includes(j) ? "text-left" : "tabular whitespace-nowrap text-right"}`}>{c}</td>)}</tr>)}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
const Sub = ({ children }: { children: React.ReactNode }) => <span className="block text-xs text-muted">{children}</span>;


export function ReportPreview({ report: r }: { report: DailyReport }) {
  const cur = r.organisation.currency;
  const m = (v: number) => formatMoney(Number(v), cur);
  const gp = Number(r.gross_profit.revenue) - Number(r.gross_profit.cogs);
  const attention = [
    [r.expired_in_stock, "expired batch(es) still in stock"],
    [r.expiring_30_days, "batch(es) expire within 30 days"],
    [r.low_stock, "product(s) at or below reorder level"],
    [r.pending_approvals, "approval(s) waiting"],
    [r.open_sync_conflicts, "offline sync conflict(s)"],
    [r.open_cash_sessions, "cash session(s) still open"],
  ].filter(([n]) => Number(n) > 0) as [number, string][];
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        {[
          ["Sales", m(r.sales.total), `${r.sales.count} transaction(s)`],
          ["Gross profit", m(gp), Number(r.gross_profit.revenue) > 0 ? `${((gp / Number(r.gross_profit.revenue)) * 100).toFixed(1)}% margin` : "—"],
          ["Refunds", m(r.refunds.total), `${r.refunds.count} refund(s)`],
          ["Expenses", m(r.expenses), `${r.sales.offline} offline sale(s)`],
        ].map(([l, v, s]) => (
          <div key={l} className="rounded-lg border border-line p-3">
            <p className="text-xs text-muted">{l}</p>
            <p className="tabular mt-1 text-lg font-semibold">{v}</p>
            <p className="text-xs text-muted">{s}</p>
          </div>
        ))}
      </div>
      {attention.length > 0 && (
        <div className="rounded-lg border border-warning-600/30 bg-warning-50 p-3 text-sm">
          <p className="font-medium">Needs attention</p>
          <ul className="mt-1 list-disc pl-5">{attention.map(([n, t]) => <li key={t}>{n} {t}</li>)}</ul>
        </div>
      )}
      <p className="text-sm text-muted">Average sale {m(r.sales.average)} · Discounts given {m(r.sales.discounts)} · Tax {m(r.sales.tax)} · Offline sales {r.sales.offline}</p>
      <div className="grid gap-4 md:grid-cols-3">
        <Table title="Payments" head={["Method", "Payments", "Amount"]} rows={r.payments.map((p) => [p.name, p.count, m(p.amount)])} />
        <Table title="Branches" head={["Branch", "Sales", "Amount"]} rows={r.branches.map((b) => [b.name, b.count, m(b.total)])} />
        {r.staff && <Table title="Sales by staff" head={["Staff", "Sales", "Amount"]} rows={r.staff.map((x) => [x.name, x.count, m(x.total)])} />}
      </div>
      <Table title="Products sold" head={["Product", "Qty", "Sales", "Revenue"]}
        rows={(r.products_sold ?? r.top_products.map((p) => ({ ...p, unit: null, sales: null }))).map((p) => [p.name, `${p.qty}${p.unit ? ` ${p.unit}` : ""}`, p.sales ?? "", m(p.revenue)])} />
      {r.sales_list && <Table title="All sales" head={["Time", "Items", "Paid by", "Total"]} left={[0, 1, 2]}
        rows={r.sales_list.map((x) => [
          <>{x.time}<Sub>{x.number}{x.origin === "offline" ? " · offline" : ""}</Sub></>,
          <>{x.items}<Sub>{[x.cashier, x.customer, x.branch].filter(Boolean).join(" · ")}</Sub></>,
          x.paid_by ?? "",
          <>{m(x.total)}{Number(x.refunded) > 0 && <Sub>refunded {m(x.refunded)}</Sub>}</>,
        ])} />}
      <div className="grid gap-4 md:grid-cols-2">
        {r.refunds_list && <Table title="Refunds" head={["Time", "Details", "Amount"]} left={[0, 1]}
          rows={r.refunds_list.map((x) => [<>{x.time}<Sub>{x.number}</Sub></>, <>{x.items}<Sub>{[x.sale_number && `sale ${x.sale_number}`, x.reason, x.by_name].filter(Boolean).join(" · ")}</Sub></>, m(x.total)])} />}
        {r.expenses_list && <Table title="Expenses" head={["Expense", "Amount"]}
          rows={r.expenses_list.map((x) => [<>{x.category}<Sub>{[x.number, x.payee, x.description].filter(Boolean).join(" · ")}</Sub></>, m(x.amount)])} />}
        {r.goods_received && <Table title="Goods received" head={["Receipt", "Supplier", "Invoice", "Items"]} left={[0, 1, 2]}
          rows={r.goods_received.map((x) => [x.number, x.supplier ?? "", x.invoice ?? "", x.lines])} />}
        {(r.cash_sessions ?? []).length > 0 && <Table title="Cash sessions closed" head={["Session", "Variance"]} rows={r.cash_sessions.map((c) => [`${c.session_number} · ${c.cashier ?? ""}`, m(c.variance)])} />}
        {(r.low_stock_list ?? []).length > 0 && <Table title="Low stock" head={["Product", "On hand", "Reorder level"]} rows={r.low_stock_list!.map((x) => [x.name, `${x.on_hand} ${x.unit ?? ""}`, x.reorder_level])} />}
      </div>
      {(r.expiring_list ?? []).length > 0 && <Table title="Expiring within 30 days" head={["Product", "Batch", "Branch", "Expiry", "Qty"]} left={[0, 1, 2]} rows={r.expiring_list!.map((x) => [x.name, x.batch_number, x.branch, x.expiry_date, x.qty])} />}
      {(r.expired_list ?? []).length > 0 && <Table title="Expired, still in stock" head={["Product", "Batch", "Branch", "Expiry", "Qty"]} left={[0, 1, 2]} rows={r.expired_list!.map((x) => [x.name, x.batch_number, x.branch, x.expiry_date, x.qty])} />}
    </div>
  );
}
