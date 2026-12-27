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

const isoShift = (iso: string, days: number) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
const dow = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();

describe("daily report content", () => {
  it("summarises the pharmacy's local day", async () => {
    const r = await rpc<Record<string, any>>(ph.owner, "daily_report", ph.orgId, today);
    expect(Number(r.sales.count)).toBe(1);
    expect(Number(r.sales.total)).toBe(1000);
    expect(r.payments[0].name).toBe("Cash");
    expect(Number(r.gross_profit.revenue)).toBe(1000);
    expect(Number(r.gross_profit.cogs)).toBe(450);
    expect(r.top_products).toBeUndefined();
  });

  it("lists every product line with its total and payment, staff totals, refunds, expenses and stock lists", async () => {
    const r = await rpc<Record<string, any>>(ph.owner, "daily_report", ph.orgId, today);
    // Migration 0038: one row per product line (not per receipt).
    expect(r.sold_list).toHaveLength(1);
    expect(r.sold_list[0].product).toBe("Paracetamol 500mg");
    expect(Number(r.sold_list[0].qty)).toBe(5);
    expect(Number(r.sold_list[0].total)).toBe(1000);
    expect(r.sold_list[0].paid_by).toBe("Cash");
    expect(r.sold_list[0].time).toMatch(/^\d{2}:\d{2}$/);
    expect(r.sold_list_truncated).toBe(false);
    expect(r.sales_list).toBeUndefined();
    expect(r.cash_sessions).toBeUndefined();
    expect(Number(r.staff[0].total)).toBe(1000);
    for (const k of ["refunds_list", "expenses_list", "goods_received", "expired_list"]) expect(Array.isArray(r[k])).toBe(true);
    // No purchase costs in the detail lists.
    expect(JSON.stringify([r.sold_list, r.goods_received])).not.toMatch(/unit_cost|cost_total|total_cost/);
  });

  it("lists low stock and expiring items only on the last open day of the week, and in period reports", async () => {
    // No business hours set: every day is open, so Sunday ends the week.
    const [w] = await admin<{ wed: any; sun: any }>(
      "select app.build_report($1, '2026-12-16', '2026-12-16') wed, app.build_report($1, '2026-12-20', '2026-12-20') sun", [ph.orgId]);
    expect(w!.wed.stock_review).toBe(false);
    expect(w!.wed.low_stock_list).toBeNull();
    expect(w!.wed.expiring_list).toBeNull();
    expect(w!.sun.stock_review).toBe(true);
    expect(Array.isArray(w!.sun.low_stock_list)).toBe(true);
    expect(Array.isArray(w!.sun.expiring_list)).toBe(true);
    // Closed on Sundays: Saturday ends the week.
    await admin("insert into public.branch_hours (branch_id, org_id, weekday, is_closed, opens_at, closes_at) select $2, $1, d, d = 0, '08:00', '20:00' from generate_series(0, 6) d", [ph.orgId, ph.branchId]);
    const [h] = await admin<{ sat: boolean; sun: boolean }>("select app.is_report_week_end($1, '2026-12-19') sat, app.is_report_week_end($1, '2026-12-20') sun", [ph.orgId]);
    expect(h).toEqual({ sat: true, sun: false });
    await admin("delete from public.branch_hours where org_id = $1", [ph.orgId]);
  });

  it("builds a report for any period up to a year", async () => {
    const week = await rpc<Record<string, any>>(ph.owner, "period_report", ph.orgId, isoShift(today, -6), today);
    expect(Number(week.sales.total)).toBe(1000);
    expect(week.to).toBe(today);
    expect(week.stock_review).toBe(true);
    expect(week.days).toHaveLength(7);
    expect(week.sold_list).toHaveLength(1);
    await expectError(rpc(ph.owner, "period_report", ph.orgId, today, isoShift(today, -1)), /invalid_period/);
    await expectError(rpc(ph.owner, "period_report", ph.orgId, isoShift(today, -400), today), /invalid_period/);
    const cashier = await addMember(ph, "cashier", ph.branchId);
    await expectError(rpc(cashier, "period_report", ph.orgId, today, today), /permission/);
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

describe("send report now", () => {
  it("emails today's report so far to the recipients, once every 5 minutes, without touching the scheduled run", async () => {
    const p = await setupPharmacy("Send Now Pharmacy");
    // No recipients and a test address that cannot receive mail → refused with a clear reason.
    await expectError(rpc(p.owner, "request_daily_report_now", p.orgId), /no_report_recipients/);
    await rpc(p.owner, "set_daily_report_settings", p.orgId, false, ["boss@example.com"], 30);
    const id = await rpc<string>(p.owner, "request_daily_report_now", p.orgId);
    const [run] = await admin<{ kind: string; status: string; recipients: string[]; on_demand: boolean; report_date: string; today: string }>(
      "select kind, status, recipients, (payload ->> 'on_demand')::boolean on_demand, report_date::text, app.org_today(org_id)::text today from public.daily_report_runs where id = $1", [id]);
    expect(run).toMatchObject({ kind: "on_demand", status: "pending", recipients: ["boss@example.com"], on_demand: true });
    expect(run!.report_date).toBe(run!.today);
    await expectError(rpc(p.owner, "request_daily_report_now", p.orgId), /report_recently_requested/);

    // The sender claims it exactly once.
    const claimed = await admin<{ id: string }>("select id from public.claim_daily_report_run($1)", [id]);
    expect(claimed).toHaveLength(1);
    expect(await admin("select id from public.claim_daily_report_run($1)", [id])).toHaveLength(0);

    // The scheduled report for the same day can still be created.
    await admin("insert into public.daily_report_runs (org_id, report_date, status, payload) values ($1, app.org_today($1), 'pending', '{}')", [p.orgId]);
    await expect(admin("insert into public.daily_report_runs (org_id, report_date, status, payload) values ($1, app.org_today($1), 'pending', '{}')", [p.orgId])).rejects.toThrow(/duplicate/);
  });

  it("falls back to the scheduler when the immediate send did not happen", async () => {
    const p = await setupPharmacy("Send Now Fallback");
    await rpc(p.owner, "set_daily_report_settings", p.orgId, false, ["boss@example.com"], 30);
    const id = await rpc<string>(p.owner, "request_daily_report_now", p.orgId);
    expect((await admin<{ id: string }>("select id from public.claim_due_daily_reports() where id = $1", [id]))).toHaveLength(0); // too recent
    await admin("update public.daily_report_runs set created_at = now() - interval '2 minutes' where id = $1", [id]);
    expect((await admin<{ id: string }>("select id from public.claim_due_daily_reports() where id = $1", [id]))).toHaveLength(1);
  });

  it("sends yesterday's full report on request, but no other past or future day", async () => {
    const p = await setupPharmacy("Send Yesterday Pharmacy");
    await rpc(p.owner, "set_daily_report_settings", p.orgId, false, ["boss@example.com"], 30);
    const [d] = await admin<{ today: string; yesterday: string; older: string; tomorrow: string }>(
      "select app.org_today($1)::text today, (app.org_today($1) - 1)::text yesterday, (app.org_today($1) - 2)::text older, (app.org_today($1) + 1)::text tomorrow", [p.orgId]);
    await expectError(rpc(p.owner, "request_daily_report_now", p.orgId, d!.older), /report_day_not_allowed/);
    await expectError(rpc(p.owner, "request_daily_report_now", p.orgId, d!.tomorrow), /report_day_not_allowed/);
    const id = await rpc<string>(p.owner, "request_daily_report_now", p.orgId, d!.yesterday);
    const [run] = await admin<{ report_date: string; on_demand: boolean; date: string }>(
      "select report_date::text, (payload ->> 'on_demand')::boolean on_demand, payload ->> 'date' date from public.daily_report_runs where id = $1", [id]);
    // A complete day: not marked "so far".
    expect(run).toEqual({ report_date: d!.yesterday, on_demand: false, date: d!.yesterday });
  });

  it("is refused to people who cannot view reports, and to other pharmacies", async () => {
    const p = await setupPharmacy("Send Now Guard");
    await rpc(p.owner, "set_daily_report_settings", p.orgId, false, ["boss@example.com"], 30);
    const cashier = await addMember(p, "cashier", p.branchId);
    await expectError(rpc(cashier, "request_daily_report_now", p.orgId), /permission/);
    const other = await setupPharmacy("Send Now Other");
    await expectError(rpc(other.owner, "request_daily_report_now", p.orgId), /permission/);
    await expectError(rpc(p.owner, "claim_daily_report_run", "00000000-0000-0000-0000-000000000000"), /permission denied/);
  });
});

describe("daily report SMS numbers (migration 0044)", () => {
  type Sms = { phone: string; kind: string; billed_to: string; body: string; parts: number; status: string };
  const smsFor = (org: string) =>
    admin<Sms>("select phone, kind, billed_to, body, parts, status from public.sms_messages where org_id = $1 and kind = 'daily_summary' order by phone", [org]);

  it("an owner saves at most 2 valid numbers, normalised and de-duplicated; a cashier cannot", async () => {
    const saved = await rpc<string[]>(ph.owner, "set_daily_report_sms_phones", ph.orgId, ["0772 000 111", "+256772000111", " 0701-000-222 "]);
    expect(saved).toEqual(["+256772000111", "+256701000222"]);
    await expectError(rpc(ph.owner, "set_daily_report_sms_phones", ph.orgId, ["0772000111", "0701000222", "0755000333"]), /too_many_phones/);
    await expectError(rpc(ph.owner, "set_daily_report_sms_phones", ph.orgId, ["12345"]), /invalid_phone/);
    const cashier = await addMember(ph, "cashier", ph.branchId);
    await expectError(rpc(cashier, "set_daily_report_sms_phones", ph.orgId, []), /permission/);
    await expectError(admin("update public.organisation_settings set daily_report_sms_phones = '{+256700000001,+256700000002,+256700000003}' where org_id = $1", [ph.orgId]), /daily_report_sms_phones_max/);
  });

  it("previews a one-part summary with sales, gross profit, low stock and expiring counts", async () => {
    const p = await rpc<{ text: string; chars: number; parts: number }>(ph.owner, "daily_report_sms_preview", ph.orgId, today);
    expect(p.text).toMatch(/^PharmAxis Report Pharmacy \d+ \d{1,2} [A-Z][a-z]{2}: Total Sales UGX\. 1,000, Gross profit: UGX\. 550\. Low stock \d+, expiring \d+\.$/);
    expect(p.parts).toBe(1);
    expect(p.chars).toBeLessThanOrEqual(160);
  });

  it("queues one SMS per number when the scheduled report is prepared, never for on-demand reports or twice a day", async () => {
    const p = await setupPharmacy("Sms Report Pharmacy");
    await rpc(p.owner, "set_daily_report_sms_phones", p.orgId, ["0772000444", "0701000555"]);
    const day = "2026-12-20";
    await admin("insert into public.daily_report_runs (org_id, report_date, status, kind, recipients, payload) values ($1, $2, 'skipped_no_recipients', 'on_demand', '{}', '{}')", [p.orgId, day]);
    expect(await smsFor(p.orgId)).toHaveLength(0);
    await admin("insert into public.daily_report_runs (org_id, report_date, status, recipients, payload) values ($1, $2, 'pending', '{}', '{}')", [p.orgId, day]);
    const sms = await smsFor(p.orgId);
    expect(sms.map((m) => m.phone)).toEqual(["+256701000555", "+256772000444"]);
    for (const m of sms) {
      expect(m).toMatchObject({ kind: "daily_summary", billed_to: "platform", parts: 1 });
      expect(m.body).toMatch(/^PharmAxis Sms Report Pharmacy \d+ 20 Dec: Total Sales UGX\. 0, Gross profit: UGX\. 0\. Low stock 0, expiring 0\.$/);
    }
    // A second scheduled row for the same day (not possible through the unique index) would still not double-send: dedupe key.
    await admin("delete from public.daily_report_runs where org_id = $1 and kind = 'scheduled'", [p.orgId]).catch(() => undefined);
    await admin("insert into public.daily_report_runs (org_id, report_date, status, recipients, payload) values ($1, $2, 'pending', '{}', '{}')", [p.orgId, day]).catch(() => undefined);
    expect(await smsFor(p.orgId)).toHaveLength(2);
  });

  it("shortens a long pharmacy name so the SMS stays one part", async () => {
    await admin("update public.organisations set name = $2 where id = $1", [ph.orgId, "A".repeat(150)]);
    const p = await rpc<{ text: string; chars: number; parts: number }>(ph.owner, "daily_report_sms_preview", ph.orgId, today);
    expect(p.chars).toBeLessThanOrEqual(160);
    expect(p.parts).toBe(1);
    expect(p.text).toMatch(/^PharmAxis A+\.\.\. /);
  });
});

describe("daily report SMS characters", () => {
  it("turns dashes, curly quotes and other non-SMS characters in the name into plain ones, so it stays one SMS", async () => {
    await admin("update public.organisations set name = $2 where id = $1", [ph.orgId, "Kisoro — Mama’s “Best” Pharmacy 💊"]);
    const p = await rpc<{ text: string; chars: number; parts: number }>(ph.owner, "daily_report_sms_preview", ph.orgId, today);
    expect(p.text).toMatch(/^PharmAxis Kisoro - Mama's "Best" Pharmacy \d{1,2} [A-Z][a-z]{2}: /);
    expect(p.parts).toBe(1);
  });
});
