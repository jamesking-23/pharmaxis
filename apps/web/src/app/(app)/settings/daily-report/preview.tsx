import { formatMoney } from "@pharmaxis/core";

type Num = number | string | null;
/** The report payload (app.build_report, migration 0038). Mirrors the email layout in packages/core/src/daily-report.ts. */
export interface DailyReport {
  organisation: { name: string; currency: string; timezone: string };
  date: string;
  to?: string;
  stock_review?: boolean;
  sales: { count: Num; total: Num; discounts: Num; tax: Num };
  refunds: { count: Num; total: Num };
  gross_profit: { revenue: Num; cogs: Num };
  payments: { name: string; amount: Num }[];
  branches: { name: string; total: Num }[];
  staff?: { name: string; total: Num }[];
  days?: { day: string; total: Num }[] | null;
  sold_list?: { number: string; day: string; time: string; product: string; qty: Num; unit: string | null; total: Num; refunded: Num; paid_by: string | null; cashier: string | null; branch: string; origin: string }[];
  sold_list_truncated?: boolean;
  expenses: Num;
  refunds_list?: { number: string; day?: string; time: string; sale_number: string | null; reason: string | null; total: Num; by_name: string | null; items: string | null }[];
  expenses_list?: { number: string; category: string | null; payee: string | null; description: string | null; amount: Num }[];
  goods_received?: { number: string; supplier: string | null; invoice: string | null; lines: Num }[];
  expired_in_stock: Num;
  expiring_30_days?: Num;
  low_stock?: Num;
  pending_approvals: Num;
  open_sync_conflicts: Num;
  low_stock_list?: { name: string; unit: string | null; reorder_level: Num; on_hand: Num }[] | null;
  expiring_list?: { name: string; batch_number: string; expiry_date: string; qty: Num; branch: string }[] | null;
  expired_list?: { name: string; batch_number: string; expiry_date: string; qty: Num; branch: string }[];
}

