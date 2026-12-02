import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Lab selections: favourites, shortlist, comparison set, notes and the preferred direction.
 * Saved to localStorage immediately and to the artifact database (`android-lab/state`) when the
 * page runs on claude.ai, so choices survive reloads and can be read back later.
 */
export interface LabState {
  favourites: string[];
  shortlist: string[];
  compare: string[];
  selected: string | null;
  selectedAt: string | null;
  notes: Record<string, string>;
  updatedAt: string;
}

const KEY = "pharmaxis-android-lab-v1";
const EMPTY: LabState = { favourites: [], shortlist: [], compare: [], selected: null, selectedAt: null, notes: {}, updatedAt: new Date(0).toISOString() };

type DocRef = { get(): Promise<{ exists: boolean; data(): Record<string, unknown> | undefined }>; set(d: Record<string, unknown>): Promise<void> };
type Db = { doc(path: string): DocRef };
type ClaudeWin = { claude?: { use?: (n: string) => Promise<unknown> } };

function readLocal(): LabState {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...EMPTY, ...(JSON.parse(raw) as Partial<LabState>) } : EMPTY;
  } catch {
    return EMPTY;
  }
}

function writeLocal(s: LabState) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
}

export type SyncStatus = "local" | "connecting" | "synced" | "saving" | "error";

export function useLabStore() {
  const [state, setState] = useState<LabState>(readLocal);
  const [sync, setSync] = useState<SyncStatus>("local");
  const db = useRef<DocRef | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<LabState>(state);
  const writing = useRef(false);
  const dirty = useRef(false);

  /** One write at a time to `lab/state`; a change made during a write is sent once it finishes. */
  const flush = useCallback(async () => {
    const ref = db.current;
    if (!ref) return;
    if (writing.current) { dirty.current = true; return; }
    writing.current = true;
    try {
      do {
        dirty.current = false;
        setSync("saving");
        await ref.set(latest.current as unknown as Record<string, unknown>);
      } while (dirty.current);
      setSync("synced");
    } catch {
      setSync("error");
    } finally {
      writing.current = false;
    }
  }, []);

  useEffect(() => {
    const use = (window as unknown as ClaudeWin).claude?.use;
    if (!use) return;
    setSync("connecting");
    let cancelled = false;
    const giveUp = setTimeout(() => !cancelled && !db.current && setSync("local"), 10000);
    use("db").then(async (ns) => {
      clearTimeout(giveUp);
      if (cancelled || !ns) { setSync("local"); return; }
      const ref = (ns as Db).doc("android-lab/state");
      try {
        const snap = await ref.get();
        if (cancelled) return;
        db.current = ref;
        const remote = snap.exists ? ({ ...EMPTY, ...(snap.data() as Partial<LabState>) } as LabState) : null;
        const local = latest.current;
        if (remote && remote.updatedAt > local.updatedAt) {
          latest.current = remote;
          writeLocal(remote);
          setState(remote);
          setSync("synced");
        } else if (local.updatedAt > EMPTY.updatedAt && (!remote || remote.updatedAt !== local.updatedAt)) {
          void flush();
        } else {
          setSync("synced");
        }
      } catch {
        setSync("error");
      }
    }).catch(() => setSync("local"));
    return () => { cancelled = true; clearTimeout(giveUp); };
  }, [flush]);

  const update = useCallback((fn: (s: LabState) => LabState) => {
    const next = { ...fn(latest.current), updatedAt: new Date().toISOString() };
    latest.current = next;
    writeLocal(next);
    setState(next);
    if (db.current) {
      setSync("saving");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 500);
    }
  }, [flush]);

  const toggle = useCallback((list: "favourites" | "shortlist", id: string) => update((s) => ({ ...s, [list]: s[list].includes(id) ? s[list].filter((x) => x !== id) : [...s[list], id] })), [update]);
  const toggleCompare = useCallback((id: string) => update((s) => ({ ...s, compare: s.compare.includes(id) ? s.compare.filter((x) => x !== id) : [...s.compare, id].slice(-4) })), [update]);
  const select = useCallback((id: string | null) => update((s) => ({ ...s, selected: id, selectedAt: id ? new Date().toISOString() : null, shortlist: id && !s.shortlist.includes(id) ? [...s.shortlist, id] : s.shortlist })), [update]);
  const setNote = useCallback((id: string, note: string) => update((s) => ({ ...s, notes: { ...s.notes, [id]: note } })), [update]);
  const clearCompare = useCallback(() => update((s) => ({ ...s, compare: [] })), [update]);

  return { state, sync, toggle, toggleCompare, select, setNote, clearCompare };
}
