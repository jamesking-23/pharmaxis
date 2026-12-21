import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { isAuthRetryableFetchError, type Session } from "@supabase/supabase-js";
import { hasPermission, hasPermissionAnywhere, type Permission, type PermissionGrant } from "@pharmaxis/core";
import { supabase } from "./supabase";
import { secureStorage } from "./secure-storage";
import { cacheClear, cacheGet, cachePut } from "./cache";
import { isOnline, onConnectivityChange, useOnline } from "./network";

type CachedContext = { org: Org; grants: PermissionGrant[]; branches: Branch[]; orgs?: Org[] };

/** Initial branch: keep the current one if still allowed; org-wide users with several branches start on "All". */
function pickBranch(br: Branch[], gr: PermissionGrant[], cur: Branch | null) {
  const orgWide = gr.some((x) => x.branch_id === null);
  return br.find((x) => x.id === cur?.id) ?? (orgWide && br.length > 1 ? null : br[0] ?? null);
}

/**
 * The session saved on the device, read directly. Offline with an expired access token,
 * auth-js reports no session (it cannot refresh) but keeps it in storage; the app then runs
 * in read-only cached mode until the connection returns and the token refreshes.
 */
async function storedSession(): Promise<Session | null> {
  try {
    const key = (supabase.auth as unknown as { storageKey: string }).storageKey;
    const raw = await secureStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as Session) : null;
    return parsed?.access_token && parsed.refresh_token && parsed.user ? parsed : null;
  } catch {
    return null;
  }
}

export interface Org { id: string; name: string; currency_code: string; timezone: string; is_owner?: boolean }
export interface Branch { id: string; name: string; code: string }

interface Ctx {
  ready: boolean;
  /** Device connectivity (instant, from the OS). */
  online: boolean;
  session: Session | null;
  orgs: Org[];
  org: Org | null;
  branches: Branch[];
  branch: Branch | null;
  grants: PermissionGrant[];
  can: (p: Permission, branchId?: string | null) => boolean;
  canAnywhere: (p: Permission) => boolean;
  setBranch: (b: Branch | null) => void;
  setOrg: (o: Org) => void;
  refresh: () => Promise<void>;
  signOut: (opts?: { local?: boolean }) => Promise<void>;
}

