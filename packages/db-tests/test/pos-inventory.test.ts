import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addMember,
  addStock,
  admin,
  assertJournalBalanced,
  assertLedgerConsistent,
  batchesOf,
  expectError,
  isoDate,
  pool,
  rpc,
  saleInput,
  select,
  setupPharmacy,
  type Pharmacy,
} from "./helpers";

type SaleResult = { sale_id: string; sale_number: string; status: string; total: number; conflicts: unknown[] };

let ph: Pharmacy;

beforeAll(async () => {
  ph = await setupPharmacy("POS Pharmacy");
  await addStock(ph.owner, ph.branchId, [
    { product_id: ph.paracetamol, batch_number: "BULK", expiry_date: isoDate(700), qty: 500, unit_cost: 120 },
  ]);
});

afterAll(async () => {
  await assertLedgerConsistent(ph.orgId);
  await assertJournalBalanced(ph.orgId);
  await pool.end();
});

describe("FEFO allocation and sellability", () => {
  it("allocates earliest expiry first and splits across batches", async () => {
    const product = ph.paracetamol;
    await addStock(ph.owner, ph.branchId, [
      { product_id: product, batch_number: "LATE", expiry_date: isoDate(400), qty: 10, unit_cost: 100 },
      { product_id: product, batch_number: "EARLY", expiry_date: isoDate(60), qty: 3, unit_cost: 80 },
    ]);
    const res = await rpc<SaleResult>(
      ph.owner,
      "complete_sale",
      saleInput(ph, [{ product_id: product, quantity: 5 }], [{ payment_method_id: ph.cash, amount: 1000, tendered: 2000 }]),
    );
    expect(res.status).toBe("created");
    expect(res.total).toBe(1000);
    const allocs = await admin<{ batch_number: string; qty: number; unit_cost: number }>(
      "select batch_number, qty, unit_cost from public.sale_item_allocations where sale_id = $1 order by unit_cost",
      [res.sale_id],
    );
    expect(allocs).toEqual([
      { batch_number: "EARLY", qty: 3, unit_cost: 80 },
      { batch_number: "LATE", qty: 2, unit_cost: 100 },
    ]);
    const [sale] = await admin<{ change_given: number }>("select change_given from public.sales where id = $1", [res.sale_id]);
    expect(sale!.change_given).toBe(1000);
  });

  it("never sells expired stock (scenario 3)", async () => {
    const p = await createIsolatedProduct("EXP");
    // An expired batch can only exist from history; insert via ledger as superuser to simulate ageing.
    await addStock(ph.owner, ph.branchId, [{ product_id: p, batch_number: "OLD", expiry_date: isoDate(30), qty: 5, unit_cost: 50 }]);
    await admin("alter table public.batches disable trigger batches_guard");
    await admin("update public.batches set expiry_date = current_date - 1 where product_id = $1", [p]);
    await admin("alter table public.batches enable trigger batches_guard");
    await expectError(
      rpc(ph.owner, "complete_sale", saleInput(ph, [{ product_id: p, quantity: 1 }], [{ payment_method_id: ph.cash, amount: 300 }])),
      /insufficient_stock/,
    );
  });

  it("never sells recalled or quarantined stock (scenario 4)", async () => {
    const p = await createIsolatedProduct("RCL");
    await addStock(ph.owner, ph.branchId, [{ product_id: p, batch_number: "R1", expiry_date: isoDate(300), qty: 5, unit_cost: 50 }]);
    const [b] = await batchesOf(p, ph.branchId);
    await rpc(ph.owner, "set_batch_status", b!.id, "recalled", "Manufacturer recall notice");
    await expectError(
      rpc(ph.owner, "complete_sale", saleInput(ph, [{ product_id: p, quantity: 1, batch_id: b!.id }], [{ payment_method_id: ph.cash, amount: 300 }])),
      /insufficient_stock/,
    );
    await rpc(ph.owner, "set_batch_status", b!.id, "quarantined", "Inspection");
    await expectError(
      rpc(ph.owner, "complete_sale", saleInput(ph, [{ product_id: p, quantity: 1 }], [{ payment_method_id: ph.cash, amount: 300 }])),
      /insufficient_stock/,
    );
    await rpc(ph.owner, "set_batch_status", b!.id, "available", "Released after inspection");
    const ok = await rpc<SaleResult>(
      ph.owner,
      "complete_sale",
      saleInput(ph, [{ product_id: p, quantity: 1 }], [{ payment_method_id: ph.cash, amount: 300 }]),
    );
    expect(ok.status).toBe("created");
  });

  it("sells the last available unit and then refuses (scenario 1)", async () => {
    const p = await createIsolatedProduct("LAST");
    await addStock(ph.owner, ph.branchId, [{ product_id: p, batch_number: "L1", expiry_date: isoDate(200), qty: 1, unit_cost: 40 }]);
    const r = await rpc<SaleResult>(ph.owner, "complete_sale", saleInput(ph, [{ product_id: p, quantity: 1 }], [{ payment_method_id: ph.cash, amount: 300 }]));
    expect(r.status).toBe("created");
    expect((await batchesOf(p, ph.branchId))[0]!.qty_on_hand).toBe(0);
    await expectError(
      rpc(ph.owner, "complete_sale", saleInput(ph, [{ product_id: p, quantity: 1 }], [{ payment_method_id: ph.cash, amount: 300 }])),
      /insufficient_stock/,
    );
  });

  it("two cashiers racing for the same last unit: exactly one succeeds (scenario 2)", async () => {
    const p = await createIsolatedProduct("RACE");
    await addStock(ph.owner, ph.branchId, [{ product_id: p, batch_number: "RC", expiry_date: isoDate(200), qty: 1, unit_cost: 40 }]);
    const cashierA = await addMember(ph, "cashier", ph.branchId);
    const cashierB = await addMember(ph, "cashier", ph.branchId);
    const sA = await rpc<string>(cashierA, "open_cash_session", ph.branchId, 0);
    const sB = await rpc<string>(cashierB, "open_cash_session", ph.branchId, 0);
    const results = await Promise.allSettled(
      [
        [cashierA, sA],
        [cashierB, sB],
      ].map(([u, s]) =>
        rpc<SaleResult>(u!, "complete_sale", saleInput(ph, [{ product_id: p, quantity: 1 }], [{ payment_method_id: ph.cash, amount: 300 }], { cash_session_id: s })),
      ),
    );
    const ok = results.filter((r) => r.status === "fulfilled");
    const failed = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(1);
    expect(String(failed[0]!.reason.message)).toMatch(/insufficient_stock/);
    expect((await batchesOf(p, ph.branchId))[0]!.qty_on_hand).toBe(0);
  });

  it("stress: 20 concurrent sales of 1 unit against 12 in stock → 12 succeed, stock never negative", async () => {
    const p = await createIsolatedProduct("STRESS");
    await addStock(ph.owner, ph.branchId, [
      { product_id: p, batch_number: "S1", expiry_date: isoDate(100), qty: 5, unit_cost: 40 },
      { product_id: p, batch_number: "S2", expiry_date: isoDate(300), qty: 7, unit_cost: 45 },
    ]);
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, () =>
        rpc<SaleResult>(ph.owner, "complete_sale", saleInput(ph, [{ product_id: p, quantity: 1 }], [{ payment_method_id: ph.cash, amount: 300 }])),
      ),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(12);
    const batches = await batchesOf(p, ph.branchId);
    expect(batches.every((b) => b.qty_on_hand === 0)).toBe(true);
  });

  it("blocks direct edits to batch quantities and ledger rows", async () => {
    const [b] = await batchesOf(ph.paracetamol, ph.branchId);
    await expectError(admin("update public.batches set qty_on_hand = 999 where id = $1", [b!.id]), /ledger_controlled/);
    await expectError(admin("delete from public.stock_movements where batch_id = $1", [b!.id]), /immutable_record/);
    await expectError(admin("update public.stock_movements set qty_change = 1 where batch_id = $1", [b!.id]), /immutable_record/);
  });
});

