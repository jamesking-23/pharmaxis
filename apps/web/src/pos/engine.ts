"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { nextRetryDelayMs, type OutboxOp, type SyncOpResult } from "@pharmaxis/core";
import { getMeta, setMeta, type LocalBatch, type LocalProduct, type PosDb } from "./db";

type Sb = SupabaseClient;

export interface Snapshot {
  generated_at: string;
  settings: Record<string, unknown> | null;
  products: Omit<LocalProduct, "search">[];
  units: { id: string; product_id: string; name: string; factor: number; selling_price: number; is_default_sale_unit: boolean }[];
  barcodes: { barcode: string; product_id: string; unit_id: string | null }[];
  batches: LocalBatch[];
  payment_methods: { id: string; code: string; name: string; kind: string; requires_reference: boolean }[];
}

/** A failure to reach the server (as opposed to the server rejecting the request). */
export function isNetworkError(err: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  const msg = err instanceof Error ? err.message : typeof err === "object" && err && "message" in err ? String((err as { message: unknown }).message) : String(err);
  return /Failed to fetch|NetworkError|fetch failed|Load failed|network|timeout|ECONN|AbortError/i.test(msg);
}

async function withTimeout<T>(p: PromiseLike<T>, ms: number): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([
    Promise.resolve(p).finally(() => clearTimeout(t)),
    new Promise<T>((_, rej) => {
      t = setTimeout(() => rej(new Error("timeout: server did not respond")), ms);
    }),
  ]);
}

/** Downloads everything the terminal needs to sell offline and replaces the local copy atomically. */
export async function refreshSnapshot(db: PosDb, sb: Sb, branchId: string): Promise<Snapshot> {
  const { data, error } = await withTimeout(sb.rpc("get_pos_snapshot", { p_branch: branchId }), 30_000);
  if (error) throw error;
  const snap = data as Snapshot;
  await db.transaction("rw", [db.products, db.units, db.barcodes, db.batches, db.paymentMethods, db.meta], async () => {
    await Promise.all([db.products.clear(), db.units.clear(), db.barcodes.clear(), db.batches.clear(), db.paymentMethods.clear()]);
    await db.products.bulkPut(
      snap.products.map((p) => ({
        ...p,
        search: [p.name, p.generic_name, p.sku, p.strength].filter(Boolean).join(" ").toLowerCase(),
      })),
    );
    await db.units.bulkPut(snap.units);
    await db.barcodes.bulkPut(snap.barcodes);
    await db.batches.bulkPut(snap.batches);
    await db.paymentMethods.bulkPut(snap.payment_methods as never);
    await setMeta(db, "snapshot_at", snap.generated_at);
    await setMeta(db, "settings", snap.settings);
  });
  return snap;
}

/** Quantities sold locally per batch that the server has not yet confirmed. */
export async function pendingSoldByBatch(db: PosDb): Promise<Record<string, number>> {
  const ops = await db.outbox.where("status").anyOf("pending", "syncing").toArray();
  const out: Record<string, number> = {};
  for (const op of ops) {
    const allocs = ((op.payload as { local_allocations?: { batch_id: string; qty: number }[] }).local_allocations ?? []) as { batch_id: string; qty: number }[];
    for (const a of allocs) out[a.batch_id] = (out[a.batch_id] ?? 0) + a.qty;
  }
  return out;
}

/** Applies a confirmed sale to the local batch copy so stock estimates stay current between snapshots. */
export async function applyLocalAllocations(db: PosDb, allocs: { batch_id: string; qty: number }[]) {
  await db.transaction("rw", db.batches, async () => {
    for (const a of allocs) {
      const b = await db.batches.get(a.batch_id);
      if (b) await db.batches.put({ ...b, qty_on_hand: Math.max(0, b.qty_on_hand - a.qty) });
    }
  });
}

export interface PushResult {
  applied: number;
  duplicates: number;
  rejected: number;
  networkError?: string;
}

/**
 * Pushes the outbox in creation order. Safe to call repeatedly and from several
 * tabs: a Web Lock serialises pushes, and every op is idempotent on the server.
 */
