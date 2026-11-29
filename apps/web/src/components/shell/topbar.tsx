"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bell, Building2, Check, ChevronDown, LogOut, Menu, Plus, Search, Settings2, Store, User, Wifi, WifiOff, X } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { selectBranch, selectOrganisation, signOut } from "@/app/(app)/shell-actions";
import type { VisibleNavItem } from "./sidebar";
import { Logo } from "./logo";

export interface Alert {
  label: string;
  count: number;
  href: string;
  tone: "warning" | "danger" | "info";
}

interface Props {
  user: { fullName: string; email: string };
  orgs: { id: string; name: string; isOwner: boolean }[];
  orgId: string;
  branches: { id: string; name: string; code: string }[];
  branchId: string | null;
  allowAllBranches: boolean;
  alerts: Alert[];
  nav: VisibleNavItem[];
}

function useClickOutside(ref: React.RefObject<HTMLElement | null>, onOutside: () => void) {
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onOutside();
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [ref, onOutside]);
}

function Dropdown({ trigger, children, align = "right" }: { trigger: (open: boolean) => React.ReactNode; children: (close: () => void) => React.ReactNode; align?: "left" | "right" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false));
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" className="flex items-center">
        {trigger(open)}
      </button>
      {open && (
        <div role="menu" className={cn("absolute z-50 mt-1.5 min-w-56 rounded-lg border border-line bg-white py-1 shadow-pop", align === "right" ? "right-0" : "left-0")}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function Topbar({ user, orgs, orgId, branches, branchId, allowAllBranches, alerts, nav }: Props) {
  const [pending, start] = useTransition();
  const [online, setOnline] = useState(true);
  const [mobileNav, setMobileNav] = useState(false);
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
  const totalAlerts = alerts.reduce((s, a) => s + a.count, 0);
  const initials = (user.fullName || user.email).split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  return (
    <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-white/95 px-4 backdrop-blur">
      <button className="rounded p-1.5 text-ink-2 hover:bg-cloud lg:hidden" onClick={() => setMobileNav(true)} aria-label="Open navigation">
        <Menu className="size-5" />
      </button>
      <Link href="/dashboard" className="lg:hidden">
        <Logo className="size-7" />
      </Link>

      {/* Pharmacy switcher: always visible so users can create or join another pharmacy. */}
      <Dropdown
        align="left"
        trigger={() => (
          <span className="flex max-w-[11rem] items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-ink hover:bg-cloud sm:max-w-[16rem]" title="Switch pharmacy">
            <Store className="size-4 shrink-0 text-teal-700" aria-hidden />
            <span className="truncate">{orgs.find((o) => o.id === orgId)?.name}</span>
            <ChevronDown className="size-3.5 shrink-0 text-muted" />
          </span>
        )}
      >
        {(close) => (
          <div className="w-72 py-1">
            <p className="px-3 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">Your pharmacies</p>
            {orgs.map((o) => (
              <button
                key={o.id}
                role="menuitemradio"
                aria-checked={o.id === orgId}
                className={cn("flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-cloud", o.id === orgId && "font-semibold text-teal-700")}
                onClick={() => {
                  close();
                  if (o.id !== orgId) start(() => selectOrganisation(o.id));
                }}
              >
                <span className="min-w-0 flex-1 truncate">{o.name}</span>
                <span className="text-xs font-normal text-muted">{o.isOwner ? "Owner" : "Member"}</span>
                {o.id === orgId ? <Check className="size-4 text-teal-700" aria-hidden /> : <span className="size-4" />}
              </button>
            ))}
            <div className="my-1 border-t border-line" />
            <Link href="/onboarding?new=1" role="menuitem" onClick={close} className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-cloud">
              <Plus className="size-4 text-muted" aria-hidden /> Create another pharmacy
            </Link>
            <Link href="/account#pharmacies" role="menuitem" onClick={close} className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-cloud">
              <Settings2 className="size-4 text-muted" aria-hidden /> Manage pharmacies
            </Link>
          </div>
        )}
      </Dropdown>

      <Dropdown
        align="left"
        trigger={() => (
          <span className={cn("flex items-center gap-1.5 rounded-md border border-line-strong px-2.5 py-1.5 text-sm hover:bg-cloud", pending && "opacity-60")}>
            <Building2 className="size-4 text-teal-600" aria-hidden />
            <span className="max-w-40 truncate font-medium">{branch ? branch.name : "All branches"}</span>
            <ChevronDown className="size-3.5 text-muted" />
          </span>
        )}
      >
        {(close) => (
          <>
            <p className="px-3 pb-1 pt-1.5 text-2xs font-semibold uppercase tracking-wide text-muted">Branch</p>
            {allowAllBranches && branches.length > 1 && (
              <button role="menuitem" className={cn("block w-full px-3 py-2 text-left text-sm hover:bg-cloud", !branchId && "font-semibold text-teal-700")} onClick={() => { close(); start(() => selectBranch(null)); }}>
                All branches <span className="text-xs font-normal text-muted">(organisation view)</span>
              </button>
            )}
            {branches.map((b) => (
              <button key={b.id} role="menuitem" className={cn("flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-cloud", b.id === branchId && "font-semibold text-teal-700")} onClick={() => { close(); start(() => selectBranch(b.id)); }}>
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
        <Dropdown
          trigger={() => (
            <span className="relative rounded-md p-2 text-ink-2 hover:bg-cloud" aria-label={`${totalAlerts} alerts`}>
              <Bell className="size-[1.125rem]" />
              {totalAlerts > 0 && <span className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-danger-600 px-1 text-[0.625rem] font-semibold leading-4 text-white">{totalAlerts > 99 ? "99+" : totalAlerts}</span>}
            </span>
          )}
        >
          {(close) => (
            <div className="w-72">
              <p className="border-b border-line px-3 py-2 text-xs font-semibold text-ink">Operational alerts</p>
              {alerts.filter((a) => a.count > 0).length === 0 ? (
                <p className="px-3 py-6 text-center text-sm text-muted">No alerts. Everything is in order.</p>
              ) : (
                alerts
                  .filter((a) => a.count > 0)
                  .map((a) => (
                    <Link key={a.label} href={a.href} onClick={close} className="flex items-center justify-between px-3 py-2.5 text-sm hover:bg-cloud">
                      <span className="flex items-center gap-2">
                        <span className={cn("size-2 rounded-full", a.tone === "danger" ? "bg-danger-600" : a.tone === "warning" ? "bg-warning-600" : "bg-info-600")} />
                        {a.label}
                      </span>
                      <span className="font-semibold tabular">{a.count}</span>
                    </Link>
                  ))
              )}
            </div>
          )}
        </Dropdown>
        <Dropdown
          trigger={() => (
            <span className="ml-1 flex size-8 items-center justify-center rounded-full bg-navy-900 text-xs font-semibold text-white" aria-label="Account menu">
              {initials || <User className="size-4" />}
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
              <form action={signOut}>
                <button role="menuitem" className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-danger-700 hover:bg-danger-50">
                  <LogOut className="size-4" /> Sign out
                </button>
              </form>
            </>
          )}
        </Dropdown>
      </div>

      {mobileNav && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal>
          <div className="absolute inset-0 bg-navy-950/40" onClick={() => setMobileNav(false)} />
          <nav className="absolute inset-y-0 left-0 w-72 overflow-y-auto bg-navy-900 p-3 text-white">
            <div className="mb-3 flex items-center justify-between px-1">
              <span className="flex items-center gap-2 font-semibold"><Logo className="size-7" /> PharmAxis</span>
              <button onClick={() => setMobileNav(false)} aria-label="Close navigation" className="p-1"><X className="size-5" /></button>
            </div>
            {nav.map((n) => (
              <div key={n.href} className="mb-1">
                <Link href={n.children?.[0]?.href ?? n.href} onClick={() => setMobileNav(false)} className="block rounded px-2 py-2 text-sm font-medium hover:bg-white/10">{n.label}</Link>
                {n.children && n.children.length > 1 && n.children.map((c) => (
                  <Link key={c.href} href={c.href} onClick={() => setMobileNav(false)} className="block rounded py-1.5 pl-5 text-sm text-white/60 hover:text-white">{c.label}</Link>
                ))}
              </div>
            ))}
          </nav>
        </div>
      )}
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
    <div ref={ref} className="relative hidden flex-1 md:block md:max-w-md">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden />
      <input
        ref={inputRef}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => results.length && setOpen(true)}
        placeholder="Search products, customers, receipts…"
        className="input h-9 bg-cloud pl-8 pr-12"
        aria-label="Global search"
      />
      <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-line bg-white px-1.5 text-2xs text-muted">Ctrl K</kbd>
      {open && q.trim().length >= 2 && (
        <div className="absolute z-50 mt-1.5 w-full rounded-lg border border-line bg-white py-1 shadow-pop">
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