describe("Sale transaction integrity", () => {
  it("retrying the same client transaction id does not duplicate the sale (scenario 7)", async () => {
    const input = saleInput(ph, [{ product_id: ph.paracetamol, quantity: 1 }], [{ payment_method_id: ph.cash, amount: 200 }]);
    const first = await rpc<SaleResult>(ph.owner, "complete_sale", input);
    const second = await rpc<SaleResult>(ph.owner, "complete_sale", input);
    const concurrent = await Promise.all([1, 2, 3].map(() => rpc<SaleResult>(ph.owner, "complete_sale", input)));
    expect(first.status).toBe("created");
    expect(second.status).toBe("duplicate");
    expect(second.sale_id).toBe(first.sale_id);
    expect(concurrent.every((c) => c.sale_id === first.sale_id && c.status === "duplicate")).toBe(true);
    const movements = await admin("select 1 from public.stock_movements where reference_id = $1", [first.sale_id]);
    expect(movements).toHaveLength(1);
  });

  it("a failure midway rolls back everything (scenarios 6 & 14)", async () => {
    const before = await batchesOf(ph.paracetamol, ph.branchId);
    const input = saleInput(ph, [{ product_id: ph.paracetamol, quantity: 2 }], [{ payment_method_id: ph.cash, amount: 100 }]);
    await expectError(rpc(ph.owner, "complete_sale", input), /payment_total_mismatch/);
    expect(await batchesOf(ph.paracetamol, ph.branchId)).toEqual(before);
    expect(await admin("select 1 from public.sales where client_txn_id = $1", [input.client_txn_id])).toHaveLength(0);
    // The same transaction id can then succeed once the payment is corrected.
    input.payments = [{ payment_method_id: ph.cash, amount: 400 }];
    const ok = await rpc<SaleResult>(ph.owner, "complete_sale", input);
    expect(ok.status).toBe("created");
  });

  it("requires a payment reference for mobile money", async () => {
    await expectError(
      rpc(ph.owner, "complete_sale", saleInput(ph, [{ product_id: ph.paracetamol, quantity: 1 }], [{ payment_method_id: ph.momo, amount: 200 }])),
      /payment_reference_required/,
    );
    const ok = await rpc<SaleResult>(
      ph.owner,
      "complete_sale",
      saleInput(ph, [{ product_id: ph.paracetamol, quantity: 1 }], [{ payment_method_id: ph.momo, amount: 200, reference: "MP2611290001" }]),
    );
    const [pay] = await admin<{ status: string; verification_source: string }>("select status, verification_source from public.payments where sale_id = $1", [ok.sale_id]);
    // Manually recorded payments are never marked provider-confirmed.
    expect(pay).toEqual({ status: "recorded", verification_source: "manual" });
  });

  it("supports split payments", async () => {
    const r = await rpc<SaleResult>(
      ph.owner,
      "complete_sale",
      saleInput(ph, [{ product_id: ph.paracetamol, quantity: 3 }], [
        { payment_method_id: ph.cash, amount: 250, tendered: 300 },
        { payment_method_id: ph.momo, amount: 350, reference: "MP-SPLIT-1" },
      ]),
    );
    expect(r.total).toBe(600);
    expect(await admin("select 1 from public.payments where sale_id = $1", [r.sale_id])).toHaveLength(2);
  });

  it("enforces discount and price-override permissions", async () => {
    const cashier = await addMember(ph, "cashier", ph.branchId);
    const s = await rpc<string>(cashier, "open_cash_session", ph.branchId, 0);
    await expectError(
      rpc(cashier, "complete_sale", saleInput(ph, [{ product_id: ph.paracetamol, quantity: 1, discount_amount: 20 }], [{ payment_method_id: ph.cash, amount: 180 }], { cash_session_id: s })),
      /discount_not_permitted/,
    );
    await expectError(
      rpc(cashier, "complete_sale", saleInput(ph, [{ product_id: ph.paracetamol, quantity: 1, unit_price: 150 }], [{ payment_method_id: ph.cash, amount: 150 }], { cash_session_id: s })),
      /price_override_not_permitted/,
    );
    const pharmacist = await addMember(ph, "pharmacist", ph.branchId);
    await rpc(pharmacist, "open_cash_session", ph.branchId, 0);
    // 10% limit by default
    await expectError(
      rpc(pharmacist, "complete_sale", saleInput(ph, [{ product_id: ph.paracetamol, quantity: 10, discount_amount: 400 }], [{ payment_method_id: ph.cash, amount: 1600 }], { cash_session_id: null })),
      /discount_exceeds_limit/,
    );
    const ok = await rpc<SaleResult>(
      pharmacist,
      "complete_sale",
      saleInput(ph, [{ product_id: ph.paracetamol, quantity: 10, discount_amount: 200 }], [{ payment_method_id: ph.cash, amount: 1800 }], { cash_session_id: null }),
    );
    expect(ok.total).toBe(1800);
  });

  it("blocks prescription-only products without a verified prescription; dispenses partially with one", async () => {
    await addStock(ph.owner, ph.branchId, [{ product_id: ph.amoxicillin, batch_number: "AMX1", expiry_date: isoDate(500), qty: 100, unit_cost: 200 }]);
    await expectError(
      rpc(ph.owner, "complete_sale", saleInput(ph, [{ product_id: ph.amoxicillin, quantity: 5 }], [{ payment_method_id: ph.cash, amount: 2500 }])),
      /prescription_required/,
    );
    const [cust] = await select<{ id: string }>(ph.owner, "insert into public.customers (org_id, full_name, phone) values ($1, 'Jane Patient', '0700000001') returning id", [ph.orgId]);
    const rxId = await rpc<string>(ph.owner, "create_prescription", {
      branch_id: ph.branchId,
      customer_id: cust!.id,
      prescriber_name: "Dr. Test",
      prescription_date: isoDate(0),
      items: [{ product_id: ph.amoxicillin, prescribed_text: "Amoxicillin 250mg", dosage_instructions: "1 cap TDS x 7 days", qty_prescribed: 21 }],
    });
    const [item] = await admin<{ id: string }>("select id from public.prescription_items where prescription_id = $1", [rxId]);
    await expectError(
      rpc(ph.owner, "complete_sale", saleInput(ph, [{ product_id: ph.amoxicillin, quantity: 7, prescription_item_id: item!.id }], [{ payment_method_id: ph.cash, amount: 3500 }])),
      /prescription_not_verified/,
    );
    await rpc(ph.owner, "verify_prescription", rxId, "Checked with prescriber");
    await rpc(ph.owner, "complete_sale", saleInput(ph, [{ product_id: ph.amoxicillin, quantity: 7, prescription_item_id: item!.id }], [{ payment_method_id: ph.cash, amount: 3500 }], { customer_id: cust!.id }));
    let [rx] = await admin<{ status: string }>("select status from public.prescriptions where id = $1", [rxId]);
    expect(rx!.status).toBe("partially_dispensed");
    await expectError(
      rpc(ph.owner, "complete_sale", saleInput(ph, [{ product_id: ph.amoxicillin, quantity: 15, prescription_item_id: item!.id }], [{ payment_method_id: ph.cash, amount: 7500 }])),
      /prescription_quantity_exceeded/,
    );
    await rpc(ph.owner, "complete_sale", saleInput(ph, [{ product_id: ph.amoxicillin, quantity: 14, prescription_item_id: item!.id }], [{ payment_method_id: ph.cash, amount: 7000 }]));
    [rx] = await admin<{ status: string }>("select status from public.prescriptions where id = $1", [rxId]);
    expect(rx!.status).toBe("dispensed");
    expect(await admin("select 1 from public.dispensing_records where prescription_id = $1", [rxId])).toHaveLength(2);
  });

  it("completed sales cannot be edited or deleted", async () => {
    const r = await rpc<SaleResult>(ph.owner, "complete_sale", saleInput(ph, [{ product_id: ph.paracetamol, quantity: 1 }], [{ payment_method_id: ph.cash, amount: 200 }]));
    await expectError(admin("update public.sales set total = 1 where id = $1", [r.sale_id]), /completed_sales_are_immutable/);
    await expectError(admin("delete from public.sales where id = $1", [r.sale_id]), /immutable_record/);
    await expectError(admin("delete from public.payments where sale_id = $1", [r.sale_id]), /immutable_record/);
  });
});

