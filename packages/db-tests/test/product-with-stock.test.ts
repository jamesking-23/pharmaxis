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
      { category_id: ph.categoryId, name: "Stocked Capsules", base_unit: "capsule", selling_price: 200, default_purchase_price: 120, initial_batch_number: "BN-77", initial_expiry_date: "2031-01-31", requires_expiry: true },
      packs, { branch_id: ph.branchId, qty: 200 });
    const rows = await stockOf(id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ qty: 200, batch_number: "BN-77", expiry_date: "2031-01-31" });
    expect(Number(rows[0]!.unit_cost)).toBe(120);
    expect((await admin("select 1 from public.stock_movements where product_id = $1", [id])).length).toBe(1);
  });

  it("saves every field the Android form sends (type, brand, tax, notes, custom unit, no expiry)", async () => {
    const [tax] = await admin<{ id: string }>("insert into public.tax_rates (org_id, name, rate_pct) values ($1, 'VAT test', 18) returning id", [ph.orgId]);
    const [brand] = await admin<{ id: string }>("insert into public.product_brands (org_id, name) values ($1, 'Brand test') returning id", [ph.orgId]);
    const id = await rpc<string>(ph.owner, "create_product_with_stock", ph.orgId, { category_id: ph.categoryId,
      name: "Crepe Bandage", sku: "BND-01", kind: "medical_device", active_ingredients: null, generic_name: "", strength: "", dosage_form: "Bandage", base_unit: "roll",
      prescription_class: "none", selling_price: 3000, brand_id: brand!.id, tax_rate_id: tax!.id, notes: "Keep dry",
      initial_batch_number: null, initial_expiry_date: null, default_purchase_price: 2000, reorder_level: 5, reorder_quantity: 20, barcode: null, requires_expiry: false,
    }, JSON.stringify([{ name: "Box", factor: 12, selling_price: 33000 }]), { branch_id: ph.branchId, qty: 24 });
    const [p] = await admin<Record<string, unknown>>("select sku, kind, dosage_form, base_unit, brand_id, tax_rate_id, notes, reorder_quantity, requires_expiry from public.products where id = $1", [id]);
    expect(p).toEqual({ sku: "BND-01", kind: "medical_device", dosage_form: "Bandage", base_unit: "roll", brand_id: brand!.id, tax_rate_id: tax!.id, notes: "Keep dry", reorder_quantity: 20, requires_expiry: false });
    expect((await stockOf(id))[0]).toMatchObject({ qty: 24, batch_number: "OPENING", expiry_date: null });
  });

  it("works without stock, like create_product", async () => {
    const id = await rpc<string>(ph.owner, "create_product_with_stock", ph.orgId, { category_id: ph.categoryId, name: "No Stock Yet", base_unit: "tablet", selling_price: 50 }, packs, null);
    expect(await stockOf(id)).toHaveLength(0);
  });

  it("saves nothing when the stock cannot be posted", async () => {
    const count = async () => Number((await admin<{ n: string }>("select count(*) n from public.products where org_id = $1", [ph.orgId]))[0]!.n);
    const before = await count();
    await expectError(rpc(ph.owner, "create_product_with_stock", ph.orgId, { category_id: ph.categoryId, name: "Half Box", base_unit: "tablet", selling_price: 50 }, packs, { branch_id: ph.branchId, qty: 2.5 }), /invalid_quantity/);
    await expectError(rpc(ph.owner, "create_product_with_stock", ph.orgId, { category_id: ph.categoryId, name: "Wrong Branch", base_unit: "tablet", selling_price: 50 }, packs, { branch_id: other.branchId, qty: 5 }), /not_found/);
    expect(await count()).toBe(before);
  });

  it("the expiry date is optional when adding a product with stock, and when editing it", async () => {
    const id = await rpc<string>(ph.owner, "create_product_with_stock", ph.orgId, { category_id: ph.categoryId, name: "Expiry Unknown", base_unit: "tablet", selling_price: 50, requires_expiry: true }, packs, { branch_id: ph.branchId, qty: 10 });
    const [b] = await admin<{ id: string; expiry_date: string | null; qty_on_hand: number }>("select id, expiry_date::text, qty_on_hand from public.batches where product_id = $1", [id]);
    expect([b!.expiry_date, b!.qty_on_hand]).toEqual([null, 10]);
    // More stock without an expiry, then set and clear the expiry of a batch.
    await rpc(ph.owner, "edit_product_stock", id, "[]", { branch_id: ph.branchId, qty: 5 }, null);
    await rpc(ph.owner, "edit_product_stock", id, JSON.stringify([{ batch_id: b!.id, expiry_date: "2031-05-31" }]), null, null);
    await rpc(ph.owner, "edit_product_stock", id, JSON.stringify([{ batch_id: b!.id, expiry_date: "" }]), null, null);
    const rows = await admin<{ expiry_date: string | null }>("select expiry_date::text from public.batches where product_id = $1 order by qty_on_hand desc", [id]);
    expect(rows).toEqual([{ expiry_date: null }, { expiry_date: null }]);
  });

  it("is refused to users who cannot manage products", async () => {
    const cashier = await addMember(ph, "cashier", ph.branchId);
    await expectError(rpc(cashier, "create_product_with_stock", ph.orgId, { category_id: ph.categoryId, name: "Sneaky", base_unit: "tablet", selling_price: 50 }, packs, { branch_id: ph.branchId, qty: 5 }), /permission_denied/);
  });
});
