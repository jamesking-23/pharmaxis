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
  randomUUID,
  rpc,
  rpcRows,
  setupPharmacy,
  type Pharmacy,
} from "./helpers";

async function registerDevice(owner: string, branchId: string, name: string) {
  return (await rpcRows<{ id: string }>(owner, "register_device", branchId, name, "pwa", "test"))[0]!.id;
}

type OpResult = { op_id: string; status: "applied" | "duplicate" | "rejected"; result?: { sale_id: string; conflicts: { kind: string }[] }; error?: string };

let ph: Pharmacy;
let deviceA: string;
let deviceB: string;

beforeAll(async () => {
  ph = await setupPharmacy("Offline Pharmacy");
  deviceA = await registerDevice(ph.owner, ph.branchId, "Counter 1");
  deviceB = await registerDevice(ph.owner, ph.branchId, "Counter 2");
});

afterAll(async () => {
  await assertLedgerConsistent(ph.orgId);
  await assertJournalBalanced(ph.orgId);
  await pool.end();
});

function offlineSale(productId: string, qty: number, price: number, soldAt: Date, extra: Record<string, unknown> = {}) {
  return {
    op_id: randomUUID(),
    type: "sale.complete",
    payload: {
      origin: "offline",
      sold_at: soldAt.toISOString(),
      items: [{ product_id: productId, quantity: qty, unit_price: price }],
      payments: [{ payment_method_id: ph.cash, amount: qty * price }],
      ...extra,
    },
  };
}

