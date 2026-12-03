/**
 * WhatsApp bot: deterministic, tap-only messages built from database report data (no AI).
 * Payloads follow the WhatsApp Cloud API "interactive" message format. Limits respected here:
 * body ≤ 1024 chars, list ≤ 10 rows, row title ≤ 24, row description ≤ 72, button title ≤ 20.
 */
import { formatMoney } from "./money";
import { packBreakdown, type PackUnit } from "./packs";

export const WA_LIMITS = { body: 1024, rows: 10, rowTitle: 24, rowDescription: 72, buttonTitle: 20, header: 60, footer: 60 } as const;

export type WaReportKind =
  | "DAILY_SUMMARY" | "LOW_STOCK" | "EXPIRING_SOON" | "OUT_OF_STOCK" | "EXPIRED"
  | "TOP_SELLERS" | "WEEK_SALES" | "RECENT_SALES" | "APPROVALS" | "CASH" | "STOCK_VALUE";

export const WA_MAIN_MENU = "MAIN_MENU";
export const WA_SWITCH = "SWITCH_PHARMACY";
export const WA_ORG_PREFIX = "ORG:";

const MENU: { id: WaReportKind; title: string; description: string }[] = [
  { id: "DAILY_SUMMARY", title: "Today's summary", description: "Sales, profit, payments and stock movements today" },
  { id: "LOW_STOCK", title: "Low stock", description: "Items at or below their reorder level" },
  { id: "EXPIRING_SOON", title: "Expiring in 30 days", description: "Batches expiring soon, soonest first" },
  { id: "OUT_OF_STOCK", title: "Out of stock", description: "Items with nothing left to sell" },
  { id: "EXPIRED", title: "Expired on shelf", description: "Expired batches still in stock — remove them" },
  { id: "TOP_SELLERS", title: "Top sellers (7 days)", description: "Best-selling items this week" },
  { id: "WEEK_SALES", title: "Sales this week", description: "Daily sales for the last 7 days" },
  { id: "RECENT_SALES", title: "Latest sales", description: "The last 10 sales, who sold and how paid" },
  { id: "CASH", title: "Cash & tills", description: "Open tills and today's shortages/overs" },
  { id: "APPROVALS", title: "Waiting approval", description: "Orders, adjustments and stocktakes to approve" },
  { id: "STOCK_VALUE", title: "Stock value", description: "Value of stock at cost and at selling price" },
];

/** E.164 with a Uganda default: "0772 123456" → "+256772123456"; Meta's "256772…" → "+256772…". */
export function normalisePhoneE164(input: string | null | undefined, defaultCountryCode = "256"): string | null {
  let d = String(input ?? "").replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = `+${d.slice(1).replace(/\D/g, "")}`;
  else if (d.startsWith("00")) d = `+${d.slice(2)}`;
  else if (d.startsWith("0")) d = `+${defaultCountryCode}${d.slice(1)}`;
  else if (d.length >= 8 && d.length <= 9) d = `+${defaultCountryCode}${d}`;
  else d = `+${d}`;
  return /^\+[1-9]\d{7,14}$/.test(d) ? d : null;
}

