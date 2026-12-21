"use client";
import { isStaffEmail } from "@pharmaxis/core";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { alertsSeenKey, clearAlerts, parseSeenAlerts, unclearedAlerts } from "@pharmaxis/core";
import { useRouter } from "next/navigation";
import { Bell, Building2, Check, CheckCheck, ChevronDown, LifeBuoy, LogOut, Menu, Plus, Search, Settings2, ShieldCheck, Store, User, Wifi, WifiOff } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { getOperationalAlerts, selectBranch, selectOrganisation, signOut } from "@/app/(app)/shell-actions";
import { openNavDrawer, useNavDrawerOpen } from "./sidebar";
import { clearSavedPages } from "@/components/sw-register";
import { Logo } from "./logo";
import { Avatar } from "@/components/ui/avatar";
import { HelpButton } from "@/components/help/help-button";
import { HolidayToggle } from "@/components/holiday";

export interface Alert {
  label: string;
  count: number;
  href: string;
  tone: "warning" | "danger" | "info";
}

interface Props {
  user: { fullName: string; email: string; avatarUrl?: string | null };
  orgs: { id: string; name: string; isOwner: boolean }[];
  orgId: string;
  branches: { id: string; name: string; code: string }[];
  branchId: string | null;
  allowAllBranches: boolean;
  /** PharmAxis staff: shows the link to the platform console. */
  platformAdmin?: boolean;
}

function useClickOutside(ref: React.RefObject<HTMLElement | null>, onOutside: () => void) {
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onOutside();
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [ref, onOutside]);
}

// "Clear notifications": remembers the counts seen on this browser, per pharmacy and branch.
const SEEN_EVENT = "px-alerts-seen";
function useSeenAlerts(key: string) {
  const raw = useSyncExternalStore(
    (cb) => {
      window.addEventListener("storage", cb);
      window.addEventListener(SEEN_EVENT, cb);
      return () => {
        window.removeEventListener("storage", cb);
        window.removeEventListener(SEEN_EVENT, cb);
      };
    },
    () => {
      try {
        return localStorage.getItem(key) ?? "";
      } catch {
        return "";
      }
    },
    () => "",
  );
  const save = (value: Record<string, number>) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage blocked: nothing to remember */
    }
    window.dispatchEvent(new Event(SEEN_EVENT));
  };
  return [parseSeenAlerts(raw), save] as const;
}

