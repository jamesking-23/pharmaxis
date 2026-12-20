"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";
import { cn } from "./cn";
import { recordClientError } from "@/lib/help-client";

type ToastTone = "success" | "error" | "info";
interface ToastItem {
  id: number;
  tone: ToastTone;
  title: string;
  description?: string;
}

const ToastContext = createContext<{ push: (t: Omit<ToastItem, "id">) => void } | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((t: Omit<ToastItem, "id">) => {
    if (t.tone === "error") recordClientError([t.title, t.description].filter(Boolean).join(" — "));
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs.slice(-3), { ...t, id }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), t.tone === "error" ? 8000 : 4500);
  }, []);
  const value = useMemo(() => ({ push }), [push]);
  // The toasts are a manual popover so they join the browser's top layer. Otherwise a message raised
  // while a native <dialog> is open (confirmations, forms) sits behind the dialog's blurred backdrop.
  // Showing it again after each new message puts it above whichever dialog opened last.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof el.showPopover !== "function") return;
    try {
      if (el.matches(":popover-open")) el.hidePopover();
      if (items.length) el.showPopover();
    } catch { /* popovers not supported: the fixed, z-indexed box still shows outside dialogs */ }
  }, [items]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div ref={box} popover="manual" style={{ inset: "auto", right: 16, bottom: 16, margin: 0 }} className="pointer-events-none fixed z-[100] flex w-[22rem] max-w-[calc(100vw-2rem)] flex-col gap-2 overflow-visible border-0 bg-transparent p-0" aria-live="polite" role="status">
        {items.map((t) => (
          <div
            key={t.id}
            className={cn(
              "pointer-events-auto flex animate-pop-in items-start gap-2.5 rounded-lg border border-l-[3px] bg-white p-3 shadow-pop",
              t.tone === "error" ? "border-danger-600/30 border-l-danger-600" : t.tone === "success" ? "border-success-600/30 border-l-success-600" : "border-line border-l-gold-500",
            )}
          >
            {t.tone === "success" ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success-600" aria-hidden />
            ) : t.tone === "error" ? (
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger-600" aria-hidden />
            ) : (
              <Info className="mt-0.5 size-4 shrink-0 text-info-600" aria-hidden />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">{t.title}</p>
              {t.description && <p className="mt-0.5 text-xs text-muted">{t.description}</p>}
            </div>
            <button className="text-faint hover:text-ink" onClick={() => setItems((xs) => xs.filter((x) => x.id !== t.id))} aria-label="Dismiss">
              <X className="size-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return {
    success: (title: string, description?: string) => ctx.push({ tone: "success", title, description }),
    error: (title: string, description?: string) => ctx.push({ tone: "error", title, description }),
    info: (title: string, description?: string) => ctx.push({ tone: "info", title, description }),
  };
}
