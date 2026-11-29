import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, assertJournalBalanced, assertLedgerConsistent, expectError, pool, rpc, select, setupPharmacy, type Pharmacy } from "./helpers";

// Business dates follow the organisation's timezone. Using Pacific/Kiritimati (UTC+14)
// guarantees the pharmacy's local date is "tomorrow" relative to UTC for most of the
// day, reproducing the 00:00–03:00 problem Kampala pharmacies hit with UTC dates.
let ph: Pharmacy;
let supplierId: string;
let localToday: string;

beforeAll(async () => {
  ph = await setupPharmacy("Timezone Pharmacy");
  await admin("update public.organisations set timezone = 'Pacific/Kiritimati' where id = $1", [ph.orgId]);
  const [s] = await select<{ id: string }>(ph.owner, "insert into public.suppliers (org_id, name) values ($1, 'TZ Supplier') returning id", [ph.orgId]);
  supplierId = s!.id;
  const [d] = await admin<{ d: string }>("select app.org_today($1)::text as d", [ph.orgId]);
  localToday = d!.d;
});

afterAll(async () => {
  await assertLedgerConsistent(ph.orgId);
  await assertJournalBalanced(ph.orgId);
  await pool.end();
});

describe("organisation-local business dates", () => {
  it("org_today follows the organisation timezone", async () => {
    const [r] = await admin<{ expected: string }>("select (now() at time zone 'Pacific/Kiritimati')::date::text as expected");
    expect(localToday).toBe(r!.expected);
  });

  it("accepts goods received 'today' in local time and dates the journal locally", async () => {
    const grn = await rpc<string>(ph.owner, "save_goods_receipt", null, ph.branchId, supplierId, null, "INV-TZ", localToday, localToday, null, [
      { product_id: ph.paracetamol, batch_number: "TZ-1", expiry_date: "2030-01-01", qty_received: 10, unit_cost: 50 },
    ]);
    await rpc(ph.owner, "post_goods_receipt", grn);
    const [j] = await admin<{ d: string }>("select entry_date::text as d from public.journal_entries where source_id = $1", [grn]);
    expect(j!.d).toBe(localToday);
  });

  it("still rejects dates after the local today", async () => {
    const [t] = await admin<{ d: string }>("select (app.org_today($1) + 1)::text as d", [ph.orgId]);
    await expectError(
      rpc(ph.owner, "save_goods_receipt", null, ph.branchId, supplierId, null, null, null, t!.d, null, [
        { product_id: ph.paracetamol, batch_number: "TZ-2", expiry_date: "2030-01-01", qty_received: 1, unit_cost: 1 },
      ]),
      /received_date_in_future/,
    );
  });

  it("dates stock adjustments by the local day", async () => {
    const [b] = await admin<{ id: string }>("select id from public.batches where org_id = $1 and batch_number = 'TZ-1'", [ph.orgId]);
    await admin("update public.organisation_settings set require_adjustment_approval = false where org_id = $1", [ph.orgId]);
    const adj = await rpc<string>(ph.owner, "request_stock_adjustment", ph.branchId, "count fix", [{ batch_id: b!.id, qty_change: -1, reason_code: "damaged" }]);
    const [j] = await admin<{ d: string }>("select entry_date::text as d from public.journal_entries where source_id = $1", [adj]);
    expect(j!.d).toBe(localToday);
  });
});
