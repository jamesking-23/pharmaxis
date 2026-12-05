import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addMember, admin, expectError, pool, rpc, setupPharmacy, type Pharmacy } from "./helpers";

let ph: Pharmacy;
let other: Pharmacy;
const packs = JSON.stringify([{ name: "Strip", factor: 10 }, { name: "Box", factor: 100 }]);
const stockOf = async (id: string) => admin<{ qty: number; batch_number: string; expiry_date: string | null; unit_cost: string }>(
  "select qty_on_hand qty, batch_number, expiry_date::text, unit_cost from public.batches where product_id = $1", [id]);

beforeAll(async () => {
  ph = await setupPharmacy("Product With Stock");
  other = await setupPharmacy("Other Stock Pharmacy");
});
afterAll(async () => { await pool.end(); });

describe("create_product_with_stock", () => {
  it("creates the product and posts its stock (in the smallest unit) through the ledger", async () => {
    const id = await rpc<string>(ph.owner, "create_product_with_stock", ph.orgId,
      { name: "Stocked Capsules", base_unit: "capsule", selling_price: 200, default_purchase_price: 120, initial_batch_number: "BN-77", initial_expiry_date: "2031-01-31", requires_expiry: true },
      packs, { branch_id: ph.branchId, qty: 200 });
    const rows = await stockOf(id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ qty: 200, batch_number: "BN-77", expiry_date: "2031-01-31" });
    expect(Number(rows[0]!.unit_cost)).toBe(120);
    expect((await admin("select 1 from public.stock_movements where product_id = $1", [id])).length).toBe(1);
  });

  it("works without stock, like create_product", async () => {
    const id = await rpc<string>(ph.owner, "create_product_with_stock", ph.orgId, { name: "No Stock Yet", base_unit: "tablet", selling_price: 50 }, packs, null);
    expect(await stockOf(id)).toHaveLength(0);
  });

  it("saves nothing when the stock cannot be posted", async () => {
    const count = async () => Number((await admin<{ n: string }>("select count(*) n from public.products where org_id = $1", [ph.orgId]))[0]!.n);
    const before = await count();
    await expectError(rpc(ph.owner, "create_product_with_stock", ph.orgId, { name: "Needs Expiry", base_unit: "tablet", selling_price: 50, requires_expiry: true }, packs, { branch_id: ph.branchId, qty: 10 }), /expiry_date_required/);
    await expectError(rpc(ph.owner, "create_product_with_stock", ph.orgId, { name: "Half Box", base_unit: "tablet", selling_price: 50 }, packs, { branch_id: ph.branchId, qty: 2.5 }), /invalid_quantity/);
    await expectError(rpc(ph.owner, "create_product_with_stock", ph.orgId, { name: "Wrong Branch", base_unit: "tablet", selling_price: 50 }, packs, { branch_id: other.branchId, qty: 5 }), /not_found/);
    expect(await count()).toBe(before);
  });

  it("is refused to users who cannot manage products", async () => {
    const cashier = await addMember(ph, "cashier", ph.branchId);
    await expectError(rpc(cashier, "create_product_with_stock", ph.orgId, { name: "Sneaky", base_unit: "tablet", selling_price: 50 }, packs, { branch_id: ph.branchId, qty: 5 }), /permission_denied/);
  });
});
