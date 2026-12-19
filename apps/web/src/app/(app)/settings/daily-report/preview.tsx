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
}

function List({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <div>
      <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{title}</h4>
      {rows.length === 0 ? <p className="text-sm text-muted">None</p> : (
        <dl className="divide-y divide-line text-sm">
          {rows.map(([k, v], i) => <div key={i} className="flex justify-between gap-3 py-1.5"><dt className="truncate">{k}</dt><dd className="tabular whitespace-nowrap">{v}</dd></div>)}
        </dl>
      )}
    </div>
  );
}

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
      <div className="grid gap-4 md:grid-cols-2">
        <List title="Payments" rows={r.payments.map((p) => [p.name, m(p.amount)])} />
        <List title="Branches" rows={r.branches.map((b) => [b.name, `${m(b.total)} · ${b.count}`])} />
        <List title="Top products" rows={r.top_products.map((p) => [p.name, `${m(p.revenue)} · ${p.qty}`])} />
        {(r.cash_sessions ?? []).length > 0 && <List title="Cash sessions closed" rows={r.cash_sessions.map((c) => [`${c.session_number} · ${c.cashier ?? ""}`, `variance ${m(c.variance)}`])} />}
      </div>
    </div>
  );
}
