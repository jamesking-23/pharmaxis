import { describe, expect, it } from "vitest";
import { formatWaReport, normalisePhoneE164, WA_LIMITS, waMainMenu, waPharmacyPicker, waReportMessage } from "../src";

const ctx = { orgName: "Eden Pharma", currency: "UGX" };

describe("WhatsApp bot", () => {
  it("normalises numbers to E.164 (Uganda default)", () => {
    expect(normalisePhoneE164("0772 123456")).toBe("+256772123456");
    expect(normalisePhoneE164("256772123456")).toBe("+256772123456");
    expect(normalisePhoneE164("+1 (555) 170-7015")).toBe("+15551707015");
    expect(normalisePhoneE164("12")).toBeNull();
  });
  it("keeps the menu within WhatsApp limits", () => {
    for (const multi of [false, true]) {
      const menu = waMainMenu({ ...ctx, multiPharmacy: multi });
      if (menu.type !== "list") throw new Error("list expected");
      const rows = menu.action.sections.flatMap((s) => s.rows);
      expect(rows.length).toBeLessThanOrEqual(WA_LIMITS.rows);
      rows.forEach((r) => { expect(r.title.length).toBeLessThanOrEqual(24); expect((r.description ?? "").length).toBeLessThanOrEqual(72); });
      expect(rows.some((r) => r.id === "SWITCH_PHARMACY")).toBe(multi);
    }
    const picker = waPharmacyPicker(Array.from({ length: 14 }, (_, i) => ({ id: `id${i}`, name: `A very long pharmacy name number ${i}` })));
    if (picker.type !== "list") throw new Error();
    expect(picker.action.sections[0]!.rows.length).toBe(10);
  });
  it("fits huge lists into one message with a 'more' count", () => {
    const rows = Array.from({ length: 40 }, (_, i) => ({ name: `Product with a fairly long name ${i}`, qty: i, reorder_level: 50, unit: "tablet", packs: [{ name: "Strip", factor: 10 }] }));
    const text = formatWaReport("LOW_STOCK", { total: 120, rows }, ctx);
    expect(text.length).toBeLessThanOrEqual(WA_LIMITS.body);
    expect(text).toMatch(/…and \d+ more/);
    expect(text).toContain("Low stock · 120 items");
  });
  it("adds Main menu to every report and stays within button limits", () => {
    const msg = waReportMessage("DAILY_SUMMARY", { date: "2026-12-03", sales_count: 3, sales_total: 9000, average: 3000, sales_ex_tax: 9000, cost_of_sales: 5000, payments: [{ name: "Cash", amount: 9000 }], branches: [] }, ctx);
    if (msg.type !== "button") throw new Error();
    expect(msg.action.buttons.at(-1)!.reply).toEqual({ id: "MAIN_MENU", title: "Main menu" });
    expect(msg.action.buttons.length).toBeLessThanOrEqual(3);
    msg.action.buttons.forEach((b) => expect(b.reply.title.length).toBeLessThanOrEqual(20));
    expect(msg.body.text).toContain("Gross profit: UGX 4,000 (44%)");
  });
  it("says so when there is nothing to report", () => {
    expect(formatWaReport("OUT_OF_STOCK", { total: 0, rows: [] }, ctx)).toContain("Every active item has stock");
    expect(formatWaReport("APPROVALS", { purchase_orders: [], adjustments: [], stocktakes: [] }, ctx)).toContain("Nothing is waiting");
  });
});
