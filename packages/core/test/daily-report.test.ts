import core from "../src/daily-report.ts?raw";
import edge from "../../../supabase/functions/daily-reports/index.ts?raw";
import { describe, expect, it } from "vitest";
import { renderDailyReport } from "../src/daily-report";

const sample = {
  organisation: { name: "Test <Pharmacy>", currency: "UGX", timezone: "Africa/Kampala" },
  date: "2026-12-07", generated_at: "2026-12-07T18:00:00Z",
  sales: { count: 2, total: 18000, offline: 0 }, refunds: { count: 0, total: 0 }, gross_profit: { revenue: 18000, cogs: 8210 },
  payments: [{ name: "Cash", amount: 18000 }], branches: [{ name: "Main", total: 18000, count: 2 }],
  cash_sessions: [], expenses: 0,
  expired_in_stock: 1, expiring_30_days: 0, low_stock: 3, pending_approvals: 0, open_sync_conflicts: 0, open_cash_sessions: 1,
};

describe("daily report renderer", () => {
  it("renders an escaped, standalone HTML document", () => {
    const { subject, html } = renderDailyReport(sample, "");
    expect(subject).toContain("UGX 18,000");
    expect(subject).toContain("UGX 18,000 sold");
    expect(subject).not.toMatch(/products sold/);
    expect(html).toMatch(/^<!doctype html>/);
    expect(html).toContain("Test &lt;Pharmacy&gt;");
    expect(html).toContain("1 expired batch(es) still in stock");
    expect(html).not.toContain("Open PharmAxis");
  });

  it("lists each product on its own line, without counts, and hides empty or weekly-only sections", () => {
    const lines = [
      { number: "R-1", day: "2026-12-07", time: "09:00", product: "Vitamin C", qty: 2, unit: "tablet", total: 12000, paid_by: "Cash", refunded: 0 },
      { number: "R-1", day: "2026-12-07", time: "09:00", product: "Paracetamol", qty: 1, unit: "strip", total: 6000, paid_by: "Cash", refunded: 0 },
    ];
    const { html, text } = renderDailyReport({ ...sample, sold_list: lines, low_stock_list: [{ name: "Amoxyl", on_hand: 1, reorder_level: 5 }] }, "");
    expect(html).toContain("Vitamin C");
    expect(html).toContain("Paracetamol");
    expect(html).toContain("UGX 12,000");
    expect(html).toContain("UGX 6,000");
    expect(html).not.toMatch(/Cash sessions|Goods received|>Refunds<|>Expenses<|Low stock<|Expiring within 30 days|Products sold \(/);
    expect(text).toContain("Vitamin C × 2 tablet · Cash · UGX 12,000");
    const weekly = renderDailyReport({ ...sample, sold_list: lines, stock_review: true, low_stock_list: [{ name: "Amoxyl", unit: "tablet", on_hand: 1, reorder_level: 5 }], expiring_list: [] }, "").html;
    expect(weekly).toContain("Weekly stock check");
    expect(weekly).toContain("Amoxyl");
    expect(weekly).toContain("Expiring within 30 days");
  });

  it("names a period report by its date range", () => {
    const { subject, html } = renderDailyReport({ ...sample, to: "2026-12-13", days: [{ day: "2026-12-07", total: 18000 }], stock_review: true }, "");
    expect(subject).toContain("report for 7 December 2026 – 13 December 2026: UGX 18,000 sold");
    expect(html).toContain("Sales by day");
    expect(html).toContain("Stock check");
  });

  it("stays identical to the copy the email Edge Function uses", () => {
    const block = (src: string) => src.slice(src.indexOf("const money ="), src.indexOf("\n}\n", src.indexOf("function render")) + 2)
      .replace("renderDailyReport(", "renderReport(").replace("export function", "function");
    expect(block(core)).toBe(block(edge));
  });
});

import { reportRange } from "../src/daily-report";
describe("report periods", () => {
  it("covers the day, its Monday-to-Sunday week, its month and its year", () => {
    expect(reportRange("day", "2026-12-19")).toEqual({ from: "2026-12-19", to: "2026-12-19" });
    expect(reportRange("week", "2026-12-19")).toEqual({ from: "2026-12-14", to: "2026-12-20" });
    expect(reportRange("week", "2026-12-14")).toEqual({ from: "2026-12-14", to: "2026-12-20" });
    expect(reportRange("week", "2026-12-20")).toEqual({ from: "2026-12-14", to: "2026-12-20" });
    expect(reportRange("month", "2026-02-10")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(reportRange("year", "2026-12-19")).toEqual({ from: "2026-01-01", to: "2026-12-31" });
  });
});

import { simpleProfitAndLoss, simpleProfitAndLossRows } from "../src/business-report";
describe("simple profit and loss", () => {
  const rows = [
    { section: "1_revenue", account_code: "4000", amount: 146200 },
    { section: "2_cost_of_sales", account_code: "5000", amount: 61605.66 },
    { section: "3_expenses", account_code: "5100", amount: 14440 },
  ];
  it("shows total sold, the loss and the profit, without account codes", () => {
    expect(simpleProfitAndLoss(rows)).toEqual({ sold: 146200, costOfGoods: 61605.66, losses: 14440, expenses: 0, profit: 70154.34 });
    expect(simpleProfitAndLossRows(rows)).toEqual([
      { item: "Total sold", amount: 146200 },
      { item: "Loss (stock lost, damaged or written off, cash short)", amount: 14440 },
      { item: "Total profit", amount: 70154.34 },
    ]);
  });
  it("an overall loss, and no loss row when there is none", () => {
    const r = simpleProfitAndLossRows([{ section: "1_revenue", account_code: "4000", amount: 100 }, { section: "2_cost_of_sales", account_code: "5000", amount: 80 }, { section: "3_expenses", account_code: "6100", amount: 50 }]);
    expect(r).toEqual([{ item: "Total sold", amount: 100 }, { item: "Expenses", amount: 50 }, { item: "Overall loss", amount: 30 }]);
  });
});