const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1)}…`);
const num = (v: unknown) => Number(v ?? 0);

/** Lines joined into one body; lines that do not fit are replaced by a "+N more" note. */
function fitLines(head: string[], items: string[], total: number, tail: string[] = [], limit: number = WA_LIMITS.body): string {
  const out = [...head];
  const base = () => [...out, ...tail].join("\n").length;
  let shown = 0;
  for (const line of items) {
    const remaining = total - shown - 1;
    const note = remaining > 0 ? `…and ${remaining} more. Full list in the PharmAxis app.` : "";
    if (base() + line.length + 1 + (note ? note.length + 1 : 0) > limit) break;
    out.push(line); shown++;
  }
  if (total > shown) out.push(`…and ${total - shown} more. Full list in the PharmAxis app.`);
  return clip([...out, ...tail].join("\n"), limit);
}

export interface WaContext { orgName: string; currency: string; multiPharmacy?: boolean }

export type WaInteractive =
  | { type: "list"; header?: { type: "text"; text: string }; body: { text: string }; footer?: { text: string }; action: { button: string; sections: { title: string; rows: { id: string; title: string; description?: string }[] }[] } }
  | { type: "button"; header?: { type: "text"; text: string }; body: { text: string }; footer?: { text: string }; action: { buttons: { type: "reply"; reply: { id: string; title: string } }[] } };

/** The main menu: one list, at most 10 rows. */
export function waMainMenu(ctx: WaContext): WaInteractive {
  // 11 reports: Stock value is left off the list (reachable from Expired) so the list stays at 10 rows,
  // and one more row makes room for "Switch pharmacy" when the number has several pharmacies.
  const items = MENU.filter((m) => m.id !== "STOCK_VALUE").slice(0, ctx.multiPharmacy ? 9 : 10);
  const rows: { id: string; title: string; description?: string }[] = items.map((m) => ({ id: m.id as string, title: clip(m.title, WA_LIMITS.rowTitle), description: clip(m.description, WA_LIMITS.rowDescription) }));
  if (ctx.multiPharmacy) rows.push({ id: WA_SWITCH, title: "Switch pharmacy", description: "See another pharmacy registered to this number" });
  return {
    type: "list",
    header: { type: "text", text: clip(ctx.orgName, WA_LIMITS.header) },
    body: { text: "What would you like to check? Tap *Open menu* and choose a report." },
    footer: { text: "PharmAxis · live from your stock records" },
    action: { button: "Open menu", sections: [{ title: "Reports", rows }] },
  };
}

export function waPharmacyPicker(orgs: { id: string; name: string }[]): WaInteractive {
  return {
    type: "list",
    body: { text: "This number is registered to more than one pharmacy. Which one would you like to see?" },
    action: { button: "Choose pharmacy", sections: [{ title: "Your pharmacies", rows: orgs.slice(0, 10).map((o) => ({ id: `${WA_ORG_PREFIX}${o.id}`, title: clip(o.name, WA_LIMITS.rowTitle), description: clip(o.name, WA_LIMITS.rowDescription) })) }] },
  };
}

export const waNotRegisteredText = (portalUrl: string) =>
  `Hello! This number isn't linked to a pharmacy on PharmAxis yet. To get stock alerts and reports here, sign in at ${portalUrl} and add this WhatsApp number under Settings → WhatsApp.`;

/** Follow-up buttons offered under a report (always includes Main menu). */
const NEXT: Partial<Record<WaReportKind, WaReportKind[]>> = {
  DAILY_SUMMARY: ["LOW_STOCK", "TOP_SELLERS"],
  LOW_STOCK: ["OUT_OF_STOCK", "EXPIRING_SOON"],
  OUT_OF_STOCK: ["LOW_STOCK"],
  EXPIRING_SOON: ["EXPIRED", "LOW_STOCK"],
  EXPIRED: ["EXPIRING_SOON"],
  TOP_SELLERS: ["WEEK_SALES"],
  WEEK_SALES: ["DAILY_SUMMARY"],
  RECENT_SALES: ["DAILY_SUMMARY"],
  CASH: ["RECENT_SALES"],
  APPROVALS: ["DAILY_SUMMARY"],
  STOCK_VALUE: ["EXPIRED"],
};
const SHORT: Record<WaReportKind, string> = {
  DAILY_SUMMARY: "Today", LOW_STOCK: "Low stock", EXPIRING_SOON: "Expiring", OUT_OF_STOCK: "Out of stock", EXPIRED: "Expired",
  TOP_SELLERS: "Top sellers", WEEK_SALES: "This week", RECENT_SALES: "Latest sales", APPROVALS: "Approvals", CASH: "Cash & tills", STOCK_VALUE: "Stock value",
};

/** One consolidated message per tap: the report text plus reply buttons (Main menu last). */
export function waReportMessage(kind: WaReportKind, data: Record<string, any>, ctx: WaContext): WaInteractive {
  const buttons = [...(NEXT[kind] ?? []).slice(0, 2).map((k) => ({ type: "reply" as const, reply: { id: k, title: SHORT[k] } })), { type: "reply" as const, reply: { id: WA_MAIN_MENU, title: "Main menu" } }];
  return { type: "button", body: { text: formatWaReport(kind, data, ctx) }, footer: { text: clip(ctx.orgName, WA_LIMITS.footer) }, action: { buttons } };
}