describe("Refunds and reversals", () => {
  it("refund returns stock to quarantine, never directly to sellable (scenario 9)", async () => {
    const p = await createIsolatedProduct("RFD");
    await addStock(ph.owner, ph.branchId, [{ product_id: p, batch_number: "RF1", expiry_date: isoDate(300), qty: 10, unit_cost: 100 }]);
    const sale = await rpc<SaleResult>(ph.owner, "complete_sale", saleInput(ph, [{ product_id: p, quantity: 4 }], [{ payment_method_id: ph.cash, amount: 1200 }]));
    const [item] = await admin<{ id: string }>("select id from public.sale_items where sale_id = $1", [sale.sale_id]);
    const refundInput = {
      client_refund_id: crypto.randomUUID(),
      sale_id: sale.sale_id,
      kind: "refund",
      reason: "Customer returned unopened",
      payment_method_id: ph.cash,
      items: [{ sale_item_id: item!.id, base_qty: 3 }],
    };
    const refund = await rpc<{ total: number; status: string }>(ph.owner, "refund_sale", refundInput);
    expect(refund.total).toBe(900);
    const dup = await rpc<{ status: string }>(ph.owner, "refund_sale", refundInput);
    expect(dup.status).toBe("duplicate");
    const batches = await batchesOf(p, ph.branchId);
    const original = batches.find((b) => b.status === "available")!;
    const returned = batches.find((b) => b.status === "quarantined")!;
    expect(original.qty_on_hand).toBe(6);
    expect(returned.qty_on_hand).toBe(3);
    const [s] = await admin<{ status: string; refunded_total: number }>("select status, refunded_total from public.sales where id = $1", [sale.sale_id]);
    expect(s).toEqual({ status: "partially_refunded", refunded_total: 900 });
    await expectError(
      rpc(ph.owner, "refund_sale", { ...refundInput, client_refund_id: crypto.randomUUID(), items: [{ sale_item_id: item!.id, base_qty: 2 }] }),
      /refund_quantity_exceeds_remaining/,
    );
    // Quarantined returns cannot be sold until released.
    await expectError(
      rpc(ph.owner, "complete_sale", saleInput(ph, [{ product_id: p, quantity: 7 }], [{ payment_method_id: ph.cash, amount: 2100 }])),
      /insufficient_stock/,
    );
  });

  it("reversal returns stock to the original batch and requires sales.reverse", async () => {
    const p = await createIsolatedProduct("REV");
    await addStock(ph.owner, ph.branchId, [{ product_id: p, batch_number: "RV1", expiry_date: isoDate(300), qty: 5, unit_cost: 100 }]);
    const sale = await rpc<SaleResult>(ph.owner, "complete_sale", saleInput(ph, [{ product_id: p, quantity: 2 }], [{ payment_method_id: ph.cash, amount: 600 }]));
    const cashier = await addMember(ph, "cashier", ph.branchId);
    const reversal = { client_refund_id: crypto.randomUUID(), sale_id: sale.sale_id, kind: "reversal", reason: "Keyed wrong item", payment_method_id: ph.cash };
    await expectError(rpc(cashier, "refund_sale", reversal), /permission_denied/);
    await rpc(ph.owner, "refund_sale", reversal);
    const batches = await batchesOf(p, ph.branchId);
    expect(batches).toHaveLength(1);
    expect(batches[0]!.qty_on_hand).toBe(5);
    const [s] = await admin<{ status: string }>("select status from public.sales where id = $1", [sale.sale_id]);
    expect(s!.status).toBe("refunded");
  });
});

