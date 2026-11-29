import { allocateFefo, isSellable, type BatchLike } from "./inventory";

/**
 * Offline-first sync protocol shared by the PWA and Android clients.
 *
 * Every operation created on a device has a client-generated UUID (op_id) that is
 * also the server idempotency key (sales.client_txn_id). Operations are persisted
 * to durable local storage BEFORE the UI reports success, and are pushed in order
 * with public.sync_push. Retrying is always safe.
 */
export type OutboxStatus = "pending" | "syncing" | "applied" | "duplicate" | "rejected";

export interface OutboxOp<TPayload = unknown> {
  op_id: string;
  type: "sale.complete" | "refund.create";
  payload: TPayload;
  created_at: string;
  device_id: string;
  branch_id: string;
  user_id: string;
  status: OutboxStatus;
  attempts: number;
  last_error?: string | null;
  last_attempt_at?: string | null;
  server_result?: unknown;
}

export interface SyncOpResult {
  op_id: string;
  status: "applied" | "duplicate" | "rejected";
  result?: { sale_id?: string; sale_number?: string; conflicts?: { kind: string; details?: unknown }[] };
  error?: string;
  code?: string;
}

/** Exponential backoff with jitter, capped at 5 minutes. */
export function nextRetryDelayMs(attempts: number, random = Math.random): number {
  const base = Math.min(300_000, 2_000 * 2 ** Math.max(0, attempts - 1));
  return Math.round(base * (0.75 + random() * 0.5));
}

/** Errors that will never succeed on retry (validation/permission), vs transient ones. */
export function isPermanentSyncError(code?: string | null): boolean {
  if (!code) return false;
  return ["22023", "42501", "P0002", "28000"].includes(code) || code === "P0001";
}

/** Device receipt numbers: {BRANCH}-{DEVICE}-{SEQ} e.g. KLA-D02-000123. Unique per device. */
export function formatOfflineReceiptNumber(branchCode: string, deviceCode: string, seq: number): string {
  return `${branchCode}-${deviceCode}-${String(seq).padStart(6, "0")}`;
}

/**
 * Local stock estimate while offline: snapshot quantity minus quantities already sold
 * on this device since the snapshot, limited to this device's allocation share when a
 * branch splits offline stock between devices. This is an ESTIMATE, never presented
 * as the central stock figure.
 */
export function offlineAvailable(
  batches: readonly BatchLike[],
  locallySoldByBatch: Record<string, number>,
  onDate: string,
  allocationPct = 100,
  minDaysToExpiry = 0,
): { total: number; byBatch: BatchLike[] } {
  const byBatch = batches.map((b) => {
    const share = Math.floor((b.qty_on_hand * allocationPct) / 100);
    return { ...b, qty_on_hand: Math.max(0, share - (locallySoldByBatch[b.id] ?? 0)) };
  });
  const total = byBatch.filter((b) => isSellable(b, onDate, minDaysToExpiry)).reduce((s, b) => s + b.qty_on_hand, 0);
  return { total, byBatch };
}

/** Allocate against the local estimate; returns the preferred batch for the server. */
export function allocateOffline(
  batches: readonly BatchLike[],
  locallySoldByBatch: Record<string, number>,
  qty: number,
  onDate: string,
  allocationPct = 100,
  minDaysToExpiry = 0,
) {
  const { byBatch } = offlineAvailable(batches, locallySoldByBatch, onDate, allocationPct, minDaysToExpiry);
  return allocateFefo(byBatch, qty, onDate, { minDaysToExpiry });
}

export const SNAPSHOT_MAX_AGE_HOURS = 24;

export function snapshotAgeHours(generatedAt: string, now = new Date()): number {
  return (now.getTime() - Date.parse(generatedAt)) / 3_600_000;
}