const SessionContext = createContext<Ctx | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [org, setOrgState] = useState<Org | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branch, setBranchState] = useState<Branch | null>(null);
  const [grants, setGrants] = useState<PermissionGrant[]>([]);

  const online = useOnline();

  const restoreCached = useCallback(async () => {
    const cached = await cacheGet<CachedContext>("context");
    if (!cached) return false;
    const c = cached.value;
    setOrgs(c.orgs?.length ? c.orgs : [c.org]);
    setOrgState(c.org);
    setGrants(c.grants);
    setBranches(c.branches);
    setBranchState((cur) => pickBranch(c.branches, c.grants, cur));
    return true;
  }, []);

  /** Loads permissions and branches. Throws on any failure so callers fall back to the cached context. */
  const loadOrg = useCallback(async (o: Org, list?: Org[]) => {
    const [g, b] = await Promise.all([
      supabase.rpc("my_permissions", { p_org: o.id }),
      supabase.from("branches").select("id, name, code, status").eq("org_id", o.id).eq("status", "active").order("name"),
    ]);
    if (g.error) throw g.error;
    if (b.error) throw b.error;
    const gr = (g.data ?? []).map((x) => ({ permission_code: x.permission_code, branch_id: x.branch_id }));
    const orgWide = gr.some((x) => x.branch_id === null);
    const allowed = new Set(gr.map((x) => x.branch_id).filter(Boolean));
    const br = (b.data ?? []).filter((x) => orgWide || allowed.has(x.id)).map((x) => ({ id: x.id, name: x.name, code: x.code }));
    setGrants(gr);
    setBranches(br);
    setBranchState((cur) => pickBranch(br, gr, cur));
    await cachePut("context", { org: o, grants: gr, branches: br, orgs: list } satisfies CachedContext);
  }, []);

  const refresh = useCallback(async () => {
    // The locally stored session identifies the user without a network round trip.
    const { data: local } = await supabase.auth.getSession();
    const userId = local.session?.user.id;
    if (!userId) return;
    // Only the signed-in user's own memberships: owners can also read their staff's
    // memberships, which previously listed each pharmacy once per staff member.
    const [m, p] = await Promise.all([
      supabase.from("memberships").select("is_owner, organisations(id, name, currency_code, timezone)").eq("user_id", userId).eq("status", "active"),
      supabase.from("profiles").select("default_org_id").eq("id", userId).maybeSingle(),
    ]);
    if (m.error) throw m.error;
    if (p.error) throw p.error;
    const list = (m.data ?? []).filter((x) => x.organisations).map((x) => ({ ...(x.organisations as unknown as Org), is_owner: x.is_owner })).sort((a, b) => a.name.localeCompare(b.name));
    const chosen = list.find((o) => o.id === org?.id) ?? list.find((o) => o.id === p.data?.default_org_id) ?? list[0] ?? null;
    if (chosen) await loadOrg(chosen, list);
    setOrgs(list);
    setOrgState(chosen);
  }, [org?.id, loadOrg]);

  /** Live refresh when possible; otherwise (or on failure) the last saved context. */
  const refreshOrRestore = useCallback(async () => {
    if (!isOnline()) { await restoreCached(); return; }
    try {
      await refresh();
    } catch {
      await restoreCached();
    }
  }, [refresh, restoreCached]);

  useEffect(() => {
    void (async () => {
      const { data, error } = await supabase.auth.getSession();
      let s = data.session;
      if (!s && (error ? isAuthRetryableFetchError(error) : !isOnline())) s = await storedSession();
      setSession(s);
      if (s) {
        // Show the saved context immediately, then replace it with live data.
        await restoreCached();
        setReady(true);
        await refreshOrRestore();
      }
      setReady(true);
    })();
    // Ignore "no session" events other than an explicit sign-out: offline, auth-js can report a null
    // session while the stored one is still valid for read-only use.
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => { if (s || event === "SIGNED_OUT") setSession(s); });
    return () => sub.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Back online: refresh the token and reload the context (new arrays make screens reload their data).
  const refreshRef = useRef(refreshOrRestore);
  refreshRef.current = refreshOrRestore;
  useEffect(() => onConnectivityChange((on) => {
    if (!on) return;
    void supabase.auth.getSession().then(({ data }) => { if (data.session) { setSession(data.session); void refreshRef.current(); } });
  }), []);

  const value = useMemo<Ctx>(
    () => ({
      ready, online, session, orgs, org, branches, branch, grants,
      can: (p, branchId = branch?.id ?? null) => hasPermission(grants, p, branchId),
      canAnywhere: (p) => hasPermissionAnywhere(grants, p),
      setBranch: setBranchState,
      setOrg: (o) => {
        setOrgState(o);
        setBranchState(null);
        void loadOrg(o, orgs).catch(() => undefined);
        void supabase.rpc("set_default_organisation", { p_org: o.id });
      },
      refresh,
      signOut: async (opts) => {
        const { error } = await supabase.auth.signOut({ scope: opts?.local ? "local" : "global" });
        // Offline a global sign-out cannot reach the server and keeps the session; sign out on this device anyway.
        if (error) await supabase.auth.signOut({ scope: "local" });
        setSession(null);
        await cacheClear(); setOrgs([]); setOrgState(null); setGrants([]); setBranches([]); setBranchState(null);
      },
    }),
    [ready, online, session, orgs, org, branches, branch, grants, refresh, loadOrg],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const c = useContext(SessionContext);
  if (!c) throw new Error("useSession must be used inside SessionProvider");
  return c;
}
