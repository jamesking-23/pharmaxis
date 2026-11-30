import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

/**
 * Every concept renders inside a Stage: a scroll container that is also a CSS container
 * (`container-type: inline-size`), so concepts respond to the preview frame's width
 * (desktop / tablet / mobile) through container queries instead of the window size.
 */
export interface StageCtx {
  scroller: HTMLElement | null;
  overlay: HTMLElement | null;
  /** Gallery thumbnails render statically: no rAF loops, no observers. */
  still: boolean;
  width: number;
}
const Ctx = createContext<StageCtx>({ scroller: null, overlay: null, still: false, width: 1280 });
export const useStage = () => useContext(Ctx);
export const StageProvider = ({ value, children }: { value: StageCtx; children: ReactNode }) => <Ctx.Provider value={value}>{children}</Ctx.Provider>;

export function useReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const m = matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return reduced;
}

/** True when animations should run (not a thumbnail, no reduced-motion preference). */
export function useMotion() {
  const { still } = useStage();
  return !still && !useReducedMotion();
}

/** Adds `data-in="1"` once the element enters the stage viewport. Content is visible at rest. */
export function useInView<T extends HTMLElement>(threshold = 0.18): [RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const { scroller, still } = useStage();
  const [inView, setInView] = useState(still);
  useEffect(() => {
    if (still || !ref.current) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setInView(true), io.disconnect()), { root: scroller, threshold });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [scroller, still, threshold]);
  return [ref, inView];
}

/** Reveal wrapper: elements start slightly shifted and settle when scrolled into view. */
export function Reveal({ children, as: Tag = "div", className = "", delay = 0, style }: { children: ReactNode; as?: "div" | "section" | "li" | "article" | "span" | "h2" | "p"; className?: string; delay?: number; style?: React.CSSProperties }) {
  const [ref, inView] = useInView<HTMLElement>();
  const T = Tag as "div";
  return (
    <T ref={ref as RefObject<HTMLDivElement>} className={`rv ${className}`} data-in={inView ? "1" : "0"} style={{ ...style, transitionDelay: `${delay}ms` }}>
      {children}
    </T>
  );
}

/** 0 → 1 as the element travels through the stage viewport (for scroll-linked scenes). */
export function useScrollProgress<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const { scroller, still } = useStage();
  const [p, setP] = useState(still ? 0.5 : 0);
  useEffect(() => {
    if (still) return;
    let raf = 0;
    const calc = () => {
      raf = 0;
      const el = ref.current;
      if (!el) return;
      const s = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: innerHeight, height: innerHeight };
      const r = el.getBoundingClientRect();
      const total = r.height + s.height;
      setP(Math.min(1, Math.max(0, (s.bottom - r.top) / total)));
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(calc); };
    calc();
    const target: HTMLElement | Window = scroller ?? window;
    target.addEventListener("scroll", on, { passive: true });
    return () => { target.removeEventListener("scroll", on); cancelAnimationFrame(raf); };
  }, [scroller, still]);
  return [ref, p];
}

/** Sticky-scene progress: 0 → 1 while a tall section scrolls past its sticky child. */
export function useStickyProgress<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const { scroller, still } = useStage();
  const [p, setP] = useState(still ? 0.35 : 0);
  useEffect(() => {
    if (still) return;
    let raf = 0;
    const calc = () => {
      raf = 0;
      const el = ref.current;
      if (!el) return;
      const s = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: innerHeight, height: innerHeight };
      const r = el.getBoundingClientRect();
      const range = r.height - s.height;
      setP(range <= 0 ? 0 : Math.min(1, Math.max(0, (s.top - r.top) / range)));
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(calc); };
    calc();
    const target: HTMLElement | Window = scroller ?? window;
    target.addEventListener("scroll", on, { passive: true });
    return () => { target.removeEventListener("scroll", on); cancelAnimationFrame(raf); };
  }, [scroller, still]);
  return [ref, p];
}

