import { describe, expect, it } from "vitest";
import { getSellableFefoBatches, resolveScannedProduct, type PosBatch } from "../src/lib/pos-workflow";

describe("mobile POS snapshot helpers", () => {
  it("excludes expired and restricted stock and orders eligible batches by FEFO", () => {
    const batches: PosBatch[] = [
      { id: "later", product_id: "p1", expiry_date: "2027-03-01", received_at: "2026-01-01", qty_on_hand: 3, status: "available" },
      { id: "expired", product_id: "p1", expiry_date: "2026-12-01", received_at: "2025-01-01", qty_on_hand: 5, status: "available" },
      { id: "quarantined", product_id: "p1", expiry_date: "2026-12-20", received_at: "2026-01-01", qty_on_hand: 2, status: "quarantined" },
      { id: "first", product_id: "p1", expiry_date: "2026-12-31", received_at: "2026-02-01", qty_on_hand: 2, status: "available" },
      { id: "other", product_id: "p2", expiry_date: "2026-12-30", received_at: "2026-01-01", qty_on_hand: 6, status: "available" },
    ];
    expect(getSellableFefoBatches(batches, "p1", "2026-12-01", 30).map((batch) => batch.id)).toEqual(["later"]);
    expect(getSellableFefoBatches(batches, "p1", "2026-12-01", 0).map((batch) => batch.id)).toEqual(["first", "later"]);
  });

  it("matches exact barcodes and falls back to a case-insensitive SKU", () => {
    const products = [{ id: "p1", sku: "PCM-500" }, { id: "p2", sku: "AMX-250" }];
    const barcodes = [{ barcode: "123456", product_id: "p2" }];
    expect(resolveScannedProduct(products, barcodes, "123456")?.id).toBe("p2");
    expect(resolveScannedProduct(products, barcodes, " pcm-500 ")?.id).toBe("p1");
    expect(resolveScannedProduct(products, barcodes, "missing")).toBeNull();
  });
});
