"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, MousePointerClick, X } from "lucide-react";
import { helpTour } from "@pharmaxis/core/help-center";
import { cn } from "@/components/ui/cn";

function visible(el: Element): el is HTMLElement {
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const s = getComputedStyle(el);
  return s.visibility !== "hidden" && s.display !== "none" && (el as HTMLElement).offsetParent !== null || s.position === "fixed";
}
const norm = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").replace(/[*:]+$/, "").trim().toLowerCase();

/** Finds a tour target on the real page. Never creates or changes anything. */
export function findTourTarget(target: string): HTMLElement | null {
  const [kind, ...rest] = target.split(":");
  const value = rest.join(":");
  let candidates: Element[] = [];
  if (!value) candidates = [...document.querySelectorAll(`[data-tour="${CSS.escape(target)}"]`)];
  else if (kind === "field") candidates = [...document.querySelectorAll("[data-field]")].filter((e) => norm(e.getAttribute("data-field")) === norm(value));
  else if (kind === "aria") candidates = [...document.querySelectorAll(`[aria-label="${CSS.escape(value)}"]`)];
  else if (kind === "button") candidates = [...document.querySelectorAll("button, a[href], [role=button]")].filter((e) => norm(e.textContent).startsWith(norm(value)));
  else if (kind === "section") {
    candidates = [...document.querySelectorAll("h1, h2, h3, legend")]
      .filter((h) => norm(h.textContent) === norm(value))
      .map((h) => h.closest("section, fieldset, .card") ?? h);
  }
  return (candidates.find(visible) as HTMLElement | undefined) ?? null;
}

type Rect = { top: number; left: number; width: number; height: number };
const PAD = 8;

/**
 * Runs the guided tour named in `?tour=` on the page it belongs to. The page underneath is covered by a
 * transparent layer while the tour runs, so nothing can be clicked, typed or saved by following it.
 */
