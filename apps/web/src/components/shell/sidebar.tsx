"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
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

export function Sidebar({ items, orgName }: { items: VisibleNavItem[]; orgName: string }) {
  const pathname = usePathname();
  // Per-viewer preference stored in localStorage, read through an external-store subscription.
  const collapsed = useSyncExternalStore(subscribeSidebar, readSidebar, () => false);
  const toggle = () => {
    try {
      localStorage.setItem("px.sidebar", collapsed ? "open" : "collapsed");
    } catch {}
    window.dispatchEvent(new Event("px-sidebar"));
  };
  return (
    <aside className={cn("no-print sticky top-0 hidden h-dvh shrink-0 flex-col bg-forest-900 bg-[radial-gradient(120%_60%_at_0%_0%,#145040_0%,transparent_60%)] text-ivory/80 transition-[width] duration-200 lg:flex", collapsed ? "w-16" : "w-60")} aria-label="Main navigation">
      <div className={cn("flex h-16 items-center border-b border-gold-500/15", collapsed ? "justify-center" : "px-4")}>
        <Link href="/dashboard" className="flex items-center gap-2.5 text-ivory" title="PharmAxis">
          <Logo className="size-7" />
          {!collapsed && (
            <span className="min-w-0">
              <span className="display block text-[1.2rem] leading-5">PharmAxis</span>
              <span className="block truncate text-2xs text-ivory/50">{orgName}</span>
            </span>
          )}
        </Link>
      </div>
      <nav className="flex-1 overflow-y-auto px-2 py-3">
        <ul className="space-y-0.5">
          {items.map((item) => {
            const Icon = ICONS[item.icon as keyof typeof ICONS] ?? LayoutDashboard;
            const active = isActive(pathname, item.href) || item.children?.some((c) => isActive(pathname, c.href));
            return (
              <li key={item.href}>
                <Link
                  href={item.children?.[0]?.href ?? item.href}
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
      <button onClick={toggle} className="flex h-10 items-center justify-center gap-2 border-t border-gold-500/15 text-xs text-ivory/50 transition-colors hover:text-gold-300" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
        {collapsed ? <ChevronsRight className="size-4" /> : <><ChevronsLeft className="size-4" /> Collapse</>}
      </button>
    </aside>
  );
}
