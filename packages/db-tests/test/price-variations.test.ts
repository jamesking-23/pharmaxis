import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addMember, admin, expectError, pool, randomUUID, rpc, select, setupPharmacy, type Pharmacy } from "./helpers";

let ph: Pharmacy;
let other: Pharmacy;
let a: string;
let b: string;
const priceOf = async (id: string) => Number((await admin<{ p: string }>("select selling_price p from public.products where id = $1", [id]))[0]!.p);
const unitPrices = async (id: string) => (await admin<{ name: string; p: string }>("select name, selling_price p from public.product_units where product_id = $1 order by factor", [id])).map((u) => [u.name, Number(u.p)]);

beforeAll(async () => {
  ph = await setupPharmacy("Price Variations");
  other = await setupPharmacy("Other Pharmacy");
  a = await rpc<string>(ph.owner, "create_product", ph.orgId, { category_id: ph.categoryId, name: "Variation A", base_unit: "tablet", selling_price: 155 }, JSON.stringify([{ name: "Strip", factor: 10, selling_price: 1500 }, { name: "Box", factor: 100, selling_price: 14000 }]));
  b = await rpc<string>(ph.owner, "create_product", ph.orgId, { category_id: ph.categoryId, name: "Variation B", base_unit: "bottle", selling_price: 5000 }, JSON.stringify([]));
});
afterAll(async () => { await pool.end(); });

describe("bulk_adjust_prices", () => {
  it("raises the ticked products' base and pack prices, rounded for the currency, and leaves the rest", async () => {
    const r = await rpc<{ status: string; updated: number }>(ph.owner, "bulk_adjust_prices", ph.orgId, randomUUID(), 10, [a], null);
    expect(r).toEqual({ status: "applied", updated: 1 });
    expect(await priceOf(a)).toBe(171); // 170.5 → whole shillings
    expect(await unitPrices(a)).toEqual([["Strip", 1650], ["Box", 15400]]);
    expect(await priceOf(b)).toBe(5000);
  });

  it("lowers prices and records the change once per request id", async () => {
    const req = randomUUID();
    await rpc(ph.owner, "bulk_adjust_prices", ph.orgId, req, -20, [b], null);
    const again = await rpc<{ status: string; updated: number }>(ph.owner, "bulk_adjust_prices", ph.orgId, req, -20, [b], null);
    expect(again).toEqual({ status: "duplicate", updated: 1 });
    expect(await priceOf(b)).toBe(4000);
    const [row] = await admin<{ pct: string; product_count: number; created_by: string }>("select pct, product_count, created_by from public.price_adjustments where id = $1", [req]);
    expect(Number(row!.pct)).toBe(-20);
    expect(row!.created_by).toBe(ph.owner);
    expect((await admin("select 1 from public.audit_events where entity_id = $1 and action = 'product.prices_adjusted'", [req])).length).toBe(1);
    expect((await admin("select 1 from public.product_price_history where product_id = $1", [b])).length).toBeGreaterThan(0);
  });

  it("never touches another pharmacy's products", async () => {
    const before = await priceOf(other.paracetamol);
    await expectError(rpc(ph.owner, "bulk_adjust_prices", ph.orgId, randomUUID(), 50, [other.paracetamol], null), /no_products_selected/);
    expect(await priceOf(other.paracetamol)).toBe(before);
  });

  it("rejects bad percentages and users without products.manage", async () => {
    await expectError(rpc(ph.owner, "bulk_adjust_prices", ph.orgId, randomUUID(), 0, [a], null), /invalid_percentage/);
    await expectError(rpc(ph.owner, "bulk_adjust_prices", ph.orgId, randomUUID(), -100, [a], null), /invalid_percentage/);
    const cashier = await addMember(ph, "cashier", ph.branchId);
    await expectError(rpc(cashier, "bulk_adjust_prices", ph.orgId, randomUUID(), 5, [a], null), /permission_denied/);
    await expectError(rpc(other.owner, "bulk_adjust_prices", ph.orgId, randomUUID(), 5, [a], null), /permission_denied/);
  });

  it("history is readable by members only and cannot be written directly", async () => {
    expect((await select(ph.owner, "select id from public.price_adjustments where org_id = $1", [ph.orgId])).length).toBeGreaterThan(0);
    expect((await select(other.owner, "select id from public.price_adjustments where org_id = $1", [ph.orgId])).length).toBe(0);
    await expectError(select(ph.owner, "insert into public.price_adjustments (id, org_id, pct, product_count, created_by) values ($1, $2, 5, 1, $3)", [randomUUID(), ph.orgId, ph.owner]), /permission denied/);
    await expectError(select(null, "select public.bulk_adjust_prices($1, $2, 5, array[$3]::uuid[], null)", [ph.orgId, randomUUID(), a]), /permission denied/);
  });
});
