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
    expect(subject).toContain("2 products sold"); // reports stored before item counts fall back to the sale count
    expect(html).toMatch(/^<!doctype html>/);
    expect(html).toContain("Test &lt;Pharmacy&gt;");
    expect(html).toContain("1 expired batch(es) still in stock");
    expect(html).not.toContain("Open PharmAxis");
  });

  it("stays identical to the copy the email Edge Function uses", () => {
    const block = (src: string) => src.slice(src.indexOf("const money ="), src.indexOf("\n}\n", src.indexOf("function render")) + 2)
      .replace("renderDailyReport(", "renderReport(").replace("export function", "function");
    expect(block(core)).toBe(block(edge));
  });
});
