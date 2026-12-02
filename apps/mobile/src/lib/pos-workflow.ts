import { allocateFefo, isSellable, type BatchLike } from "@pharmaxis/core";

export interface PosBatch extends BatchLike {
  product_id: string;
  batch_number: string;
}

export interface ScanProduct {
  id: string;
  sku: string;
}

export interface ProductBarcode {
  barcode: string;
  product_id: string;
  unit_id?: string | null;
}

/** Apply the shared database-matching sellability and FEFO rules to one product's snapshot batches. */
export function getSellableFefoBatches(batches: readonly PosBatch[], productId: string, onDate: string, minDaysToExpiry = 0): PosBatch[] {
  const eligible = batches.filter((batch) => batch.product_id === productId && batch.qty_on_hand > 0 && isSellable(batch, onDate, minDaysToExpiry));
  const total = eligible.reduce((sum, batch) => sum + batch.qty_on_hand, 0);
  const order = allocateFefo(eligible, Math.max(1, total), onDate, { minDaysToExpiry }).allocations.map((allocation) => allocation.batchId);
  return [...eligible].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}

/** Resolve an exact barcode first, then an exact SKU for scanner and manual-code entry. */
export function resolveScannedProduct<T extends ScanProduct>(products: readonly T[], barcodes: readonly ProductBarcode[], rawCode: string): T | null {
  const code = rawCode.trim();
  if (!code) return null;
  const productId = barcodes.find((item) => item.barcode === code)?.product_id;
  return products.find((product) => product.id === productId) ?? products.find((product) => product.sku.toLowerCase() === code.toLowerCase()) ?? null;
}
