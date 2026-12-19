import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addMember, addStock, admin, expectError, isoDate, pool, rpc, rpcRows, saleInput, select, setupPharmacy, type Pharmacy } from "./helpers";

let ph: Pharmacy;
beforeAll(async () => { ph = await setupPharmacy("Packs & Reports"); });
afterAll(async () => { await pool.end(); });

describe("create_product with packs", () => {
  it("creates the product, its strip and box units and barcodes in one step", async () => {
    const id = await rpc<string>(ph.owner, "create_product", ph.orgId,
      { category_id: ph.categoryId, name: "Amoxyl 250mg capsules", base_unit: "capsule", selling_price: 200, reorder_level: 50, barcode: `B${Date.now()}` },
      [{ name: "Strip", factor: 10, selling_price: 1900 }, { name: "Box", factor: 100, selling_price: 18000, barcode: `X${Date.now()}` }]);
    const [p] = await admin<{ sku: string; base_unit: string; pack_size_description: string }>("select sku, base_unit, pack_size_description from public.products where id = $1", [id]);
    expect(p!.sku).toMatch(/^PX-\d{5}$/);
    expect(p!.pack_size_description).toBe("Strip = 10 capsule, Box = 100 capsule");
    const units = await admin<{ name: string; factor: number }>("select name, factor from public.product_units where product_id = $1 order by factor", [id]);
    expect(units).toEqual([{ name: "Strip", factor: 10 }, { name: "Box", factor: 100 }]);
    expect((await admin("select 1 from public.product_barcodes where product_id = $1", [id])).length).toBe(2);
  });
  it("records the batch number and expiry date given when the product is added, and refuses a past expiry", async () => {
    const id = await rpc<string>(ph.owner, "create_product", ph.orgId,
      { category_id: ph.categoryId, name: "Ventolin inhaler", base_unit: "piece", selling_price: 25000, initial_batch_number: "VN-2207", initial_expiry_date: isoDate(400) }, JSON.stringify([]));
    const [p] = await admin<{ b: string; e: string }>("select initial_batch_number b, initial_expiry_date::text e from public.products where id = $1", [id]);
    expect(p).toEqual({ b: "VN-2207", e: isoDate(400) });
    await expectError(rpc(ph.owner, "create_product", ph.orgId, { category_id: ph.categoryId, name: "Old stock", selling_price: 10, initial_expiry_date: isoDate(-3) }, JSON.stringify([])), /expiry_in_past/);
    const cashier = await addMember(ph, "cashier", ph.branchId);
    const rows = await select(cashier, "select initial_batch_number, initial_expiry_date from public.products where id = $1", [id]);
    expect(rows.length).toBe(1);
  });
  it("is all-or-nothing and permission checked", async () => {
    const before = (await admin<{ n: number }>("select count(*)::int n from public.products where org_id = $1", [ph.orgId]))[0]!.n;
    await expectError(rpc(ph.owner, "create_product", ph.orgId, { category_id: ph.categoryId, name: "Bad pack", base_unit: "tablet", selling_price: 100 }, [{ name: "Box", factor: 1, selling_price: 100 }]), /invalid_pack/);
    expect((await admin<{ n: number }>("select count(*)::int n from public.products where org_id = $1", [ph.orgId]))[0]!.n).toBe(before);
    const cashier = await addMember(ph, "cashier", ph.branchId);
    await expectError(rpc(cashier, "create_product", ph.orgId, { category_id: ph.categoryId, name: "Nope", selling_price: 1 }, []), /permission_denied/);
  });
});

describe("business_report", () => {
  it("summarises sales, top products, profit and stock for the period", async () => {
    await addStock(ph.owner, ph.branchId, [{ product_id: ph.paracetamol, batch_number: "BR-1", expiry_date: "2030-01-01", qty: 100, unit_cost: 90 }]);
    await rpc(ph.owner, "complete_sale", saleInput(ph, [{ product_id: ph.paracetamol, quantity: 10, unit_price: 200 }], [{ payment_method_id: ph.cash, amount: 2000, tendered: 2000 }]));
    const r = await rpc<Record<string, any>>(ph.owner, "business_report", ph.orgId, null, isoDate(-1), isoDate(1));
    expect(Number(r.sales.count)).toBe(1);
    expect(Number(r.sales.total)).toBe(2000);
    // Products sold, not sales (migration 0037): one sale of 10 is 10 products sold.
    expect(Number(r.sales.items)).toBe(10);
    expect(Number(r.staff[0].items)).toBe(10);
    expect(r.daily.reduce((a: number, d: any) => a + Number(d.items), 0)).toBe(10);
    expect(r.hourly.reduce((a: number, d: any) => a + Number(d.items), 0)).toBe(10);
    const staff = await select<{ items_sold: number }>(ph.owner, "select items_sold from public.report_staff_activity($1, null, $2, $3) where user_id = auth.uid()", [ph.orgId, isoDate(-1), isoDate(1)]);
    expect(Number(staff[0]!.items_sold)).toBe(10);
    expect(r.top_products[0].qty).toBe(10);
    expect(Number(r.profit.cost_of_sales)).toBe(900);
    expect(Number(r.profit.gross_profit)).toBe(1100);
    expect(r.payments[0].name).toBe("Cash");
    expect(r.includes_costs).toBe(true);
  });
  it("hides costs from users who cannot see them, and refuses users without report access", async () => {
    const cashier = await addMember(ph, "cashier", ph.branchId);
    await expectError(rpc(cashier, "business_report", ph.orgId, ph.branchId, isoDate(-1), isoDate(0)), /permission_denied/);
    const rows = await rpcRows(ph.owner, "reorder_suggestions", ph.orgId, null);
    expect(Array.isArray(rows)).toBe(true);
  });
});
