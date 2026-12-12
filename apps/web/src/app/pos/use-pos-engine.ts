"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/env";
import { getMeta, posDb, setMeta, type PosDb } from "@/pos/db";
import { outboxCounts, pushOutbox, refreshSnapshot, requestPersistentStorage } from "@/pos/engine";

export interface DeviceInfo { id: string; code: string; name: string; offline_allocation_pct: number }

export interface EngineState {
  db: PosDb;
  ready: boolean;
  online: boolean;
  snapshotAt: string | null;
  pending: number;
  rejected: number;
  lastSync: string | null;
  syncing: boolean;
  device: DeviceInfo | null;
  storage: { persisted: boolean; usage?: number; quota?: number } | null;
  error: string | null;
  version: number;
}

async function ping(): Promise<boolean> {
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 6000);
    const r = await fetch(`${SUPABASE_URL}/auth/v1/health`, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY }, cache: "no-store", signal: ctl.signal });
    clearTimeout(t);
    return r.ok;
  } catch {
    return false;
  }
}

export function usePosEngine(orgId: string, branchId: string) {
  const db = useMemo(() => posDb(orgId, branchId), [orgId, branchId]);
  const [s, setS] = useState<EngineState>({ db, ready: false, online: true, snapshotAt: null, pending: 0, rejected: 0, lastSync: null, syncing: false, device: null, storage: null, error: null, version: 0 });
  const busy = useRef(false);
  const patch = useCallback((p: Partial<EngineState>) => setS((x) => ({ ...x, ...p })), []);

  const refreshCounts = useCallback(async () => {
    const c = await outboxCounts(db);
    patch({ pending: c.pending, rejected: c.rejected, lastSync: (await getMeta<string>(db, "last_sync_success")) ?? null });
  }, [db, patch]);

  const sync = useCallback(
    async (opts: { force?: boolean; snapshot?: boolean } = {}) => {
      if (busy.current) return;
      busy.current = true;
      patch({ syncing: true });
      try {
        const reachable = await ping();
        patch({ online: reachable });
        if (!reachable) return;
        const sb = getBrowserSupabase();
        let device = await getMeta<DeviceInfo>(db, "device");
        if (!device && !(await getMeta<boolean>(db, "device_revoked"))) {
          // Every terminal registers itself the first time it syncs, so it can sell offline later.
          const { data, error } = await sb.rpc("ensure_pos_device", { p_branch: branchId, p_platform: "pwa", p_name: terminalName(), p_user_agent: navigator.userAgent.slice(0, 200) });
          if (error) {
            if (/device_revoked/.test(error.message)) await setMeta(db, "device_revoked", true);
          } else if (data) {
            const r = data as unknown as { id: string; code: string; name: string; offline_allocation_pct: number };
            device = { id: r.id, code: r.code, name: r.name, offline_allocation_pct: Number(r.offline_allocation_pct) };
            await setMeta(db, "device", device);
            patch({ device });
          }
        }
        if (device) {
          // Keep device status current (revocation, allocation share).
          const { data: dev } = await sb.from("devices").select("id, code, name, status, offline_allocation_pct").eq("id", device.id).maybeSingle();
          if (dev && dev.status !== "active") {
            await setMeta(db, "device", null);
            await setMeta(db, "device_revoked", true);
            patch({ device: null, error: "This terminal's registration was revoked. Offline selling is disabled." });
          } else if (dev) {
            const d = { id: dev.id, code: dev.code, name: dev.name, offline_allocation_pct: Number(dev.offline_allocation_pct) };
            await setMeta(db, "device", d);
            patch({ device: d });
          }
          const res = await pushOutbox(db, sb, device.id, opts.force);
          if (res.networkError && /device_revoked|invalid_device/.test(res.networkError)) patch({ error: res.networkError });
          // Confirmed offline sales are now in the central stock: refresh the local picture.
          if (res.applied + res.duplicates > 0) opts = { ...opts, snapshot: true };
        }
        const snapAt = await getMeta<string>(db, "snapshot_at");
        const stale = !snapAt || Date.now() - Date.parse(snapAt) > 2 * 60_000;
        if (opts.snapshot || stale) {
          const counts = await outboxCounts(db);
          // Only replace the local stock picture once local sales are confirmed, so estimates stay correct.
          if (counts.pending === 0 || !snapAt) {
            const snap = await refreshSnapshot(db, sb, branchId);
            patch({ snapshotAt: snap.generated_at, version: Date.now() });
          }
        }
        patch({ error: null });
      } catch (e) {
        patch({ error: e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e) });
      } finally {
        busy.current = false;
        await refreshCounts();
        patch({ syncing: false });
      }
    },
    [db, branchId, patch, refreshCounts],
  );

  useEffect(() => {
    let alive = true;
    (async () => {
      const [snapshotAt, device, storage] = await Promise.all([getMeta<string>(db, "snapshot_at"), getMeta<DeviceInfo>(db, "device"), requestPersistentStorage()]);
      if (!alive) return;
      patch({ ready: true, snapshotAt: snapshotAt ?? null, device: device ?? null, storage, online: navigator.onLine });
      await refreshCounts();
      // Always fetch fresh product and stock data when the POS opens (new products, receipts, sales elsewhere).
      await sync({ snapshot: true });
    })();
    const onOnline = () => sync({ force: true });
    const onOffline = () => patch({ online: false });
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    const interval = setInterval(() => sync(), 30_000);
    const onVisible = () => document.visibilityState === "visible" && sync({ snapshot: true });
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(interval);
    };
  }, [db, patch, refreshCounts, sync]);

  const setDevice = useCallback(async (d: DeviceInfo | null) => {
    await setMeta(db, "device", d);
    if (d) await setMeta(db, "device_revoked", false);
    patch({ device: d });
  }, [db, patch]);

  return { ...s, sync, refreshCounts, setDevice, patch };
}

/** A readable default name for a terminal that registers itself, e.g. "Chrome on Windows". */
function terminalName(): string {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /CrOS/.test(ua) ? "ChromeOS" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} on ${os}` : browser;
}
