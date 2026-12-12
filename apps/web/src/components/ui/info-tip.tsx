"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { helpFor } from "@pharmaxis/core";

/**
 * Small superscript "i" next to a feature or input. Hovering (mouse) or clicking/tapping it shows a
 * short plain-language explanation; Escape, a second click or clicking elsewhere closes it.
 */
export function InfoTip({ text, label }: { text: string; label?: string }) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; above: boolean } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const id = useId();
  // Shown as a manual popover so it joins the browser's top layer: otherwise a tip inside a native
  // <dialog> (also top layer) would render behind the dialog whatever its z-index.
  const asPopover = useCallback((el: HTMLDivElement | null) => {
    if (el && typeof el.showPopover === "function" && !el.matches(":popover-open")) {
      try { el.showPopover(); } catch { /* not supported: falls back to a fixed element */ }
    }
  }, []);

  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const width = Math.min(288, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.left + r.width / 2 - width / 2, window.innerWidth - width - 12));
    const above = r.bottom + 140 > window.innerHeight && r.top > 160;
    setPos({ top: above ? r.top - 8 : r.bottom + 8, left, above });
  }, []);
  const show = () => { place(); setOpen(true); };
  const hide = () => { if (!pinned) setOpen(false); };

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      if (e.type === "pointerdown" && btn.current?.contains(e.target as Node)) return;
      setOpen(false); setPinned(false);
    };
    const reposition = () => place();
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", close);
    window.addEventListener("scroll", reposition, true);
    window.addEventListener("resize", reposition);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("pointerdown", close);
      window.removeEventListener("scroll", reposition, true);
      window.removeEventListener("resize", reposition);
    };
  }, [open, place]);

  return (
    <>
      <button
        ref={btn}
        type="button"
        data-info-tip
        aria-label={`What is ${label ?? "this"}?`}
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={() => { setOpen(false); setPinned(false); }}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); if (pinned) { setPinned(false); setOpen(false); } else { place(); setPinned(true); setOpen(true); } }}
        className="relative -top-1.5 ml-1 inline-flex size-3.5 shrink-0 cursor-help items-center justify-center rounded-full border border-brand-600/60 align-baseline text-[9px] font-bold leading-none text-brand-700 hover:bg-brand-700 hover:text-paper focus-visible:outline-2 focus-visible:outline-brand-600"
      >
        i
      </button>
      {open && pos && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={asPopover}
              id={id}
              role="tooltip"
              popover="manual"
              style={{ inset: "auto", margin: 0, top: pos.top, left: pos.left, width: Math.min(288, window.innerWidth - 24), transform: pos.above ? "translateY(-100%)" : undefined }}
              className="pointer-events-none fixed z-[100] overflow-visible rounded-lg border-0 bg-forest-950 px-3 py-2.5 text-left text-xs font-normal normal-case leading-relaxed tracking-normal text-paper shadow-lg"
            >
              {text}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

/** Info tip looked up from the shared help text by the visible label; renders nothing if none exists. */
export function AutoInfo({ label, text }: { label: unknown; text?: string | false }) {
  if (text === false) return null;
  const t = text ?? (typeof label === "string" ? helpFor(label) : undefined);
  return t ? <InfoTip text={t} label={typeof label === "string" ? label.toLowerCase() : undefined} /> : null;
}
