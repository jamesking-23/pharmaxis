/**
 * Inventory rules shared by every client. The database enforces the same rules
 * (app.batch_is_sellable, app.allocate_fefo); clients use these to predict
 * outcomes offline and to render accurate warnings.
 */
export type BatchStatus = "available" | "quarantined" | "recalled" | "damaged" | "disposed";

export interface BatchLike {
  id: string;
  expiry_date: string | null; // YYYY-MM-DD
  received_at?: string | null;
  qty_on_hand: number;
  status: BatchStatus;
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Local business date (YYYY-MM-DD) in a timezone, defaulting to Africa/Kampala. */
export function businessDate(at: Date = new Date(), timeZone = "Africa/Kampala"): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Sellable = available and expiring strictly after (date + minimum shelf-life days). */
export function isSellable(batch: Pick<BatchLike, "status" | "expiry_date">, onDate: string, minDaysToExpiry = 0): boolean {
  if (batch.status !== "available") return false;
  if (!batch.expiry_date) return true;
  return batch.expiry_date > addDays(onDate, minDaysToExpiry);
}

export interface Allocation {
  batchId: string | null; // null = shortfall
  qty: number;
}

/**
 * First-Expiry-First-Out allocation. The preferred batch (scanned/selected) is used
 * first if sellable. Returns a trailing null allocation when stock is insufficient.
 */
export function allocateFefo(
  batches: readonly BatchLike[],
  qty: number,
  onDate: string,
  opts: { minDaysToExpiry?: number; preferredBatchId?: string | null } = {},
): { allocations: Allocation[]; shortfall: number } {
  if (!Number.isInteger(qty) || qty <= 0) throw new Error("Quantity must be a positive whole number");
  const eligible = batches
    .filter((b) => b.qty_on_hand > 0 && isSellable(b, onDate, opts.minDaysToExpiry ?? 0))
    .sort((a, b) => {
      if (opts.preferredBatchId) {
        if (a.id === opts.preferredBatchId) return -1;
        if (b.id === opts.preferredBatchId) return 1;
      }
      const ea = a.expiry_date ?? "9999-12-31";
      const eb = b.expiry_date ?? "9999-12-31";
      if (ea !== eb) return ea < eb ? -1 : 1;
      return (a.received_at ?? "").localeCompare(b.received_at ?? "");
    });
  const allocations: Allocation[] = [];
  let remaining = qty;
  for (const b of eligible) {
    if (remaining === 0) break;
    const take = Math.min(remaining, b.qty_on_hand);
    allocations.push({ batchId: b.id, qty: take });
    remaining -= take;
  }
  if (remaining > 0) allocations.push({ batchId: null, qty: remaining });
  return { allocations, shortfall: remaining };
}

export type ExpiryState = "none" | "ok" | "approaching" | "critical" | "expired";

export function expiryState(expiry: string | null, today: string, alertDays = 90, criticalDays = 30): ExpiryState {
  if (!expiry) return "none";
  if (expiry <= today) return "expired";
  if (expiry <= addDays(today, criticalDays)) return "critical";
  if (expiry <= addDays(today, alertDays)) return "approaching";
  return "ok";
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86_400_000);
}

export function sellableQuantity(batches: readonly BatchLike[], onDate: string, minDaysToExpiry = 0): number {
  return batches.filter((b) => isSellable(b, onDate, minDaysToExpiry)).reduce((s, b) => s + b.qty_on_hand, 0);
}
