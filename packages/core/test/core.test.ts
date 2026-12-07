import { describe, expect, it } from "vitest";
import {
  allocateFefo,
  allocateOffline,
  computeCart,
  computeLine,
  expiryState,
  formatMoney,
  formatOfflineReceiptNumber,
  hasPermission,
  isSellable,
  nextRetryDelayMs,
  offlineAvailable,
  parseCsvObjects,
  parseDbError,
  round2,
  saleSchema,
  toCsv,
  validatePayments,
  type BatchLike,
} from "../src/index";

describe("money", () => {
  it("rounds half away from zero like PostgreSQL", () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(2.675)).toBe(2.68);
    expect(round2(-1.005)).toBe(-1.01);
    expect(round2(0.1 + 0.2)).toBe(0.3);
  });
  it("formats UGX without decimals", () => {
    expect(formatMoney(12500, "UGX")).toBe("UGX 12,500");
    expect(formatMoney(null)).toBe("—");
  });
});

describe("sale calculation (mirrors complete_sale)", () => {
  it("computes discounts and inclusive/exclusive tax", () => {
    expect(computeLine({ quantity: 3, unitPrice: 1000, discountAmount: 300 })).toEqual({ gross: 3000, discount: 300, net: 2700, tax: 0, lineTotal: 2700 });
    const incl = computeLine({ quantity: 1, unitPrice: 1180, taxRatePct: 18, taxInclusive: true });
    expect(incl.tax).toBe(180);
    expect(incl.lineTotal).toBe(1180);
    const excl = computeLine({ quantity: 1, unitPrice: 1000, taxRatePct: 18, taxInclusive: false });
    expect(excl.tax).toBe(180);
    expect(excl.lineTotal).toBe(1180);
  });
  it("rejects invalid quantities and discounts", () => {
    expect(() => computeLine({ quantity: 0, unitPrice: 1 })).toThrow();
    expect(() => computeLine({ quantity: 1.5, unitPrice: 1 })).toThrow();
    expect(() => computeLine({ quantity: 1, unitPrice: 100, discountAmount: 101 })).toThrow();
  });
  it("sums carts without floating point drift", () => {
    const cart = computeCart(Array.from({ length: 10 }, () => ({ quantity: 1, unitPrice: 0.1 })));
    expect(cart.total).toBe(1);
  });
  it("validates split payments and change", () => {
    expect(validatePayments(1000, [{ kind: "cash", amount: 600, tendered: 1000 }, { kind: "mobile_money", amount: 400, reference: "X" }])).toMatchObject({ ok: true, change: 400, remaining: 0 });
    expect(validatePayments(1000, [{ kind: "cash", amount: 900 }]).ok).toBe(false);
    expect(validatePayments(1000, [{ kind: "mobile_money", amount: 1000, requiresReference: true }]).errors[0]).toMatch(/reference/);
  });
});

const batches: BatchLike[] = [
  { id: "late", expiry_date: "2027-12-31", qty_on_hand: 10, status: "available", received_at: "2026-01-01" },
  { id: "early", expiry_date: "2027-01-31", qty_on_hand: 3, status: "available", received_at: "2026-02-01" },
  { id: "expired", expiry_date: "2026-11-01", qty_on_hand: 50, status: "available" },
  { id: "recalled", expiry_date: "2027-01-01", qty_on_hand: 50, status: "recalled" },
];

describe("FEFO", () => {
  it("allocates earliest sellable expiry first and skips expired/recalled", () => {
    expect(allocateFefo(batches, 5, "2026-11-29")).toEqual({ allocations: [{ batchId: "early", qty: 3 }, { batchId: "late", qty: 2 }], shortfall: 0 });
  });
  it("reports shortfall", () => {
    const r = allocateFefo(batches, 20, "2026-11-29");
    expect(r.shortfall).toBe(7);
    expect(r.allocations.at(-1)).toEqual({ batchId: null, qty: 7 });
  });
  it("honours preferred batch and minimum shelf life", () => {
    expect(allocateFefo(batches, 1, "2026-11-29", { preferredBatchId: "late" }).allocations[0]!.batchId).toBe("late");
    expect(isSellable(batches[1]!, "2026-11-29", 90)).toBe(false);
    expect(isSellable({ status: "available", expiry_date: "2026-11-29" }, "2026-11-29")).toBe(false);
  });
  it("classifies expiry", () => {
    expect(expiryState("2026-12-10", "2026-11-29")).toBe("critical");
    expect(expiryState("2027-02-01", "2026-11-29")).toBe("approaching");
    expect(expiryState("2026-11-29", "2026-11-29")).toBe("expired");
    expect(expiryState(null, "2026-11-29")).toBe("none");
  });
});

