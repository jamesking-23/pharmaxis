import * as SQLite from "expo-sqlite";
import { isOnline } from "./network";

/**
 * Read-only offline cache. The Android app shows the last data it fetched when
 * the network is unavailable, always labelled with the time it was retrieved.
 * It never queues writes: approvals and other changes require a connection.
 */
let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

function db() {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync("pharmaxis-cache.db").then(async (d) => {
      await d.execAsync("PRAGMA journal_mode = WAL; CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL, fetched_at TEXT NOT NULL);");
      return d;
    });
  }
  return dbPromise;
}

export async function cachePut(key: string, value: unknown) {
  const d = await db();
  await d.runAsync("INSERT OR REPLACE INTO cache (key, value, fetched_at) VALUES (?, ?, ?)", key, JSON.stringify(value), new Date().toISOString());
}

export async function cacheGet<T>(key: string): Promise<{ value: T; fetchedAt: string } | null> {
  const d = await db();
  const row = await d.getFirstAsync<{ value: string; fetched_at: string }>("SELECT value, fetched_at FROM cache WHERE key = ?", key);
  return row ? { value: JSON.parse(row.value) as T, fetchedAt: row.fetched_at } : null;
}

/** True when the entry exists and was fetched within maxAgeMs. */
export async function isFresh(key: string, maxAgeMs: number) {
  const d = await db();
  const row = await d.getFirstAsync<{ fetched_at: string }>("SELECT fetched_at FROM cache WHERE key = ?", key);
  return !!row && Date.now() - new Date(row.fetched_at).getTime() < maxAgeMs;
}

export async function cacheClear() {
  const d = await db();
  // Pending POS writes belong to a terminal transaction, not the current UI session.
  // Preserve them across sign-out so a later authorised user can finish synchronisation.
  await d.runAsync("DELETE FROM cache WHERE key NOT LIKE 'pos-outbox:%' AND key NOT LIKE 'pos-sequence:%' AND key NOT LIKE 'pos-device:%' AND key NOT LIKE 'pref:%'");
}

export async function cacheDelete(key: string) {
  const d = await db();
  await d.runAsync("DELETE FROM cache WHERE key = ?", key);
}

export async function cacheList<T>(prefix: string): Promise<{ key: string; value: T; fetchedAt: string }[]> {
  const d = await db();
  const rows = await d.getAllAsync<{ key: string; value: string; fetched_at: string }>("SELECT key, value, fetched_at FROM cache WHERE key LIKE ? ORDER BY fetched_at DESC", `${prefix.replace(/[\\%_]/g, "\\$&")}%`);
  return rows.map((row) => ({ key: row.key, value: JSON.parse(row.value) as T, fetchedAt: row.fetched_at }));
}

/** Fetch with cache fallback: returns live data when possible, otherwise the last cached copy. */
export async function fetchCached<T>(key: string, load: () => Promise<T>): Promise<{ value: T; fetchedAt: string; live: boolean }> {
  // Known offline: answer from the cache at once instead of waiting for requests to time out.
  if (!isOnline()) {
    const cached = await cacheGet<T>(key);
    if (cached) return { ...cached, live: false };
  }
  try {
    const value = await load();
    await cachePut(key, value);
    return { value, fetchedAt: new Date().toISOString(), live: true };
  } catch (e) {
    const cached = await cacheGet<T>(key);
    if (cached) return { ...cached, live: false };
    throw e;
  }
}
