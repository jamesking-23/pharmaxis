"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { EllipsisVertical } from "lucide-react";
import { cn } from "./cn";

export type ActionMenuItem = { label: string; icon?: ReactNode; danger?: boolean; onSelect: () => void } | "separator";

/**
 * "⋯" button that opens a short list of row actions. The list is a popover in the browser's
 * top layer, so tables with scrolling or clipped overflow never cut it off.
 */
export function ActionMenu({ label, items }: { label: string; items: ActionMenuItem[] }) {
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const place = () => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const width = 208;
    const height = menu.current?.offsetHeight ?? 0;
    const below = r.bottom + 4;
    const top = height && below + height > window.innerHeight - 8 ? Math.max(8, r.top - height - 4) : below;
    setPos({ top, left: Math.max(8, Math.min(r.right - width, window.innerWidth - width - 8)) });
  };

  useEffect(() => {
    const el = menu.current;
    if (!el) return;
    const onToggle = (e: Event) => setOpen((e as ToggleEvent).newState === "open");
    el.addEventListener("toggle", onToggle);
    return () => el.removeEventListener("toggle", onToggle);
  }, []);

  useEffect(() => {
    if (!open) return;
    place();
    menu.current?.querySelector<HTMLButtonElement>("button[role=menuitem]")?.focus();
    const close = () => menu.current?.hidePopover?.();
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [open]);

  const toggle = () => {
    const el = menu.current;
    if (!el?.showPopover) return;
    if (open) el.hidePopover();
    else {
      place();
      el.showPopover();
    }
  };

  const onKey = (e: React.KeyboardEvent) => {
    const list = [...(menu.current?.querySelectorAll<HTMLButtonElement>("button[role=menuitem]") ?? [])];
    const i = list.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown") { e.preventDefault(); list[(i + 1) % list.length]?.focus(); }
    if (e.key === "ArrowUp") { e.preventDefault(); list[(i - 1 + list.length) % list.length]?.focus(); }
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title={label}
        className="rounded-md p-1.5 text-ink-2 hover:bg-cloud focus-visible:outline-2 focus-visible:outline-brand-600"
      >
        <EllipsisVertical className="size-4" aria-hidden />
      </button>
      <div
        ref={menu}
        popover="auto"
        role="menu"
        aria-label={label}
        onKeyDown={onKey}
        style={{ inset: "auto", margin: 0, top: pos.top, left: pos.left, width: 208 }}
        className="rounded-xl border border-line bg-white py-1 text-sm shadow-pop"
      >
        {items.map((it, i) =>
          it === "separator" ? (
            <div key={`sep-${i}`} role="separator" className="my-1 border-t border-line" />
          ) : (
            <button
              key={it.label}
              type="button"
              role="menuitem"
              onClick={() => { menu.current?.hidePopover(); it.onSelect(); }}
              className={cn("flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-cloud focus:bg-cloud focus:outline-none", it.danger ? "text-danger-700" : "text-ink")}
            >
              {it.icon && <span className="shrink-0 [&>svg]:size-4" aria-hidden>{it.icon}</span>}
              {it.label}
            </button>
          ),
        )}
      </div>
    </>
  );
}