describe("Cash sessions", () => {
  it("computes expected cash and posts variances", async () => {
    const cashier = await addMember(ph, "cashier", ph.branchId);
    const s = await rpc<string>(cashier, "open_cash_session", ph.branchId, 10000);
    await expectError(rpc(cashier, "open_cash_session", ph.branchId, 0), /cash_session_already_open/);
    await rpc(cashier, "complete_sale", saleInput(ph, [{ product_id: ph.paracetamol, quantity: 5 }], [{ payment_method_id: ph.cash, amount: 1000, tendered: 5000 }], { cash_session_id: s }));
    await rpc(cashier, "complete_sale", saleInput(ph, [{ product_id: ph.paracetamol, quantity: 2 }], [{ payment_method_id: ph.momo, amount: 400, reference: "X1" }], { cash_session_id: s }));
    const result = await rpc<{ expected_cash: number; variance: number }>(cashier, "close_cash_session", s, 10900, "Short by 100");
    expect(result.expected_cash).toBe(11000);
    expect(result.variance).toBe(-100);
    // Cash sessions are retired: a sale naming a closed session still goes through, unlinked.
    const late = await rpc<SaleResult>(cashier, "complete_sale", saleInput(ph, [{ product_id: ph.paracetamol, quantity: 1 }], [{ payment_method_id: ph.cash, amount: 200 }], { cash_session_id: s }));
    const [ls] = await admin<{ cash_session_id: string | null }>("select cash_session_id from public.sales where id = $1", [late.sale_id]);
    expect(ls!.cash_session_id).toBeNull();
  });

  it("takes cash sales and cash refunds without any cash session", async () => {
    const cashier = await addMember(ph, "cashier", ph.branchId);
    const sale = await rpc<SaleResult>(cashier, "complete_sale", saleInput(ph, [{ product_id: ph.paracetamol, quantity: 1 }], [{ payment_method_id: ph.cash, amount: 200 }], { cash_session_id: null }));
    expect(sale.total).toBe(200);
    await rpc(ph.owner, "refund_sale", { sale_id: sale.sale_id, client_refund_id: crypto.randomUUID(), kind: "refund", reason: "Returned", payment_method_id: ph.cash });
    const [r] = await admin<{ n: string }>("select count(*)::text as n from public.refunds where sale_id = $1 and cash_session_id is null", [sale.sale_id]);
    expect(r!.n).toBe("1");
  });
});

let isolated = 0;
async function createIsolatedProduct(prefix: string) {
  isolated += 1;
  const rows = await select<{ id: string }>(
    ph.owner,
    "insert into public.products (org_id, sku, name, selling_price, category_id) values ($1, $2, $3, 300, $4) returning id",
    [ph.orgId, `${prefix}-${isolated}`, `${prefix} test product ${isolated}`, ph.categoryId],
  );
  return rows[0]!.id;
}