const day = (iso: string) => new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const time = (iso: string) => String(iso).slice(11, 16);
const qty = (q: unknown, unit: string, packs?: PackUnit[]) => (packs && packs.length ? packBreakdown(num(q), packs, unit) : `${num(q)} ${unit}`);

export function formatWaReport(kind: WaReportKind, d: Record<string, any>, ctx: WaContext): string {
  const m = (v: unknown) => formatMoney(num(v), ctx.currency);
  switch (kind) {
    case "DAILY_SUMMARY": {
      const profit = num(d.sales_ex_tax) - num(d.cost_of_sales);
      const margin = num(d.sales_ex_tax) > 0 ? ` (${Math.round((profit / num(d.sales_ex_tax)) * 100)}%)` : "";
      const lines = [
        `*Today · ${day(d.date)}*`,
        `Sales: *${m(d.sales_total)}* from ${num(d.sales_count)} sale${num(d.sales_count) === 1 ? "" : "s"}`,
        num(d.sales_count) ? `Average sale: ${m(d.average)}` : "",
        num(d.sales_count) ? `Gross profit: ${m(profit)}${margin}` : "",
        num(d.refunds_count) ? `Refunds: ${num(d.refunds_count)} · ${m(d.refunds_total)}` : "",
        "",
        "*Stock movements*",
        `Sold/dispensed: ${num(d.units_sold)} units (${num(d.sale_lines)} lines)`,
        `Restocked: ${num(d.restocks)} deliveries · ${num(d.units_received)} units`,
        `Adjusted: +${num(d.adjust_in)} / −${num(d.adjust_out)} units`,
        num(d.disposed) ? `Disposed: ${num(d.disposed)} units` : "",
        num(d.returns) ? `Returned by customers: ${num(d.returns)} units` : "",
        num(d.transfers) ? `Branch transfers: ${num(d.transfers)}` : "",
      ].filter((l, i, a) => l !== "" || (i > 0 && a[i - 1] !== ""));
      const pay = (d.payments ?? []) as { name: string; amount: number }[];
      if (pay.length) lines.push("", "*Payments*", ...pay.map((p) => `${p.name}: ${m(p.amount)}`));
      const br = (d.branches ?? []) as { name: string; count: number; total: number }[];
      if (br.length) lines.push("", "*Branches*", ...br.map((b) => `${b.name}: ${m(b.total)} (${num(b.count)})`));
      return clip(lines.join("\n"), WA_LIMITS.body);
    }
    case "LOW_STOCK": {
      const rows = (d.rows ?? []) as any[];
      if (!num(d.total)) return "*Low stock*\nNothing is at or below its reorder level. Well stocked.";
      return fitLines([`*Low stock · ${num(d.total)} item${num(d.total) === 1 ? "" : "s"}*`, ""], rows.map((r) => `• ${r.name}: ${qty(r.qty, r.unit, r.packs)} (reorder at ${num(r.reorder_level)})`), num(d.total), ["", "Tip: create a reorder in the app under Purchase Orders → Reorder low stock."]);
    }
    case "EXPIRING_SOON": {
      const rows = (d.rows ?? []) as any[];
      if (!num(d.total)) return "*Expiring in 30 days*\nNo batches expire in the next 30 days.";
      return fitLines([`*Expiring in 30 days · ${num(d.total)} batch${num(d.total) === 1 ? "" : "es"}*`, ""], rows.map((r) => `• ${day(r.expiry_date)} (${num(r.days)}d) ${r.name} · batch ${r.batch_number} · ${num(r.qty)} ${r.unit}`), num(d.total), ["", "Sell these first (the till already does, FEFO)."]);
    }
    case "EXPIRED": {
      const rows = (d.rows ?? []) as any[];
      if (!num(d.total)) return "*Expired on shelf*\nNo expired stock on the shelves.";
      return fitLines([`*Expired on shelf · ${num(d.total)} batch${num(d.total) === 1 ? "" : "es"}*`, "These cannot be sold — remove and record a disposal.", ""], rows.map((r) => `• ${r.name} · batch ${r.batch_number} · ${num(r.qty)} ${r.unit} · expired ${day(r.expiry_date)}`), num(d.total));
    }
    case "OUT_OF_STOCK": {
      const rows = (d.rows ?? []) as any[];
      if (!num(d.total)) return "*Out of stock*\nEvery active item has stock.";
      return fitLines([`*Out of stock · ${num(d.total)} item${num(d.total) === 1 ? "" : "s"}*`, "Best sellers first:", ""], rows.map((r) => `• ${r.name}${num(r.sold_30) ? ` (sold ${num(r.sold_30)} ${r.unit} in 30 days)` : ""}`), num(d.total));
    }
    case "TOP_SELLERS": {
      const rows = (d.rows ?? []) as any[];
      if (!rows.length) return "*Top sellers (7 days)*\nNo sales in the last 7 days.";
      return fitLines(["*Top sellers · last 7 days*", ""], rows.map((r, i) => `${i + 1}. ${r.name} — ${m(r.revenue)} (${num(r.qty)} ${r.unit})`), rows.length);
    }
    case "WEEK_SALES": {
      const rows = (d.rows ?? []) as any[];
      const total = rows.reduce((s, r) => s + num(r.total), 0);
      const max = Math.max(1, ...rows.map((r) => num(r.total)));
      const bar = (v: number) => "▇".repeat(Math.max(v > 0 ? 1 : 0, Math.round((v / max) * 8)));
      return clip(["*Sales · last 7 days*", `Total: *${m(total)}*`, "", ...rows.map((r) => `${new Date(`${r.day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric" })}  ${bar(num(r.total))} ${m(r.total)} (${num(r.count)})`)].join("\n"), WA_LIMITS.body);
    }
    case "RECENT_SALES": {
      const rows = (d.rows ?? []) as any[];
      if (!rows.length) return "*Latest sales*\nNo sales recorded yet.";
      return fitLines([`*Latest sales* · ${num(d.total_today)} today`, ""], rows.map((r) => `${day(r.sold_at)} ${time(r.sold_at)} · ${m(r.total)} · ${r.paid_by ?? "—"} · ${r.cashier ?? "—"}`), rows.length);
    }
    case "APPROVALS": {
      const po = (d.purchase_orders ?? []) as any[]; const adj = (d.adjustments ?? []) as any[]; const st = (d.stocktakes ?? []) as any[];
      if (!po.length && !adj.length && !st.length) return "*Waiting approval*\nNothing is waiting for approval.";
      const items = [...po.map((p) => `• Order ${p.number} · ${p.supplier}`), ...adj.map((a) => `• Stock adjustment ${a.number}${a.notes ? ` · ${clip(a.notes, 40)}` : ""}`), ...st.map((t) => `• Stocktake ${t.number} · ${t.title}`)];
      return fitLines([`*Waiting approval · ${items.length}*`, ""], items, items.length, ["", "Approve in the PharmAxis app (Others → Approvals)."]);
    }
    case "CASH": {
      const open = (d.open ?? []) as any[]; const closed = (d.closed_today ?? []) as any[];
      const lines = ["*Cash & tills*", "", `*Open now (${open.length})*`, ...(open.length ? open.map((o) => `• ${o.session} · ${o.cashier ?? "—"} · ${o.branch} · float ${m(o.float)}`) : ["None"]), "", `*Closed today (${closed.length})*`,
        ...(closed.length ? closed.map((c) => `• ${c.session} · ${c.cashier ?? "—"} · counted ${m(c.counted)} · ${num(c.variance) === 0 ? "balanced" : num(c.variance) < 0 ? `SHORT ${m(Math.abs(num(c.variance)))}` : `over ${m(c.variance)}`}`) : ["None"])];
      return clip(lines.join("\n"), WA_LIMITS.body);
    }
    case "STOCK_VALUE": {
      return clip(["*Stock value*", `At cost: *${m(d.value)}*`, `At selling price: ${m(d.retail_value)}`, `Potential margin: ${m(num(d.retail_value) - num(d.value))}`, "", `${num(d.products)} products in ${num(d.batches)} batches`, num(d.expired_value) ? `Expired stock (cost): ${m(d.expired_value)} — dispose of it` : ""].filter(Boolean).join("\n"), WA_LIMITS.body);
    }
  }
}

export const isWaReportKind = (id: string): id is WaReportKind => MENU.some((m) => m.id === id);