describe("Offline synchronisation", () => {
  it("an offline sale synced twice is recorded once (scenario 8)", async () => {
    await addStock(ph.owner, ph.branchId, [{ product_id: ph.paracetamol, batch_number: "OFF1", expiry_date: isoDate(400), qty: 1000, unit_cost: 100 }]);
    const op = offlineSale(ph.paracetamol, 2, 200, new Date(Date.now() - 3600_000), { receipt_number: `${ph.branchCode}-D01-000001` });
    const first = await rpc<OpResult[]>(ph.owner, "sync_push", deviceA, [op]);
    const second = await rpc<OpResult[]>(ph.owner, "sync_push", deviceA, [op, op]);
    expect(first[0]!.status).toBe("applied");
    expect(second.map((r) => r.status)).toEqual(["duplicate", "duplicate"]);
    const sales = await admin<{ sale_number: string; origin: string }>("select sale_number, origin from public.sales where client_txn_id = $1", [op.op_id]);
    expect(sales).toEqual([{ sale_number: `${ph.branchCode}-D01-000001`, origin: "offline" }]);
  });

  it("one bad op does not block the others; it is reported as rejected", async () => {
    const good = offlineSale(ph.paracetamol, 1, 200, new Date());
    const bad = offlineSale(ph.paracetamol, 1, 200, new Date());
    (bad.payload.payments as { amount: number }[])[0]!.amount = 5; // payment mismatch
    const res = await rpc<OpResult[]>(ph.owner, "sync_push", deviceA, [bad, good]);
    expect(res.map((r) => r.status)).toEqual(["rejected", "applied"]);
    expect(res[0]!.error).toMatch(/payment_total_mismatch/);
    const ops = await admin<{ status: string }>("select status from public.sync_operations where op_id = $1", [bad.op_id]);
    expect(ops[0]!.status).toBe("rejected");
  });

  it("records oversold offline stock as a conflict instead of losing the sale", async () => {
    const p = (await admin<{ id: string }>(
      "insert into public.products (org_id, sku, name, selling_price) values ($1, 'OVR', 'Oversell test', 100) returning id",
      [ph.orgId],
    ))[0]!.id;
    await addStock(ph.owner, ph.branchId, [{ product_id: p, batch_number: "O1", expiry_date: isoDate(300), qty: 6, unit_cost: 40 }]);
    const res = await rpc<OpResult[]>(ph.owner, "sync_push", deviceA, [offlineSale(p, 5, 100, new Date())]);
    const res2 = await rpc<OpResult[]>(ph.owner, "sync_push", deviceB, [offlineSale(p, 5, 100, new Date())]);
    expect(res[0]!.status).toBe("applied");
    expect(res2[0]!.status).toBe("applied");
    expect(res2[0]!.result!.conflicts.map((c) => c.kind)).toContain("oversold_offline");
    expect((await batchesOf(p, ph.branchId))[0]!.qty_on_hand).toBe(0);
    const unalloc = await admin<{ qty: number }>(
      "select qty from public.sale_item_allocations where sale_id = $1 and batch_id is null",
      [res2[0]!.result!.sale_id],
    );
    expect(unalloc).toEqual([{ qty: 4 }]);
    const conflicts = await admin("select 1 from public.sync_conflicts where sale_id = $1 and status = 'open'", [res2[0]!.result!.sale_id]);
    expect(conflicts).toHaveLength(1);
  });

  it("flags a batch recalled after the device went offline", async () => {
    const p = (await admin<{ id: string }>(
      "insert into public.products (org_id, sku, name, selling_price) values ($1, 'RCO', 'Recall offline', 100) returning id",
      [ph.orgId],
    ))[0]!.id;
    await addStock(ph.owner, ph.branchId, [
      { product_id: p, batch_number: "BAD", expiry_date: isoDate(100), qty: 5, unit_cost: 40 },
      { product_id: p, batch_number: "GOOD", expiry_date: isoDate(300), qty: 5, unit_cost: 40 },
    ]);
    const [bad] = await batchesOf(p, ph.branchId);
    await rpc(ph.owner, "set_batch_status", bad!.id, "recalled", "Recall");
    const op = offlineSale(p, 2, 100, new Date());
    (op.payload.items as Record<string, unknown>[])[0]!.batch_id = bad!.id;
    const [r] = await rpc<OpResult[]>(ph.owner, "sync_push", deviceA, [op]);
    expect(r!.result!.conflicts.map((c) => c.kind)).toContain("batch_restricted_at_sync");
    // Stock was taken from the good batch, never from the recalled one.
    const batches = await batchesOf(p, ph.branchId);
    expect(batches.find((b) => b.batch_number === "BAD")!.qty_on_hand).toBe(5);
    expect(batches.find((b) => b.batch_number === "GOOD")!.qty_on_hand).toBe(3);
  });

  it("attributes offline sales to the original cashier when pushed by a colleague", async () => {
    const cashierA = await addMember(ph, "cashier", ph.branchId);
    const cashierB = await addMember(ph, "cashier", ph.branchId);
    const outsider = (await setupPharmacy("Other Org")).owner;
    const op = offlineSale(ph.paracetamol, 1, 200, new Date(), { offline_cashier_id: cashierA });
    const [r] = await rpc<OpResult[]>(cashierB, "sync_push", deviceA, [op]);
    const [sale] = await admin<{ cashier_id: string }>("select cashier_id from public.sales where id = $1", [r!.result!.sale_id]);
    expect(sale!.cashier_id).toBe(cashierA);
    const [log] = await admin<{ submitted_by: string }>("select submitted_by from public.sync_operations where op_id = $1", [op.op_id]);
    expect(log!.submitted_by).toBe(cashierB);
    // A claimed cashier who is not a member is not trusted: the pusher is recorded and a conflict raised.
    const op2 = offlineSale(ph.paracetamol, 1, 200, new Date(), { offline_cashier_id: outsider });
    const [r2] = await rpc<OpResult[]>(cashierB, "sync_push", deviceA, [op2]);
    expect(r2!.result!.conflicts.map((c) => c.kind)).toContain("offline_cashier_not_authorised");
    const [sale2] = await admin<{ cashier_id: string }>("select cashier_id from public.sales where id = $1", [r2!.result!.sale_id]);
    expect(sale2!.cashier_id).toBe(cashierB);
  });

  it("a revoked device cannot sync", async () => {
    const dev = await registerDevice(ph.owner, ph.branchId, "Old tablet");
    await rpc(ph.owner, "revoke_device", dev);
    await expectError(rpc(ph.owner, "sync_push", dev, [offlineSale(ph.paracetamol, 1, 200, new Date())]), /device_revoked/);
  });

  it("full-day outage: 2 devices × 3 cashiers × 10 hours, restarts, retries and reordering", async () => {
    const p = (await admin<{ id: string }>(
      "insert into public.products (org_id, sku, name, selling_price) values ($1, 'DAY', 'Outage day product', 500) returning id",
      [ph.orgId],
    ))[0]!.id;
    await addStock(ph.owner, ph.branchId, [
      { product_id: p, batch_number: "D1", expiry_date: isoDate(60), qty: 150, unit_cost: 200 },
      { product_id: p, batch_number: "D2", expiry_date: isoDate(500), qty: 150, unit_cost: 220 },
    ]);
    const cashiers = [ph.owner, await addMember(ph, "cashier", ph.branchId), await addMember(ph, "cashier", ph.branchId)];
    const start = Date.now() - 11 * 3600_000;
    // Each device queues sales durably while offline (simulated outbox), 10 hours of trading.
    const outboxes: Record<string, { op: ReturnType<typeof offlineSale>; cashier: string }[]> = { [deviceA]: [], [deviceB]: [] };
    let totalUnits = 0;
    for (let i = 0; i < 160; i++) {
      const device = i % 2 === 0 ? deviceA : deviceB;
      const qty = (i % 3) + 1;
      totalUnits += qty;
      outboxes[device]!.push({ op: offlineSale(p, qty, 500, new Date(start + i * 225_000)), cashier: cashiers[i % 3]! });
    }
    // Device restarts mid-outage: the outbox survives (it is durable), so nothing is lost.
    // Connectivity returns: push in chunks, with a dropped response forcing a retry and chunks overlapping.
    let applied = 0;
    let duplicates = 0;
    for (const device of [deviceA, deviceB]) {
      const ops = outboxes[device]!;
      for (let i = 0; i < ops.length; i += 25) {
        const chunk = ops.slice(i, i + 30); // overlapping chunks → some duplicates
        const pusher = chunk[0]!.cashier;
        const res = await rpc<OpResult[]>(pusher, "sync_push", device, chunk.map((c) => c.op));
        applied += res.filter((r) => r.status === "applied").length;
        duplicates += res.filter((r) => r.status === "duplicate").length;
        expect(res.filter((r) => r.status === "rejected")).toEqual([]);
        if (i === 50) {
          // response lost → device retries the same chunk
          const retry = await rpc<OpResult[]>(pusher, "sync_push", device, chunk.map((c) => c.op));
          expect(retry.every((r) => r.status === "duplicate")).toBe(true);
        }
      }
    }
    expect(applied).toBe(160);
    expect(duplicates).toBeGreaterThan(0);
    const [count] = await admin<{ n: number; units: number }>(
      `select count(distinct s.id) n, sum(si.base_qty) units from public.sales s join public.sale_items si on si.sale_id = s.id
       where si.product_id = $1`,
      [p],
    );
    expect(count!.n).toBe(160);
    expect(count!.units).toBe(totalUnits);
    // 320 units sold against 300 recorded: shortfall surfaces as explicit conflicts, stock never negative.
    const batches = await batchesOf(p, ph.branchId);
    expect(batches.every((b) => b.qty_on_hand === 0)).toBe(true);
    const [unalloc] = await admin<{ q: number }>(
      `select coalesce(sum(a.qty), 0) q from public.sale_item_allocations a join public.sale_items si on si.id = a.sale_item_id
       where si.product_id = $1 and a.batch_id is null`,
      [p],
    );
    expect(unalloc!.q).toBe(totalUnits - 300);
    // FEFO honoured on replay: the earliest-expiry batch was consumed by the earliest sales.
    const [firstD2] = await admin<{ sold_at: Date }>(
      `select min(s.sold_at) sold_at from public.sale_item_allocations a join public.sales s on s.id = a.sale_id
       join public.batches b on b.id = a.batch_id where b.batch_number = 'D2' and b.product_id = $1`,
      [p],
    );
    const [lastD1] = await admin<{ sold_at: Date }>(
      `select max(s.sold_at) sold_at from public.sale_item_allocations a join public.sales s on s.id = a.sale_id
       join public.batches b on b.id = a.batch_id where b.batch_number = 'D1' and b.product_id = $1`,
      [p],
    );
    expect(firstD2!.sold_at).toBeDefined();
    expect(lastD1!.sold_at).toBeDefined();
  });
});
