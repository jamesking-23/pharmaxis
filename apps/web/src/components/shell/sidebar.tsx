"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  BarChart3,
  Boxes,
  Building2,
  ChevronsLeft,
  ChevronsRight,
  Landmark,
  LayoutDashboard,
  ScanBarcode,
  Settings,
  ShieldCheck,
  Truck,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/components/ui/cn";
import { Logo } from "./logo";

const ICONS = { BarChart3, Boxes, Building2, Landmark, LayoutDashboard, ScanBarcode, Settings, ShieldCheck, Truck, UserCog, Users };

export interface VisibleNavItem {
  href: string;
  label: string;
  icon: keyof typeof ICONS | string;
  children?: { href: string; label: string }[];
  badge?: number;
}

function subscribeSidebar(cb: () => void) {
  window.addEventListener("px-sidebar", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("px-sidebar", cb);
    window.removeEventListener("storage", cb);
  };
}
function readSidebar() {
  try {
    return localStorage.getItem("px.sidebar") === "collapsed";
  } catch {
    return false;
  }
}

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/* ---- Mobile drawer state (shared with the topbar's hamburger button) ------------------------ */
let drawerOpen = false;
const drawerListeners = new Set<() => void>();
function setDrawer(v: boolean) {
  if (drawerOpen === v) return;
  drawerOpen = v;
  drawerListeners.forEach((l) => l());
}
export const openNavDrawer = () => setDrawer(true);
export const closeNavDrawer = () => setDrawer(false);
function subscribeDrawer(cb: () => void) {
  drawerListeners.add(cb);
  return () => void drawerListeners.delete(cb);
}
/**
 * Once signed in and online, asks the service worker to save every page in this person's menu
 * (and the scripts each needs) so they open offline even if never visited on this device.
 * Repeated at most every 30 minutes per tab session; the worker fetches them one at a time in the background.
 */
function useWarmOfflinePages(items: VisibleNavItem[]) {
  useEffect(() => {
    if (!("serviceWorker" in navigator) || !navigator.onLine) return;
    const urls = [...new Set([...items.flatMap((i) => [i.href, ...(i.children ?? []).map((c) => c.href)]), "/help", "/account"])].filter((u) => u.startsWith("/"));
    const key = `px.warm:${urls.join(",")}`;
    try {
      const last = Number(sessionStorage.getItem(key) ?? 0);
      if (Date.now() - last < 30 * 60_000) return;
    } catch {}
    const t = window.setTimeout(() => {
      void navigator.serviceWorker.ready.then((reg) => {
        (navigator.serviceWorker.controller ?? reg.active)?.postMessage({ type: "warm-pages", urls });
        try { sessionStorage.setItem(key, String(Date.now())); } catch {}
      });
    }, 4000); // after the current page has finished loading
    return () => window.clearTimeout(t);
  }, [items]);
}

export function useNavDrawerOpen() {
  return useSyncExternalStore(subscribeDrawer, () => drawerOpen, () => false);
}

const ASIDE_BG = "bg-forest-900 bg-[radial-gradient(120%_60%_at_0%_0%,#145040_0%,transparent_60%)] text-ivory/80";