export async function pushOutbox(db: PosDb, sb: Sb, deviceId: string, force = false): Promise<PushResult> {
  const run = async (): Promise<PushResult> => {
    const result: PushResult = { applied: 0, duplicates: 0, rejected: 0 };
    const now = Date.now();
    const isDue = (op: OutboxOp) =>
      force || op.attempts === 0 || !op.last_attempt_at || now - Date.parse(op.last_attempt_at) >= nextRetryDelayMs(op.attempts, () => 0.5);
    // "syncing" ops left behind by a crash mid-push are retried too (the server deduplicates).
    const due = (await db.outbox.orderBy("created_at").toArray()).filter((op) => (op.status === "pending" || op.status === "syncing") && isDue(op));
    for (let i = 0; i < due.length; i += 25) {
      const chunk = due.slice(i, i + 25);
      const attemptAt = new Date().toISOString();
      await db.outbox.bulkPut(chunk.map((op) => ({ ...op, status: "syncing", last_attempt_at: attemptAt, attempts: op.attempts + 1 })));
      let res: SyncOpResult[];
      try {
        const { data, error } = await withTimeout(
          sb.rpc("sync_push", { p_device: deviceId, p_ops: chunk.map((op) => ({ op_id: op.op_id, type: op.type, payload: op.payload })) }),
          45_000,
        );
        if (error) throw error;
        res = data as SyncOpResult[];
      } catch (e) {
        const message = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
        // Leave ops pending for retry. A whole-request rejection (e.g. revoked device) is recorded on each op.
        await db.outbox.bulkPut(chunk.map((op) => ({ ...op, status: "pending", attempts: op.attempts + 1, last_attempt_at: attemptAt, last_error: message })));
        result.networkError = message;
        break;
      }
      await db.transaction("rw", [db.outbox, db.receipts], async () => {
        for (const r of res) {
          const op = chunk.find((c) => c.op_id === r.op_id);
          if (!op) continue;
          await db.outbox.put({ ...op, attempts: op.attempts + 1, last_attempt_at: attemptAt, status: r.status, last_error: r.error ?? null, server_result: r.result ?? null });
          const rec = await db.receipts.get(op.op_id);
          if (rec) await db.receipts.put({ ...rec, status: r.status === "rejected" ? "failed" : "synced", server_sale_id: r.result?.sale_id ?? null });
          if (r.status === "applied") result.applied++;
          else if (r.status === "duplicate") result.duplicates++;
          else result.rejected++;
        }
      });
    }
    await setMeta(db, "last_sync_attempt", new Date().toISOString());
    if (!result.networkError) await setMeta(db, "last_sync_success", new Date().toISOString());
    return result;
  };
  if (typeof navigator !== "undefined" && "locks" in navigator) {
    return (await navigator.locks.request(`pharmaxis-sync-${db.name}`, { ifAvailable: true }, async (lock) => (lock ? run() : { applied: 0, duplicates: 0, rejected: 0 }))) as PushResult;
  }
  return run();
}

/** Re-queue a rejected op (e.g. after an administrator fixed a permission). */
export async function retryOp(db: PosDb, opId: string) {
  const op = await db.outbox.get(opId);
  if (op) await db.outbox.put({ ...op, status: "pending", attempts: 0, last_error: null });
}

export async function outboxCounts(db: PosDb) {
  const [pending, rejected] = await Promise.all([db.outbox.where("status").anyOf("pending", "syncing").count(), db.outbox.where("status").equals("rejected").count()]);
  return { pending, rejected };
}

/** Per-device receipt sequence, persisted so numbers never repeat after restarts. */
export async function nextReceiptSeq(db: PosDb): Promise<number> {
  return db.transaction("rw", db.meta, async () => {
    const cur = (await getMeta<number>(db, "receipt_seq")) ?? 0;
    await setMeta(db, "receipt_seq", cur + 1);
    return cur + 1;
  });
}

/** Ask the browser not to evict our storage under pressure (best effort; reported to the user). */
export async function requestPersistentStorage(): Promise<{ persisted: boolean; usage?: number; quota?: number }> {
  if (typeof navigator === "undefined" || !navigator.storage) return { persisted: false };
  let persisted = (await navigator.storage.persisted?.()) ?? false;
  if (!persisted && navigator.storage.persist) persisted = await navigator.storage.persist();
  const est = await navigator.storage.estimate?.();
  return { persisted, usage: est?.usage, quota: est?.quota };
}