/** Pointer position relative to an element, −1…1 on each axis, eased. */
export function usePointer<T extends HTMLElement>(): [RefObject<T | null>, { x: number; y: number }] {
  const ref = useRef<T>(null);
  const motion = useMotion();
  const [pt, setPt] = useState({ x: 0, y: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el || !motion) return;
    let raf = 0;
    let target = { x: 0, y: 0 };
    const cur = { x: 0, y: 0 };
    const tick = () => {
      cur.x += (target.x - cur.x) * 0.08;
      cur.y += (target.y - cur.y) * 0.08;
      setPt({ x: cur.x, y: cur.y });
      raf = Math.abs(target.x - cur.x) + Math.abs(target.y - cur.y) > 0.002 ? requestAnimationFrame(tick) : 0;
    };
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      target = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: ((e.clientY - r.top) / r.height) * 2 - 1 };
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const leave = () => { target = { x: 0, y: 0 }; if (!raf) raf = requestAnimationFrame(tick); };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); cancelAnimationFrame(raf); };
  }, [motion]);
  return [ref, pt];
}

/** Counts up to `to` once visible. Only use with real, verifiable numbers. */
export function useCountUp(to: number, ms = 1400): [RefObject<HTMLSpanElement | null>, number] {
  const [ref, inView] = useInView<HTMLSpanElement>(0.4);
  const motion = useMotion();
  const [v, setV] = useState(motion ? 0 : to);
  useEffect(() => {
    if (!inView || !motion) { setV(to); return; }
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setV(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [inView, motion, to, ms]);
  return [ref, v];
}

/** requestAnimationFrame loop that runs only while motion is allowed and the element is visible. */
export function useFrame(cb: (t: number) => void, active = true) {
  const motion = useMotion();
  const cbRef = useRef(cb);
  cbRef.current = cb;
  useEffect(() => {
    if (!motion || !active) {
      // Static render (thumbnail / reduced motion): paint a few frames so canvases size up, then stop.
      let n = 0;
      let raf = 0;
      const once = () => { cbRef.current(1200); if (++n < 30) raf = requestAnimationFrame(once); };
      raf = requestAnimationFrame(once);
      return () => cancelAnimationFrame(raf);
    }
    let raf = 0;
    const loop = (t: number) => { cbRef.current(t); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [motion, active]);
}

/** Renders into the stage overlay (above the scroller), e.g. floating WhatsApp buttons. */
export function Overlay({ children }: { children: ReactNode }) {
  const { overlay, scroller, still } = useStage();
  // The overlay sits outside the concept's `.site` element, so copy its classes onto a
  // display:contents wrapper: the concept's CSS variables and scoped selectors still apply.
  const [scope, setScope] = useState("");
  useEffect(() => { setScope((scroller ?? document).querySelector(".site")?.className ?? ""); }, [scroller]);
  if (!overlay || still) return null;
  return createPortal(<div className={`${scope} stage-overlay-scope`}>{children}</div>, overlay);
}

/** In-page anchor navigation inside the stage scroller (hash links would change the lab route). */
export function scrollToId(scroller: HTMLElement | null, href: string) {
  if (!href.startsWith("#")) return;
  const behavior: ScrollBehavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  const el = (scroller ?? document).querySelector(`[data-anchor="${href.slice(1)}"]`) as HTMLElement | null;
  if (!el) return;
  if (scroller) scroller.scrollTo({ top: el.offsetTop - 64, behavior });
  else window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 72, behavior });
}

export function useAnchorNav() {
  const { scroller } = useStage();
  return (e: React.MouseEvent, href: string) => {
    if (href.startsWith("#")) {
      e.preventDefault();
      scrollToId(scroller, href);
      // On the real site (no stage), keep shareable section URLs.
      if (!scroller && href.length > 1 && href !== "#top") history.replaceState(null, "", href);
      if (!scroller && href === "#top") history.replaceState(null, "", location.pathname);
    }
  };
}