describe("offline", () => {
  it("estimates local stock with device allocation share", () => {
    const r = offlineAvailable(batches, { early: 2 }, "2026-11-29", 50);
    // early: floor(3*0.5)=1 - 2 → 0; late: floor(10*0.5)=5
    expect(r.total).toBe(5);
    expect(allocateOffline(batches, { early: 3 }, 2, "2026-11-29").allocations).toEqual([{ batchId: "late", qty: 2 }]);
  });
  it("formats device receipt numbers and backs off", () => {
    expect(formatOfflineReceiptNumber("KLA", "D02", 45)).toBe("KLA-D02-000045");
    expect(nextRetryDelayMs(1, () => 0.5)).toBe(2000);
    expect(nextRetryDelayMs(20, () => 0.5)).toBe(300000);
  });
});

describe("permissions", () => {
  const grants = [
    { permission_code: "sales.create", branch_id: "b1" },
    { permission_code: "inventory.view", branch_id: null },
  ];
  it("checks branch-scoped and org-wide grants", () => {
    expect(hasPermission(grants, "sales.create", "b1")).toBe(true);
    expect(hasPermission(grants, "sales.create", "b2")).toBe(false);
    expect(hasPermission(grants, "inventory.view", "b2")).toBe(true);
    expect(hasPermission(grants, "sales.create")).toBe(false);
  });
});

describe("errors", () => {
  it("maps database tokens to friendly messages", () => {
    expect(parseDbError({ message: "insufficient_stock: 3 units short" })).toMatchObject({ token: "insufficient_stock", detail: "3 units short" });
    expect(parseDbError(new Error("permission_denied: sales.refund required")).message).toMatch(/permission/);
    expect(parseDbError("TypeError: Failed to fetch").token).toBe("network");
  });
});

describe("csv", () => {
  it("round-trips and neutralises formulas", () => {
    const csv = toCsv([{ name: 'Para "500"', note: "=HYPERLINK(1)", qty: -5 }]);
    expect(csv).toContain(`"Para ""500"""`);
    expect(csv).toContain("'=HYPERLINK(1)");
    expect(csv).toContain("-5");
    expect(parseCsvObjects("SKU,Product Name\nP1,\"Para, 500\"\n")).toEqual([{ sku: "P1", product_name: "Para, 500" }]);
  });
});

describe("schemas", () => {
  it("validates sale input", () => {
    const ok = saleSchema.safeParse({
      client_txn_id: crypto.randomUUID(),
      branch_id: crypto.randomUUID(),
      items: [{ product_id: crypto.randomUUID(), quantity: 2, unit_price: 100 }],
      payments: [{ payment_method_id: crypto.randomUUID(), amount: 200 }],
    });
    expect(ok.success).toBe(true);
    expect(saleSchema.safeParse({ items: [] }).success).toBe(false);
  });
});

describe("form schemas treat blank fields correctly", () => {
  it("accepts a product with blank optional numbers", async () => {
    const { productSchema } = await import("../src/schemas");
    const r = productSchema.safeParse({ sku: "X1", name: "Test product", selling_price: "150", default_purchase_price: "", reorder_level: "", reorder_quantity: "", base_unit: "tablet", kind: "medicine", prescription_class: "none", category_id: "8f2a6c1e-4b3d-4e5f-9a7b-1c2d3e4f5a6b", brand_id: "", tax_rate_id: "" });
    expect(r.success).toBe(true);
    expect(r.data?.default_purchase_price).toBeUndefined();
    expect(r.data?.reorder_level).toBe(0);
  });
  it("requires a category", async () => {
    const { productSchema } = await import("../src/schemas");
    const r = productSchema.safeParse({ sku: "X1", name: "Test product", selling_price: "150", base_unit: "tablet", category_id: "" });
    expect(r.success).toBe(false);
    expect(r.error?.issues.find((i) => i.path[0] === "category_id")?.message).toBe("Choose a category");
  });
  it("rejects a blank required price", async () => {
    const { productSchema } = await import("../src/schemas");
    expect(productSchema.safeParse({ sku: "X1", name: "Test product", selling_price: "" }).success).toBe(false);
  });
});
