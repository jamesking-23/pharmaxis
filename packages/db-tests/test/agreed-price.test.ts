import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addMember, addStock, admin, expectError, pool, rpc, saleInput, setupPharmacy, type Pharmacy } from "./helpers";

type SaleResult = { sale_id: string; total: number };
let ph: Pharmacy;

beforeAll(async () => {
  ph = await setupPharmacy("Agreed Price");
  // Paracetamol: list 200, bought at 120. Amoxicillin: list 500, minimum 400, no cost.
  await admin("update public.products set default_purchase_price = 120 where id = $1", [ph.paracetamol]);
  await admin("update public.products set min_selling_price = 400, prescription_class = 'none' where id = $1", [ph.amoxicillin]);
  await addStock(ph.owner, ph.branchId, [
    { product_id: ph.paracetamol, batch_number: "AP-1", expiry_date: "2032-01-31", qty: 500, unit_cost: 120 },
    { product_id: ph.amoxicillin, batch_number: "AP-2", expiry_date: "2032-01-31", qty: 500, unit_cost: 300 },
  ]);
});
afterAll(async () => { await pool.end(); });

const sell = (user: string, item: { product_id: string; quantity: number; unit_price?: number; discount_amount?: number }, amount: number) =>
  rpc<SaleResult>(user, "complete_sale", saleInput(ph, [item], [{ payment_method_id: ph.momo, amount, reference: `R-${Math.random()}` }], { cash_session_id: null }));

describe("agreed price at the till", () => {
  it("lets a seller with discount permission charge an agreed lower price down to the minimum", async () => {
    const pharmacist = await addMember(ph, "pharmacist", ph.branchId);
    const ok = await sell(pharmacist, { product_id: ph.amoxicillin, quantity: 2, unit_price: 400 }, 800);
    expect(ok.total).toBe(800);
    const [line] = await admin<{ unit_price: string; price_overridden: boolean }>("select unit_price, price_overridden from public.sale_items where sale_id = $1", [ok.sale_id]);
    expect(Number(line!.unit_price)).toBe(400);
    await expectError(sell(pharmacist, { product_id: ph.amoxicillin, quantity: 1, unit_price: 399 }, 399), /price_below_minimum: .*lowest price is 400/);
    // A discount amount cannot get around the minimum either.
    await expectError(sell(pharmacist, { product_id: ph.amoxicillin, quantity: 10, unit_price: 410, discount_amount: 120 }, 3980), /price_below_minimum/);
  });

  it("uses the purchase cost as the floor when no minimum is set, without showing the cost", async () => {
    const pharmacist = await addMember(ph, "pharmacist", ph.branchId);
    // 160 is 20% off: allowed because the floor (cost 120) governs agreed prices, not the discount limit.
    expect((await sell(pharmacist, { product_id: ph.paracetamol, quantity: 1, unit_price: 160 }, 160)).total).toBe(160);
    const msg = await expectError(sell(pharmacist, { product_id: ph.paracetamol, quantity: 1, unit_price: 110 }, 110), /price_below_minimum/);
    expect(msg).not.toMatch(/120/);
  });

  it("refuses agreed prices from staff without discount or price-override permission", async () => {
    const cashier = await addMember(ph, "cashier", ph.branchId);
    await expectError(sell(cashier, { product_id: ph.amoxicillin, quantity: 1, unit_price: 450 }, 450), /price_override_not_permitted/);
  });

  it("lets owners go below the minimum", async () => {
    expect((await sell(ph.owner, { product_id: ph.amoxicillin, quantity: 1, unit_price: 350 }, 350)).total).toBe(350);
  });

  it("sends the minimum (not the cost) to the till", async () => {
    const snap = await rpc<{ products: { id: string; min_price: number | null; default_purchase_price?: unknown }[] }>(ph.owner, "get_pos_snapshot", ph.branchId);
    const amx = snap.products.find((p) => p.id === ph.amoxicillin)!;
    const pcm = snap.products.find((p) => p.id === ph.paracetamol)!;
    expect(Number(amx.min_price)).toBe(400);
    expect(pcm.min_price).toBeNull();
    expect(pcm.default_purchase_price).toBeUndefined();
  });

  it("saves the minimum when a product is created", async () => {
    const id = await rpc<string>(ph.owner, "create_product_with_stock", ph.orgId, { category_id: ph.categoryId, name: "Min Price Syrup", base_unit: "bottle", selling_price: 5000, min_selling_price: 4500 }, "[]", null);
    expect(Number((await admin<{ m: string }>("select min_selling_price m from public.products where id = $1", [id]))[0]!.m)).toBe(4500);
  });
});

describe("branch-limited administrator", () => {
  it("can create and edit products (the catalogue is organisation-wide)", async () => {
    const admin1 = await addMember(ph, "administrator", ph.branchId);
    const id = await rpc<string>(admin1, "create_product_with_stock", ph.orgId,
      { category_id: ph.categoryId, name: "Branch Admin Product", base_unit: "tablet", selling_price: 100, requires_expiry: false }, "[]", { branch_id: ph.branchId, qty: 10 });
    expect(id).toBeTruthy();
    await rpc(admin1, "edit_product_stock", id, "[]", null, null);
  });

  it("still cannot manage organisation settings or staff", async () => {
    const admin2 = await addMember(ph, "administrator", ph.branchId);
    await expectError(rpc(admin2, "create_staff_invitation", ph.orgId, "x@example.com", "X", [ph.roles.cashier], null), /permission_denied/);
  });
});