function Dropdown({ trigger, children, align = "right", tour }: { trigger: (open: boolean) => React.ReactNode; children: (close: () => void) => React.ReactNode; align?: "left" | "right"; tour?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false));
  return (
    <div ref={ref} className="relative" data-tour={tour}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" className="flex items-center">
        {trigger(open)}
      </button>
      {open && (
        <div role="menu" className={cn("absolute z-50 mt-2 min-w-56 max-w-[calc(100vw-1.5rem)] animate-pop-in rounded-xl border border-line bg-white py-1 shadow-pop", align === "right" ? "right-0 origin-top-right" : "left-0 origin-top-left")}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function Topbar({ user, orgs, orgId, branches, branchId, allowAllBranches, platformAdmin }: Props) {
  const [pending, start] = useTransition();
  const [online, setOnline] = useState(true);
  const [alertsReload, setAlertsReload] = useState(0);
  // Results are keyed by request so a new org/branch/retry shows "loading" without a synchronous reset.
  const alertsKey = `${orgId}|${branchId ?? ""}|${alertsReload}`;
  const [alertsResult, setAlertsResult] = useState<{ key: string; status: "ready" | "error"; alerts: Alert[] } | null>(null);
  const alertsStatus: "loading" | "ready" | "error" = alertsResult?.key === alertsKey ? alertsResult.status : "loading";
  const alerts = alertsResult?.key === alertsKey ? alertsResult.alerts : [];
  const drawerOpen = useNavDrawerOpen();
  useEffect(() => {
    let current = true;
    void getOperationalAlerts().then((result) => {
      if (!current) return;
      setAlertsResult(result.ok ? { key: alertsKey, status: "ready", alerts: result.alerts } : { key: alertsKey, status: "error", alerts: [] });
    }).catch(() => {
      if (current) setAlertsResult({ key: alertsKey, status: "error", alerts: [] });
    });
    return () => { current = false; };
  }, [alertsKey]);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  const branch = branches.find((b) => b.id === branchId);
  const [seen, saveSeen] = useSeenAlerts(alertsSeenKey(orgId, branchId));
  const [showCleared, setShowCleared] = useState(false);
  const keyed = alerts.map((a) => ({ ...a, key: a.label }));
  const active = keyed.filter((a) => a.count > 0);
  const fresh = unclearedAlerts(keyed, seen);
  const totalAlerts = fresh.reduce((s, a) => s + a.count, 0);
  const listed = showCleared ? active : fresh;

  return (
    <header className="no-print sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-paper/90 px-4 backdrop-blur-md sm:px-6">
      <button className="rounded p-1.5 text-ink-2 hover:bg-cloud lg:hidden" onClick={openNavDrawer} aria-label="Open navigation" aria-haspopup="dialog" aria-expanded={drawerOpen}>
        <Menu className="size-5" />
      </button>
      <Link href="/dashboard" className="lg:hidden">
        <Logo className="size-7" variant="emerald" />
      </Link>

      {/* Pharmacy switcher: always visible so users can create or join another pharmacy. */}
      <Dropdown
        align="left"
        tour="org-switcher"
        trigger={() => (
          <span className="flex max-w-[max(3.5rem,calc(100vw-19rem))] items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-ink hover:bg-cloud sm:max-w-[16rem]" title="Switch pharmacy">
            <Store className="size-4 shrink-0 text-brand-700" aria-hidden />
            <span className="truncate">{orgs.find((o) => o.id === orgId)?.name}</span>
            <ChevronDown className="size-3.5 shrink-0 text-muted" />
          </span>
        )}
      >
        {(close) => (
          <div className="w-72 max-w-full py-1">
            <p className="eyebrow px-3 pb-1 pt-2">Your pharmacies</p>
            {orgs.map((o) => (
              <button
                key={o.id}
                role="menuitemradio"
                aria-checked={o.id === orgId}
                className={cn("flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-cloud", o.id === orgId && "font-semibold text-brand-700")}
                onClick={() => {
                  close();
                  if (o.id !== orgId) start(() => { clearSavedPages(); return selectOrganisation(o.id); });
                }}
              >
                <span className="min-w-0 flex-1 truncate">{o.name}</span>
                <span className="text-xs font-normal text-muted">{o.isOwner ? "Owner" : "Member"}</span>
                {o.id === orgId ? <Check className="size-4 text-brand-700" aria-hidden /> : <span className="size-4" />}
              </button>
            ))}
            <div className="my-1 border-t border-line" />
            {!isStaffEmail(user.email) && (
              <Link href="/onboarding?new=1" role="menuitem" onClick={close} className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-cloud">
                <Plus className="size-4 text-muted" aria-hidden /> Create another pharmacy
              </Link>
            )}
            <Link href="/account#pharmacies" role="menuitem" onClick={close} className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-cloud">
              <Settings2 className="size-4 text-muted" aria-hidden /> Manage pharmacies
            </Link>
          </div>
        )}
      </Dropdown>

      <Dropdown
        align="left"
        tour="branch-switcher"
        trigger={() => (
          <span className={cn("flex items-center gap-1.5 rounded-md border border-line-strong bg-white px-2.5 py-1.5 text-sm transition-colors hover:border-brand-600/40", pending && "opacity-60")}>
            <Building2 className="size-4 text-brand-600" aria-hidden />
            <span className="hidden max-w-40 truncate font-medium sm:inline">{branch ? branch.name : "All branches"}</span>
            <ChevronDown className="size-3.5 text-muted" />
          </span>
        )}
      >
        {(close) => (
          <>
            <p className="eyebrow px-3 pb-1 pt-2">Branch</p>
            {allowAllBranches && branches.length > 1 && (
              <button role="menuitem" className={cn("block w-full px-3 py-2 text-left text-sm hover:bg-cloud", !branchId && "font-semibold text-brand-700")} onClick={() => { close(); start(() => { clearSavedPages(); return selectBranch(null); }); }}>
                All branches <span className="text-xs font-normal text-muted">(organisation view)</span>
              </button>
            )}
            {branches.map((b) => (
              <button key={b.id} role="menuitem" className={cn("flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-cloud", b.id === branchId && "font-semibold text-brand-700")} onClick={() => { close(); start(() => { clearSavedPages(); return selectBranch(b.id); }); }}>
                {b.name}
                <span className="text-2xs text-muted">{b.code}</span>
              </button>
            ))}
          </>
        )}
      </Dropdown>

      <GlobalSearch orgId={orgId} />

      <div className="ml-auto flex items-center gap-1">
        <span
          className={cn("hidden items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium sm:flex", online ? "text-success-700" : "bg-warning-50 text-warning-700")}
          title={online ? "Connected" : "Offline — the POS continues working; changes sync when the connection returns"}
        >
          {online ? <Wifi className="size-3.5" /> : <WifiOff className="size-3.5" />}
          {online ? "Online" : "Offline"}
        </span>
        <HelpButton />
        <Dropdown
          tour="alerts"
          trigger={() => (
              <span className="relative rounded-md p-2 text-ink-2 hover:bg-cloud" aria-label={alertsStatus === "loading" ? "Loading operational alerts" : `${totalAlerts} alerts`}>
              <Bell className="size-[1.125rem]" />
              {totalAlerts > 0 && <span className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-danger-600 px-1 text-[0.625rem] font-semibold leading-4 text-white">{totalAlerts > 99 ? "99+" : totalAlerts}</span>}
            </span>
          )}
        >
          {(close) => (
            <div className="w-72 max-w-full">
              <div className="flex items-center justify-between border-b border-line py-1.5 pl-3 pr-1.5">
                <p className="eyebrow">Operational alerts</p>
                {alertsStatus === "ready" && fresh.length > 0 && (
                  <button type="button" onClick={() => { saveSeen(clearAlerts(keyed)); setShowCleared(false); }} className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-brand-700 hover:bg-cloud" aria-label="Clear notifications" title="Clear notifications — they come back if the count grows">
                    <CheckCheck className="size-3.5" aria-hidden /> Clear
                  </button>
                )}
              </div>
              {alertsStatus === "loading" ? (
                <p role="status" className="px-3 py-6 text-center text-sm text-muted">Loading operational alerts…</p>
              ) : alertsStatus === "error" ? (
                <div className="px-3 py-5 text-center text-sm text-muted">
                  <p>Operational alerts could not be loaded.</p>
                  <button type="button" className="mt-2 font-semibold text-brand-700 hover:underline" onClick={() => setAlertsReload((n) => n + 1)}>Try again</button>
                </div>
              ) : active.length === 0 ? (
                <p className="px-3 py-6 text-center text-sm text-muted">No alerts. Everything is in order.</p>
              ) : listed.length === 0 ? (
                <div className="px-3 py-5 text-center text-sm text-muted">
                  <p>All caught up. Cleared alerts come back here if they grow.</p>
                  <button type="button" className="mt-2 font-semibold text-brand-700 hover:underline" onClick={() => setShowCleared(true)}>Show cleared alerts ({active.length})</button>
                </div>
              ) : (
                listed
                  .map((a) => (
                    <Link key={a.label} href={a.href} onClick={close} className={cn("flex items-center justify-between px-3 py-2.5 text-sm hover:bg-cloud", !fresh.includes(a) && "text-muted")}>
                      <span className="flex items-center gap-2">
                        <span className={cn("size-2 rounded-full", a.tone === "danger" ? "bg-danger-600" : a.tone === "warning" ? "bg-warning-600" : "bg-info-600")} />
                        {a.label}
                      </span>
                      <span className="font-semibold tabular">{a.count}</span>
                    </Link>
                  ))
              )}
              <HolidayToggle />
            </div>
          )}
        </Dropdown>
        <Dropdown
          trigger={() => (
            <span className="ml-1 flex" aria-label="Account menu" title={user.fullName}>
              <Avatar name={user.fullName || user.email} src={user.avatarUrl} size="sm" />
            </span>
          )}
        >
          {() => (
            <>
              <div className="border-b border-line px-3 py-2.5">
                <p className="truncate text-sm font-medium">{user.fullName}</p>
                <p className="truncate text-xs text-muted">{user.email}</p>
              </div>
              <Link href="/account" role="menuitem" className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-cloud">
                <User className="size-4 text-muted" /> My account
              </Link>
              <Link href="/help" role="menuitem" className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-cloud">
                <LifeBuoy className="size-4 text-muted" /> Help & Support
              </Link>
              {platformAdmin && (
                <Link href="/platform" role="menuitem" className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-cloud">
                  <ShieldCheck className="size-4 text-muted" /> PharmAxis console
                </Link>
              )}
              <form action={signOut} onSubmit={clearSavedPages}>
                <button role="menuitem" className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-danger-700 hover:bg-danger-50">
                  <LogOut className="size-4" /> Sign out
                </button>
              </form>
            </>
          )}
        </Dropdown>
      </div>

    </header>
  );
}

function GlobalSearch({ orgId }: { orgId: string }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<{ kind: string; id: string; title: string; subtitle: string | null }[]>([]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  useClickOutside(ref, () => setOpen(false));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(async () => {
      const { data } = await getBrowserSupabase().rpc("global_search", { p_org: orgId, p_query: q });
      setResults(data ?? []);
      setOpen(true);
    }, 200);
    return () => clearTimeout(t);
  }, [q, orgId]);
  const href = (r: { kind: string; id: string }) =>
    ({ product: `/inventory/products/${r.id}`, customer: `/customers/${r.id}`, sale: `/sales/${r.id}`, supplier: `/purchasing/suppliers/${r.id}` })[r.kind] ?? "/";
  return (
    <div ref={ref} className="relative hidden flex-1 md:block md:max-w-md" data-tour="global-search">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden />
      <input
        ref={inputRef}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => results.length && setOpen(true)}
        placeholder="Search products, customers, receipts…"
        className="input h-9 border-line bg-white/70 pl-8 pr-12"
        aria-label="Global search"
      />
      <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-line bg-white px-1.5 text-2xs text-muted">Ctrl K</kbd>
      {open && q.trim().length >= 2 && (
        <div className="absolute z-50 mt-2 w-full animate-pop-in rounded-xl border border-line bg-white py-1 shadow-pop">
          {results.length === 0 ? (
            <p className="px-3 py-4 text-center text-sm text-muted">No matches</p>
          ) : (
            results.map((r) => (
              <button
                key={`${r.kind}-${r.id}`}
                className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-cloud"
                onClick={() => {
                  setOpen(false);
                  setQ("");
                  router.push(href(r));
                }}
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{r.title}</span>
                  {r.subtitle && <span className="block truncate text-xs text-muted">{r.subtitle}</span>}
                </span>
                <span className="shrink-0 rounded bg-cloud px-1.5 text-2xs capitalize text-muted">{r.kind}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