export function TourRunner({ allowed }: { allowed?: string[] }) {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const id = params.get("tour");
  const tour = helpTour(id);
  const active = !!tour && tour.platform === "web" && pathname === tour.route && (!allowed || allowed.includes(tour.id));
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [missing, setMissing] = useState(false);
  const [vw, setVw] = useState({ w: 1024, h: 768 });
  const cardRef = useRef<HTMLDivElement>(null);
  const [cardH, setCardH] = useState(220);
  const targetRef = useRef<HTMLElement | null>(null);

  const close = useCallback(() => {
    const next = new URLSearchParams(params.toString());
    next.delete("tour");
    const q = next.toString();
    router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
  }, [params, pathname, router]);

  // Reset when another tour starts.
  const [shownId, setShownId] = useState(id);
  if (shownId !== id) { setShownId(id); setStep(0); setRect(null); setMissing(false); }

  const current = active ? tour.steps[Math.min(step, tour.steps.length - 1)] : undefined;

  // Locate the target (the page may still be rendering, so retry briefly), then follow it on scroll/resize.
  useEffect(() => {
    if (!current) return;
    let cancelled = false;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const measure = () => {
      const el = targetRef.current;
      setVw({ w: window.innerWidth, h: window.innerHeight });
      if (!el || !el.isConnected) { setRect(null); return; }
      const r = el.getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    const locate = () => {
      if (cancelled) return;
      if (!current.target) { targetRef.current = null; setMissing(false); measure(); return; }
      const el = findTourTarget(current.target);
      if (el) {
        targetRef.current = el;
        setMissing(false);
        const r = el.getBoundingClientRect();
        if (r.top < 72 || r.bottom > window.innerHeight - 40) el.scrollIntoView({ block: r.height > window.innerHeight * 0.6 ? "start" : "center", behavior: "smooth" });
        measure();
        timer = setTimeout(measure, 380);
      } else if (++tries < 12) timer = setTimeout(locate, 150);
      else { targetRef.current = null; setMissing(true); measure(); }
    };
    locate();
    const onMove = () => measure();
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => { cancelled = true; clearTimeout(timer); window.removeEventListener("resize", onMove); window.removeEventListener("scroll", onMove, true); };
  }, [current]);

  useLayoutEffect(() => {
    if (cardRef.current) setCardH(cardRef.current.offsetHeight);
  }, [step, missing, vw.w, active]);

  useEffect(() => {
    if (!active) return;
    cardRef.current?.focus();
  }, [active, step]);

  useEffect(() => {
    if (!active) return;
    const total = tour.steps.length;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); if (step < total - 1) setStep(step + 1); else close(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); setStep(Math.max(0, step - 1)); }
      else if (e.key === "Tab" && cardRef.current) {
        const f = [...cardRef.current.querySelectorAll<HTMLElement>("button")];
        const first = f[0], last = f[f.length - 1];
        if (!first || !last) return;
        if (e.shiftKey && (document.activeElement === first || document.activeElement === cardRef.current)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [active, tour, step, close]);

  if (!active || !current) return null;
  const total = tour.steps.length;
  const last = step >= total - 1;
  const mobile = vw.w < 640;
  const hole = rect && current.target && !missing
    ? { top: Math.max(4, rect.top - PAD), left: Math.max(4, rect.left - PAD), width: Math.min(rect.width + PAD * 2, vw.w - 8), height: Math.min(rect.height + PAD * 2, vw.h - 8) }
    : null;

  // Card placement: below the target if it fits, else above, else pinned to the bottom of the screen.
  const W = Math.min(380, vw.w - 24);
  let style: React.CSSProperties;
  if (!hole) style = { left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: W };
  else if (mobile) style = hole.top + hole.height / 2 > vw.h / 2 ? { left: 12, right: 12, top: 12 } : { left: 12, right: 12, bottom: 12 };
  else {
    const left = Math.min(Math.max(12, hole.left), vw.w - W - 12);
    const below = hole.top + hole.height + 12;
    const above = hole.top - 12 - cardH;
    if (below + cardH < vw.h - 12) style = { left, top: below, width: W };
    else if (above > 12) style = { left, top: above, width: W };
    else style = { left: Math.min(Math.max(12, hole.left + hole.width + 12), vw.w - W - 12), top: Math.max(12, Math.min(hole.top, vw.h - cardH - 12)), width: W };
  }

  return (
    <div data-tour-runner className="no-print fixed inset-0 z-[70]" aria-live="polite">
      {/* Blocks every click on the page: a tour explains, it never acts. */}
      <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.preventDefault()} />
      {hole ? (
        <div aria-hidden className="pointer-events-none absolute rounded-xl ring-2 ring-gold-400 transition-all duration-300 ease-out"
          style={{ ...hole, boxShadow: "0 0 0 9999px rgba(4, 21, 15, 0.58), 0 0 0 6px rgba(201, 168, 92, 0.25)" }} />
      ) : (
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-forest-950/60" />
      )}
      <div ref={cardRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="tour-step-title" aria-describedby="tour-step-body"
        className={cn("absolute animate-pop-in rounded-2xl border border-gold-500/30 bg-white p-5 shadow-pop outline-none", mobile && "max-h-[60vh] overflow-y-auto")}
        style={style}>
        <div className="flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-lg bg-forest-900 text-gold-300"><MousePointerClick className="size-3.5" aria-hidden /></span>
          <p className="min-w-0 flex-1 truncate text-2xs font-semibold uppercase tracking-[0.12em] text-gold-700">{tour.title}</p>
          <button type="button" onClick={close} aria-label="Exit tour" className="rounded p-1 text-muted hover:bg-cloud hover:text-ink"><X className="size-4" /></button>
        </div>
        <h2 id="tour-step-title" className="mt-3 text-lg font-semibold leading-snug text-ink">{current.title}</h2>
        <p id="tour-step-body" className="mt-1.5 text-sm leading-relaxed text-ink-2">{current.body}</p>
        {missing && (
          <p className="mt-3 rounded-lg bg-cloud px-3 py-2 text-xs text-muted">
            This part isn’t on your screen right now. It may need a wider window, an open cash session, or a permission your role doesn’t have.
          </p>
        )}
        <div className="mt-4 flex items-center gap-2">
          <div className="flex flex-1 items-center gap-1" aria-label={`Step ${step + 1} of ${total}`}>
            {tour.steps.map((_, i) => <span key={i} className={cn("h-1.5 rounded-full transition-all", i === step ? "w-5 bg-gold-500" : i < step ? "w-1.5 bg-brand-600" : "w-1.5 bg-line-strong")} />)}
            <span className="ml-1.5 text-2xs tabular-nums text-muted">{step + 1}/{total}</span>
          </div>
          {step === 0 && !last && <button type="button" onClick={close} className="rounded-md px-2.5 py-1.5 text-sm font-medium text-muted hover:text-ink">Skip</button>}
          {step > 0 && (
            <button type="button" onClick={() => setStep(step - 1)} className="inline-flex items-center gap-1 rounded-md border border-line px-2.5 py-1.5 text-sm font-semibold text-ink-2 hover:bg-cloud">
              <ArrowLeft className="size-3.5" aria-hidden />Back
            </button>
          )}
          <button type="button" onClick={() => (last ? close() : setStep(step + 1))} data-testid="tour-next"
            className="inline-flex items-center gap-1 rounded-md bg-brand-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-800">
            {last ? <><Check className="size-3.5" aria-hidden />Done</> : <>Next<ArrowRight className="size-3.5" aria-hidden /></>}
          </button>
        </div>
      </div>
    </div>
  );
}