type Cell = React.ReactNode;
/** A titled table; the first column (and any listed in `left`) is left-aligned, the rest right-aligned. */
function Table({ title, head, rows, left = [0] }: { title: string; head: string[]; rows: Cell[][]; left?: number[] }) {
  return (
    <div>
      <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{title}</h4>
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
const shortDay = (d: string, opts: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", ...opts });

export function ReportPreview({ report: r }: { report: DailyReport }) {
  const cur = r.organisation.currency;
  const m = (v: Num) => formatMoney(Number(v ?? 0), cur);
  const gp = Number(r.gross_profit.revenue) - Number(r.gross_profit.cogs);
  const multi = !!r.to && r.to !== r.date;
  const when = (x: { day?: string; time: string }) => (multi && x.day ? `${shortDay(x.day, { day: "numeric", month: "short" })} ${x.time}` : x.time);
  const lines = r.sold_list ?? [];
  const refunds = r.refunds_list ?? [];
  const expenses = r.expenses_list ?? [];
  const received = r.goods_received ?? [];
  const attention = [
    [r.expired_in_stock, "expired batch(es) still in stock"],
    [r.expiring_30_days, "batch(es) expire within 30 days"],
    [r.low_stock, "product(s) at or below reorder level"],
    [r.pending_approvals, "approval(s) waiting"],
    [r.open_sync_conflicts, "offline sync conflict(s)"],
  ].filter(([n]) => Number(n) > 0) as [Num, string][];
  const cards = [
    ["Total sold", m(r.sales.total), ""],
    ["Gross profit", m(gp), Number(r.gross_profit.revenue) > 0 ? `${((gp / Number(r.gross_profit.revenue)) * 100).toFixed(1)}% margin` : ""],
    ...(Number(r.refunds.count) > 0 ? [["Refunds", m(r.refunds.total), ""]] : []),
    ...(Number(r.expenses) > 0 ? [["Expenses", m(r.expenses), ""]] : []),
  ];
  const extras = [Number(r.sales.discounts) > 0 && `Discounts given ${m(r.sales.discounts)}`, Number(r.sales.tax) > 0 && `Tax ${m(r.sales.tax)}`].filter(Boolean).join(" · ");
  const batchRows = (list: NonNullable<DailyReport["expiring_list"]>) => list.map((x) => [x.name, x.batch_number, x.branch, x.expiry_date, Number(x.qty).toLocaleString("en-UG")]);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        {cards.map(([l, v, s]) => (
          <div key={l} className="rounded-lg border border-line p-3">
            <p className="text-xs text-muted">{l}</p>
            <p className="tabular mt-1 text-lg font-semibold">{v}</p>
            {s ? <p className="text-xs text-muted">{s}</p> : null}
          </div>
        ))}
      </div>
      {extras && <p className="text-sm text-muted">{extras}</p>}
      {attention.length > 0 && (
        <div className="rounded-lg border border-warning-600/30 bg-warning-50 p-3 text-sm">
          <p className="font-medium">Needs attention</p>
          <ul className="mt-1 list-disc pl-5">{attention.map(([n, t]) => <li key={t}>{String(n)} {t}</li>)}</ul>
        </div>
      )}
      <Table title="Products sold" head={["Time", "Product", "Paid by", "Total"]} left={[0, 1, 2]}
        rows={lines.map((x) => [
          <>{when(x)}<Sub>{x.number}{x.origin === "offline" ? " · offline" : ""}</Sub></>,
          <>{x.product} <span className="text-muted">× {Number(x.qty).toLocaleString("en-UG")}{x.unit ? ` ${x.unit}` : ""}</span><Sub>{[x.cashier, x.branch].filter(Boolean).join(" · ")}</Sub></>,
          x.paid_by ?? "",
          <>{m(x.total)}{Number(x.refunded) > 0 && <Sub>refunded {m(x.refunded)}</Sub>}</>,
        ])} />
      {r.sold_list_truncated && <p className="text-xs text-muted">Showing the first {lines.length.toLocaleString("en-UG")} products. Choose a shorter period to see the rest.</p>}
      <div className="grid gap-4 md:grid-cols-3">
        {multi && r.days && <Table title="Sales by day" head={["Day", "Amount"]} rows={r.days.filter((x) => Number(x.total) > 0).map((x) => [shortDay(x.day, { weekday: "short", day: "numeric", month: "short" }), m(x.total)])} />}
        <Table title="Payments" head={["Method", "Amount"]} rows={r.payments.map((p) => [p.name, m(p.amount)])} />
        {r.branches.length > 1 && <Table title="Branches" head={["Branch", "Amount"]} rows={r.branches.map((b) => [b.name, m(b.total)])} />}
        {(r.staff ?? []).length > 0 && <Table title="Sales by staff" head={["Staff", "Amount"]} rows={r.staff!.map((x) => [x.name, m(x.total)])} />}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {refunds.length > 0 && <Table title="Refunds" head={["Time", "Details", "Amount"]} left={[0, 1]}
          rows={refunds.map((x) => [<>{when(x)}<Sub>{x.number}</Sub></>, <>{x.items}<Sub>{[x.sale_number && `sale ${x.sale_number}`, x.reason, x.by_name].filter(Boolean).join(" · ")}</Sub></>, m(x.total)])} />}
        {expenses.length > 0 && <Table title="Expenses" head={["Expense", "Amount"]}
          rows={expenses.map((x) => [<>{x.category}<Sub>{[x.number, x.payee, x.description].filter(Boolean).join(" · ")}</Sub></>, m(x.amount)])} />}
        {received.length > 0 && <Table title="Goods received" head={["Receipt", "Supplier", "Invoice", "Items"]} left={[0, 1, 2]}
          rows={received.map((x) => [x.number, x.supplier ?? "", x.invoice ?? "", String(x.lines)])} />}
      </div>
      {(r.expired_list ?? []).length > 0 && <Table title="Expired, still in stock" head={["Product", "Batch", "Branch", "Expiry", "Qty"]} left={[0, 1, 2]} rows={batchRows(r.expired_list!)} />}
      {r.stock_review ? (
        <div className="space-y-4 border-t border-line pt-4">
          <h3 className="text-sm font-semibold">{multi ? "Stock check" : "Weekly stock check"}</h3>
          <div className="grid gap-4 md:grid-cols-2">
            <Table title="Low stock" head={["Product", "On hand", "Reorder level"]} rows={(r.low_stock_list ?? []).map((x) => [x.name, `${Number(x.on_hand).toLocaleString("en-UG")} ${x.unit ?? ""}`, String(x.reorder_level)])} />
            <Table title="Expiring within 30 days" head={["Product", "Batch", "Branch", "Expiry", "Qty"]} left={[0, 1, 2]} rows={batchRows(r.expiring_list ?? [])} />
          </div>
        </div>
      ) : !multi ? <p className="text-xs text-muted">Low stock and expiring items are listed on the last open day of each week.</p> : null}
    </div>
  );
}
