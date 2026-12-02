import { cacheDelete, cacheGet, cacheList, cachePut } from "./cache";

export type QueuedSale = {
  opId: string;
  orgId: string;
  branchId: string;
  userId: string;
  deviceId: string | null;
  createdAt: string;
  status: "attempting" | "pending" | "synced" | "rejected";
  payload: Record<string, unknown>;
  receiptNumber: string | null;
  total: number;
  method: string;
  lines: { name: string; quantity: number; unit: string; price: number; discount: number; total: number }[];
  error?: string | null;
};

export function queuedSaleKey(sale: Pick<QueuedSale, "orgId" | "branchId" | "opId">) {
  return `pos-outbox:${sale.orgId}:${sale.branchId}:${sale.opId}`;
}

export async function saveQueuedSale(sale: QueuedSale) {
  await cachePut(queuedSaleKey(sale), sale);
}

export async function removeQueuedSale(sale: QueuedSale) {
  await cacheDelete(queuedSaleKey(sale));
}

export async function listQueuedSales(orgId: string) {
  return (await cacheList<QueuedSale>(`pos-outbox:${orgId}:`)).map((row) => row.value);
}

export async function nextReceiptSequence(deviceId: string) {
  const key = `pos-sequence:${deviceId}`;
  const current = (await cacheGet<number>(key))?.value ?? 0;
  const next = current + 1;
  await cachePut(key, next);
  return next;
}
