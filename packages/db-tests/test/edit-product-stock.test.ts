import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addMember, addStock, admin, batchesOf, expectError, pool, rpc, setupPharmacy, type Pharmacy } from "./helpers";

let ph: Pharmacy;
let other: Pharmacy;
let batchId: string;
type Result = { posted: number; pending: number; details_changed: number; added: number };

beforeAll(async () => {
  ph = await setupPharmacy("Edit Stock");
  other = await setupPharmacy("Edit Stock Other");
  await addStock(ph.owner, ph.branchId, [{ product_id: ph.paracetamol, batch_number: "PCM-1", expiry_date: "2031-06-30", qty: 100, unit_cost: 50 }]);
  batchId = (await batchesOf(ph.paracetamol, ph.branchId))[0]!.id;
});
afterAll(async () => { await pool.end(); });

describe("edit_product_stock", () => {
  it("owner: a changed quantity is posted at once as a recorded adjustment (ledger, journal, audit)", async () => {
    const r = await rpc<Result>(ph.owner, "edit_product_stock", ph.paracetamol, JSON.stringify([{ batch_id: batchId, qty: 80, was: 100 }]), null, "Recount");
    expect(r).toMatchObject({ posted: 1, pending: 0 });
    expect((await batchesOf(ph.paracetamol, ph.branchId))[0]!.qty_on_hand).toBe(80);
    const [adj] = await admin<{ status: string; reason_code: string; qty_change: number; decided_by: string }>(
      "select a.status, l.reason_code, l.qty_change, a.decided_by from public.stock_adjustments a join public.stock_adjustment_lines l on l.adjustment_id = a.id where l.batch_id = $1", [batchId]);
    expect(adj).toMatchObject({ status: "posted", reason_code: "count_correction", qty_change: -20, decided_by: ph.owner });
    expect((await admin("select 1 from public.stock_movements where batch_id = $1 and movement_type = 'adjustment_out'", [batchId])).length).toBe(1);
  });

  it("corrects the batch number and expiry date, with an audit record", async () => {
    const r = await rpc<Result>(ph.owner, "edit_product_stock", ph.paracetamol, JSON.stringify([{ batch_id: batchId, batch_number: "PCM-1A", expiry_date: "2031-12-31", qty: 80, was: 80 }]), null, null);
    expect(r).toMatchObject({ details_changed: 1, posted: 0, pending: 0 });
    const [b] = await batchesOf(ph.paracetamol, ph.branchId);
    expect([b!.batch_number, b!.expiry_date, b!.qty_on_hand]).toEqual(["PCM-1A", "2031-12-31", 80]);
    expect((await admin("select 1 from public.audit_events where entity_id = $1 and action = 'batch.details_changed'", [batchId])).length).toBe(1);
  });

  it("adds more stock as a new batch", async () => {
    const r = await rpc<Result>(ph.owner, "edit_product_stock", ph.paracetamol, "[]", { branch_id: ph.branchId, qty: 30, batch_number: "PCM-2", expiry_date: "2032-01-31" }, null);
    expect(r.added).toBe(30);
    expect((await batchesOf(ph.paracetamol, ph.branchId)).map((b) => [b.batch_number, b.qty_on_hand])).toEqual([["PCM-1A", 80], ["PCM-2", 30]]);
  });

  it("someone who cannot approve their own adjustments sends the change for approval", async () => {
    const officer = await addMember(ph, "inventory_officer", ph.branchId);
    const r = await rpc<Result>(officer, "edit_product_stock", ph.paracetamol, JSON.stringify([{ batch_id: batchId, qty: 70, was: 80 }]), null, null);
    expect(r).toMatchObject({ posted: 0, pending: 1 });
    expect((await batchesOf(ph.paracetamol, ph.branchId))[0]!.qty_on_hand).toBe(80);
  });

  it("refuses stale screens, bad quantities, other pharmacies' batches and people without rights; nothing is half-saved", async () => {
    await expectError(rpc(ph.owner, "edit_product_stock", ph.paracetamol, JSON.stringify([{ batch_id: batchId, qty: 10, was: 99 }]), null, null), /stock_changed_since_loaded/);
    await expectError(rpc(ph.owner, "edit_product_stock", ph.paracetamol, JSON.stringify([{ batch_id: batchId, qty: 1.5 }]), null, null), /invalid_quantity/);
    await expectError(rpc(ph.owner, "edit_product_stock", ph.paracetamol, JSON.stringify([{ batch_id: batchId, batch_number: "X-9", qty: 5, was: 99 }]), null, null), /stock_changed_since_loaded/);
    expect((await batchesOf(ph.paracetamol, ph.branchId))[0]!.batch_number).toBe("PCM-1A");
    await expectError(rpc(other.owner, "edit_product_stock", ph.paracetamol, JSON.stringify([{ batch_id: batchId, qty: 0 }]), null, null), /permission_denied/);
    const cashier = await addMember(ph, "cashier", ph.branchId);
    await expectError(rpc(cashier, "edit_product_stock", ph.paracetamol, JSON.stringify([{ batch_id: batchId, qty: 0 }]), null, null), /permission_denied/);
    const [ob] = await batchesOf(other.paracetamol, other.branchId).then(async (b) => b.length ? b : (await addStock(other.owner, other.branchId, [{ product_id: other.paracetamol, batch_number: "O-1", expiry_date: "2031-01-31", qty: 5, unit_cost: 1 }]), batchesOf(other.paracetamol, other.branchId)));
    await expectError(rpc(ph.owner, "edit_product_stock", ph.paracetamol, JSON.stringify([{ batch_id: ob!.id, qty: 0 }]), null, null), /invalid_batch/);
  });
});