/** The one PharmAxis sidebar content, used by both the desktop rail and the mobile drawer. */
function SidebarContent({ items, orgName, collapsed, onNavigate, footer, headerAction }: { items: VisibleNavItem[]; orgName: string; collapsed: boolean; onNavigate?: () => void; footer?: React.ReactNode; headerAction?: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <>
      <div className={cn("flex h-16 shrink-0 items-center border-b border-gold-500/15", collapsed ? "justify-center" : "px-4")}>
        <Link href="/dashboard" onClick={onNavigate} className="flex min-w-0 items-center gap-2.5 text-ivory" title="PharmAxis">
          <Logo className="size-7" />
          {!collapsed && (
            <span className="min-w-0">
              <span className="display block text-[1.2rem] leading-5">PharmAxis</span>
              <span className="block truncate text-2xs text-ivory/50">{orgName}</span>
            </span>
          )}
        </Link>
        {headerAction}
      </div>
      <nav className="flex-1 overflow-y-auto overscroll-contain px-2 py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" data-tour="nav">
        <ul className="space-y-0.5">
          {items.map((item) => {
            const Icon = ICONS[item.icon as keyof typeof ICONS] ?? LayoutDashboard;
            const active = isActive(pathname, item.href) || item.children?.some((c) => isActive(pathname, c.href));
            return (
              <li key={item.href}>
                <Link
                  href={item.children?.[0]?.href ?? item.href}
                  onClick={onNavigate}
                  title={collapsed ? item.label : undefined}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex h-9 items-center gap-2.5 rounded-md px-2.5 text-[0.8125rem] font-semibold transition-colors duration-150",
                    active ? "bg-white/[0.07] text-ivory before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r before:bg-gold-500" : "text-ivory/70 hover:bg-white/[0.04] hover:text-ivory",
                    collapsed && "justify-center px-0",
                  )}
                >
                  <Icon className={cn("size-[1.0625rem] shrink-0 transition-colors", active ? "text-gold-300" : "text-ivory/45")} aria-hidden />
                  {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                  {!collapsed && item.badge ? <span className="rounded-full bg-gold-500 px-1.5 text-2xs font-bold text-forest-950">{item.badge}</span> : null}
                </Link>
                {!collapsed && active && item.children && item.children.length > 1 && (
                  <ul className="mb-1 ml-[1.6rem] mt-0.5 space-y-0.5 border-l border-gold-500/20 pl-2">
                    {item.children.map((c) => {
                      const childActive =
                        pathname === c.href || (c.href !== item.href && pathname.startsWith(`${c.href}/`) && !item.children!.some((o) => o.href !== c.href && o.href.length > c.href.length && pathname.startsWith(o.href)));
                      return (
                        <li key={c.href}>
                          <Link
                            href={c.href}
                            onClick={onNavigate}
                            aria-current={childActive ? "page" : undefined}
                            className={cn("block rounded px-2 py-1 text-[0.8125rem] transition-colors", childActive ? "font-semibold text-gold-300" : "text-ivory/55 hover:text-ivory")}
                          >
                            {c.label}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
      {footer}
    </>
  );
}

export function Sidebar({ items, orgName }: { items: VisibleNavItem[]; orgName: string }) {
  useWarmOfflinePages(items);
  // Per-viewer preference stored in localStorage, read through an external-store subscription.
  const collapsed = useSyncExternalStore(subscribeSidebar, readSidebar, () => false);
  const toggle = () => {
    try {
      localStorage.setItem("px.sidebar", collapsed ? "open" : "collapsed");
    } catch {}
    window.dispatchEvent(new Event("px-sidebar"));
  };
  // When collapsed, the rail expands over the page while hovered, focused or tapped (no layout shift).
  const [peek, setPeek] = useState(false);
  const expanded = !collapsed || peek;
  return (
    <>
      {/* Desktop (lg and up): the permanent rail in the normal layout flow. */}
      <aside className={cn("no-print sticky top-0 z-40 hidden h-dvh shrink-0 lg:block transition-[width] duration-200", collapsed ? "w-16" : "w-60")} aria-label="Main navigation"
        onMouseEnter={() => collapsed && setPeek(true)}
        onMouseLeave={() => setPeek(false)}
        onFocus={() => collapsed && setPeek(true)}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPeek(false); }}
        onPointerDown={() => collapsed && setPeek(true)}
        data-expanded={expanded ? "true" : "false"}>
        <div className={cn("absolute inset-y-0 left-0 flex flex-col overflow-hidden transition-[width,box-shadow] duration-200 ease-out", ASIDE_BG, expanded ? "w-60" : "w-16", collapsed && peek && "shadow-2xl shadow-black/40")}>
          <SidebarContent
            items={items}
            orgName={orgName}
            collapsed={!expanded}
            footer={
              <button onClick={() => { setPeek(false); toggle(); }} className="flex h-10 shrink-0 items-center justify-center gap-2 border-t border-gold-500/15 text-xs text-ivory/50 transition-colors hover:text-gold-300" aria-label={collapsed ? "Keep sidebar open" : "Collapse sidebar"}>
                {collapsed ? (expanded ? <><ChevronsRight className="size-4" /> Keep open</> : <ChevronsRight className="size-4" />) : <><ChevronsLeft className="size-4" /> Collapse</>}
              </button>
            }
          />
        </div>
      </aside>
      <SidebarDrawer items={items} orgName={orgName} />
    </>
  );
}

/**
 * Below `lg` the same sidebar opens as a fixed, full-height overlay drawer.
 *
 * It is portalled to <body>: the sticky `backdrop-blur` topbar and the page wrappers create
 * stacking contexts (and the blur makes the topbar the containing block for `fixed` children),
 * so anything rendered inside them can never rank above the page. As a direct child of <body>
 * the layer sits at `z-[70]`, above the header (z-30), dropdowns (z-40/50) and all content; only
 * toasts (z-[100]) and native <dialog>s (top layer) rank higher.
 */
function SidebarDrawer({ items, orgName }: { items: VisibleNavItem[]; orgName: string }) {
  const open = useNavDrawerOpen();
  const pathname = usePathname();
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);
  const close = useCallback(() => closeNavDrawer(), []);

  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current !== pathname) {
      lastPath.current = pathname;
      closeNavDrawer();
    }
  }, [pathname]);

  // Lock background scroll without the page shifting when the scrollbar disappears.
  useEffect(() => {
    if (!open) return;
    const { body, documentElement: html } = document;
    const prev = { overflow: body.style.overflow, paddingRight: body.style.paddingRight, overscroll: html.style.overscrollBehavior };
    const scrollbar = window.innerWidth - html.clientWidth;
    body.style.overflow = "hidden";
    html.style.overscrollBehavior = "none";
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
    return () => {
      body.style.overflow = prev.overflow;
      body.style.paddingRight = prev.paddingRight;
      html.style.overscrollBehavior = prev.overscroll;
    };
  }, [open]);

  // Escape closes; Tab stays inside the drawer; focus moves in on open and returns on close.
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeNavDrawer();
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;
      const f = panelRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])");
      if (!f.length) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, [open]);

  // Growing the window to the desktop layout must not leave an orphaned overlay or scroll lock.
  useEffect(() => {
    if (!open) return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const h = (e: MediaQueryListEvent) => e.matches && closeNavDrawer();
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, [open]);

  if (!open || !mounted) return null;
  return createPortal(
    <div className="no-print fixed inset-0 z-[70] lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
      <div className="absolute inset-0 bg-forest-950/50 backdrop-blur-[2px]" onClick={close} aria-hidden />
      <aside
        ref={panelRef}
        aria-label="Main navigation"
        className={cn("absolute inset-y-0 left-0 flex h-dvh w-72 max-w-[85vw] animate-fade-up flex-col pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pt-[env(safe-area-inset-top)] shadow-pop", ASIDE_BG)}
      >
        <SidebarContent
          items={items}
          orgName={orgName}
          collapsed={false}
          onNavigate={close}
          headerAction={
            <button ref={closeRef} type="button" onClick={close} aria-label="Close navigation" className="ml-auto mr-2 rounded p-2 text-ivory/70 hover:text-gold-300">
              <X className="size-5" />
            </button>
          }
        />
      </aside>
    </div>,
    document.body,
  );
}
