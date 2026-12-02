import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { hasPermission, hasPermissionAnywhere, type Permission, type PermissionGrant } from "@pharmaxis/core";
import { supabase } from "./supabase";
import { cacheClear, cacheGet, cachePut } from "./cache";

export interface Org { id: string; name: string; currency_code: string; timezone: string }
export interface Branch { id: string; name: string; code: string }

interface Ctx {
  ready: boolean;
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

  const loadOrg = useCallback(async (o: Org) => {
    const [{ data: g }, { data: b }] = await Promise.all([
      supabase.rpc("my_permissions", { p_org: o.id }),
      supabase.from("branches").select("id, name, code, status").eq("org_id", o.id).eq("status", "active").order("name"),
    ]);
    const gr = (g ?? []).map((x) => ({ permission_code: x.permission_code, branch_id: x.branch_id }));
    const orgWide = gr.some((x) => x.branch_id === null);
    const allowed = new Set(gr.map((x) => x.branch_id).filter(Boolean));
    const br = (b ?? []).filter((x) => orgWide || allowed.has(x.id));
    setGrants(gr);
    setBranches(br);
    setBranchState((cur) => br.find((x) => x.id === cur?.id) ?? (orgWide && br.length > 1 ? null : br[0] ?? null));
    await cachePut("context", { org: o, grants: gr, branches: br });
  }, []);

  const refresh = useCallback(async () => {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return;
    // Only the signed-in user's own memberships: owners can also read their staff's
    // memberships, which previously listed each pharmacy once per staff member.
    const [{ data }, { data: profile }] = await Promise.all([
      supabase.from("memberships").select("organisations(id, name, currency_code, timezone)").eq("user_id", auth.user.id).eq("status", "active"),
      supabase.from("profiles").select("default_org_id").eq("id", auth.user.id).maybeSingle(),
    ]);
    const list = (data ?? []).map((m) => m.organisations as unknown as Org).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
    setOrgs(list);
    const chosen = list.find((o) => o.id === org?.id) ?? list.find((o) => o.id === profile?.default_org_id) ?? list[0] ?? null;
    setOrgState(chosen);
    if (chosen) await loadOrg(chosen);
  }, [org?.id, loadOrg]);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      if (data.session) {
        try {
          await refresh();
        } catch {
          // Offline start: restore the last known context (read-only).
          const cached = await cacheGet<{ org: Org; grants: PermissionGrant[]; branches: Branch[] }>("context");
          if (cached) {
            setOrgs([cached.value.org]);
            setOrgState(cached.value.org);
            setGrants(cached.value.grants);
            setBranches(cached.value.branches);
            setBranchState(cached.value.branches[0] ?? null);
          }
        }
      }
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      ready, session, orgs, org, branches, branch, grants,
      can: (p, branchId = branch?.id ?? null) => hasPermission(grants, p, branchId),
      canAnywhere: (p) => hasPermissionAnywhere(grants, p),
      setBranch: setBranchState,
      setOrg: (o) => {
        setOrgState(o);
        setBranchState(null);
        void loadOrg(o);
        void supabase.rpc("set_default_organisation", { p_org: o.id });
      },
      refresh,
      signOut: async (opts) => { await supabase.auth.signOut({ scope: opts?.local ? "local" : "global" }); await cacheClear(); setOrgs([]); setOrgState(null); setGrants([]); },
    }),
    [ready, session, orgs, org, branches, branch, grants, refresh, loadOrg],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const c = useContext(SessionContext);
  if (!c) throw new Error("useSession must be used inside SessionProvider");
  return c;
}
