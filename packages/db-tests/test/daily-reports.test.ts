import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addMember, admin, expectError, pool, rpc, saleInput, setupPharmacy, addStock, type Pharmacy } from "./helpers";

let ph: Pharmacy;
let today: string;

beforeAll(async () => {
  ph = await setupPharmacy("Report Pharmacy");
  const [d] = await admin<{ d: string }>("select app.org_today($1)::text as d", [ph.orgId]);
  today = d!.d;
  await addStock(ph.owner, ph.branchId, [{ product_id: ph.paracetamol, batch_number: "R-1", expiry_date: "2030-01-01", qty: 100, unit_cost: 90 }]);
  await rpc(ph.owner, "complete_sale", saleInput(ph, [{ product_id: ph.paracetamol, quantity: 5, unit_price: 200 }], [{ payment_method_id: ph.cash, amount: 1000, tendered: 1000 }]));
});
afterAll(async () => {
  await pool.end();
});

const dow = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();

describe("daily report content", () => {
  it("summarises the pharmacy's local day", async () => {
    const r = await rpc<Record<string, any>>(ph.owner, "daily_report", ph.orgId, today);
    expect(Number(r.sales.count)).toBe(1);
    expect(Number(r.sales.total)).toBe(1000);
    expect(r.payments[0].name).toBe("Cash");
    expect(Number(r.gross_profit.revenue)).toBe(1000);
    expect(Number(r.gross_profit.cogs)).toBe(450);
    expect(r.top_products[0].name).toBe("Paracetamol 500mg");
  });

  it("is restricted to authorised users", async () => {
    const cashier = await addMember(ph, "cashier", ph.branchId);
    await expectError(rpc(cashier, "daily_report", ph.orgId, today), /permission/);
    const outsider = await setupPharmacy("Report Outsider");
    await expectError(rpc(outsider.owner, "daily_report", ph.orgId, today), /permission/);
  });
});

describe("business hours and scheduling", () => {
  it("validates settings and hours", async () => {
    await expectError(rpc(ph.owner, "set_daily_report_settings", ph.orgId, true, [], 30), /recipients_required/);
    await expectError(rpc(ph.owner, "set_daily_report_settings", ph.orgId, true, ["not-an-email"], 30), /invalid_email/);
    await expectError(rpc(ph.owner, "set_branch_hours", ph.branchId, [{ weekday: 1, opens_at: "18:00", closes_at: "08:00" }]), /check/);
  });

  it("uses the latest closing time of the day, and skips days when every branch is closed", async () => {
    const wd = dow(today);
    await rpc(ph.owner, "set_branch_hours", ph.branchId, [
      { weekday: wd, opens_at: "08:00", closes_at: "21:30" },
      { weekday: (wd + 1) % 7, is_closed: true },
    ]);
    const [c] = await admin<{ t: string }>("select to_char(app.org_closing_at($1, $2::date) at time zone 'Africa/Kampala', 'HH24:MI') as t", [ph.orgId, today]);
    expect(c!.t).toBe("21:30");
    const [n] = await admin<{ t: string | null }>("select app.org_closing_at($1, $2::date + 1) as t", [ph.orgId, today]);
    expect(n!.t).toBeNull();
  });

  it("claims a due report exactly once and records the outcome", async () => {
    // The branch "closes" at 00:01 local time today; in the first minutes after local midnight that
    // has not happened yet, so wait until it has (at most ~2 minutes, only around midnight).
    const [row] = await admin<{ m: number }>("select extract(hour from now() at time zone o.timezone) * 60 + extract(minute from now() at time zone o.timezone) as m from public.organisations o where o.id = $1", [ph.orgId]);
    const m = Number(row?.m ?? 60);
    if (m < 2) await new Promise((r) => setTimeout(r, (2 - m) * 60_000 + 1000));
    const wd = dow(today);
    // Closed at 00:01 local today → due now for "today"; yesterday closed too.
    await rpc(ph.owner, "set_branch_hours", ph.branchId, [
      { weekday: wd, opens_at: "00:00", closes_at: "00:01" },
      { weekday: (wd + 6) % 7, is_closed: true },
    ]);
    await rpc(ph.owner, "set_daily_report_settings", ph.orgId, true, ["Owner@Example.com", "owner@example.com"], 0);
    const [s] = await admin<{ r: string[] }>("select daily_report_recipients as r from public.organisation_settings where org_id = $1", [ph.orgId]);
    expect(s!.r).toEqual(["owner@example.com"]); // normalised and de-duplicated

    const first = await admin<{ id: string; org_id: string; report_date: string }>("select id, org_id, report_date::text from public.claim_due_daily_reports() where org_id = $1", [ph.orgId]);
    expect(first).toHaveLength(1);
    expect(first[0]!.report_date).toBe(today);
    const second = await admin("select id from public.claim_due_daily_reports() where org_id = $1", [ph.orgId]);
    expect(second).toHaveLength(0);

    await admin("select public.complete_daily_report_run($1, 'failed', 'smtp down')", [first[0]!.id]);
    const retry = await admin<{ id: string }>("select id from public.claim_due_daily_reports() where org_id = $1", [ph.orgId]);
    expect(retry.map((r) => r.id)).toEqual([first[0]!.id]); // failed sends are retried
    await admin("select public.complete_daily_report_run($1, 'sent')", [first[0]!.id]);
    const [run] = await admin<{ status: string; attempts: number }>("select status, attempts from public.daily_report_runs where id = $1", [first[0]!.id]);
    expect(run).toEqual({ status: "sent", attempts: 2 });
  }, 200_000);

  it("the dispatcher functions are not callable by signed-in users", async () => {
    await expectError(rpc(ph.owner, "claim_due_daily_reports"), /permission denied/);
    await expectError(rpc(ph.owner, "complete_daily_report_run", "00000000-0000-0000-0000-000000000000", "sent"), /permission denied/);
  });
});
