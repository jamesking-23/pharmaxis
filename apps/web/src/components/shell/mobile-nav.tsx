"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Logo } from "./logo";
import type { VisibleNavItem } from "./sidebar";

/** Matches Tailwind's `lg` breakpoint, where the permanent sidebar takes over. */
const DESKTOP_QUERY = "(min-width: 1024px)";

const noopSubscribe = () => () => {};

/**
 * Off-canvas navigation for viewports below `lg`.
 *
 * It is rendered through a portal on <body>. The topbar is `sticky` with `backdrop-blur`, which
 * (a) creates a stacking context and (b) becomes the containing block for `position: fixed`
 * descendants. Rendered inside the topbar, the drawer was therefore sized to the 64px header and
 * ranked at the header's z-30 against the page content. As a direct child of <body> it layers
 * against the whole application, and `z-[70]` keeps it above the sticky header (z-30), dropdowns
 * (z-40/50) and page content. Toasts (z-[100]) intentionally stay above it.
 */
export function MobileNav({ open, onClose, items }: { open: boolean; onClose: () => void; items: VisibleNavItem[] }) {
  const pathname = usePathname();
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  // The portal target only exists in the browser; `false` during SSR avoids a hydration mismatch.
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);

  // Close when the route changes (covers links, back/forward and programmatic navigation).
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current !== pathname) {
      lastPath.current = pathname;
      if (open) onClose();
    }
  }, [pathname, open, onClose]);

  // Lock background scroll while open, without the page jumping when the scrollbar disappears.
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

  // Escape closes; Tab is kept inside the panel; focus moves in on open and returns on close.
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;
      const focusable = panelRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])");
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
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
  }, [open, onClose]);

  // Resizing up to the desktop layout (or rotating a tablet) must not leave an orphaned overlay.
  useEffect(() => {
    if (!open) return;
    const mq = window.matchMedia(DESKTOP_QUERY);
    const h = (e: MediaQueryListEvent) => e.matches && onClose();
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, [open, onClose]);

  if (!open || !mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[70] lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
      <div className="absolute inset-0 bg-forest-950/50 backdrop-blur-[2px]" onClick={onClose} aria-hidden />
      <nav
        ref={panelRef}
        aria-label="Main navigation"
        className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] animate-fade-up flex-col overscroll-contain overflow-y-auto bg-forest-900 pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-ivory shadow-pop"
      >
        <div className="mb-3 flex items-center justify-between px-1">
          <span className="display flex items-center gap-2 text-xl"><Logo className="size-7" /> PharmAxis</span>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close navigation" className="rounded p-2"><X className="size-5" /></button>
        </div>
        {items.map((n) => (
          <div key={n.href} className="mb-1">
            <Link href={n.children?.[0]?.href ?? n.href} onClick={onClose} className="block rounded px-2 py-2.5 text-sm font-semibold hover:bg-white/[0.07]">{n.label}</Link>
            {n.children && n.children.length > 1 && n.children.map((c) => (
              <Link key={c.href} href={c.href} onClick={onClose} className="block rounded py-2 pl-5 text-sm text-ivory/60 hover:text-gold-300">{c.label}</Link>
            ))}
          </div>
        ))}
      </nav>
    </div>,
    document.body,
  );
}
