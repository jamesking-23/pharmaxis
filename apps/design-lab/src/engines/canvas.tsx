import { useEffect, useMemo, useRef, useState } from "react";
import { DEMO_PRODUCTS } from "../content";
import { useFrame, useInView, useMotion, usePointer } from "../runtime";

/** Sizes a canvas to its CSS box at device pixel ratio; returns a 2D context getter. */
function useCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  const size = useRef({ w: 0, h: 0, dpr: 1 });
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ro = new ResizeObserver(() => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const r = c.getBoundingClientRect();
      size.current = { w: r.width, h: r.height, dpr };
      c.width = Math.max(1, Math.round(r.width * dpr));
      c.height = Math.max(1, Math.round(r.height * dpr));
    });
    ro.observe(c);
    return () => ro.disconnect();
  }, []);
  return { ref, size };
}

const rand = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

type Pill = { x: number; y: number; z: number; rot: number; spin: number; kind: "capsule" | "tablet" | "round"; c1: string; c2: string; s: number; drift: number };

/**
 * Floating pharmaceutical objects in a pseudo-3D volume. Capsules (two-tone), scored
 * tablets and round pills drift, spin and parallax with the pointer.
 */
export function CapsuleField({ palette = ["#087F83", "#EAF3F4", "#142C43", "#D99A30"], count = 26, className = "", kinds = ["capsule", "tablet", "round"], speed = 1, background }: { palette?: string[]; count?: number; className?: string; kinds?: Pill["kind"][]; speed?: number; background?: string }) {
  const { ref, size } = useCanvas();
  const [wrap, ptr] = usePointer<HTMLDivElement>();
  const [vis, inView] = useInView<HTMLDivElement>(0.01);
  const pills = useMemo<Pill[]>(() => {
    const r = rand(7 + count);
    return Array.from({ length: count }, (_, i) => ({
      x: r() * 2 - 1, y: r() * 2 - 1, z: r(), rot: r() * Math.PI * 2, spin: (r() - 0.5) * 0.6,
      kind: kinds[i % kinds.length]!, c1: palette[i % palette.length]!, c2: palette[(i + 1) % palette.length]!, s: 0.6 + r() * 0.8, drift: r() * Math.PI * 2,
    }));
  }, [count, palette, kinds]);
  const ptrRef = useRef(ptr);
  ptrRef.current = ptr;
  const draw = (t: number) => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d")!;
    const { w, h, dpr } = size.current;
    if (!w) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const sec = (t / 1000) * speed;
    const sorted = [...pills].sort((a, b) => a.z - b.z);
    for (const p of sorted) {
      const depth = 0.35 + p.z * 0.9;
      const px = w / 2 + (p.x * w * 0.55) + Math.sin(sec * 0.3 + p.drift) * 18 * depth + ptrRef.current.x * 40 * depth;
      const py = h / 2 + (p.y * h * 0.55) + Math.cos(sec * 0.25 + p.drift) * 14 * depth + ptrRef.current.y * 30 * depth;
      const sz = Math.min(w, h) * 0.07 * p.s * depth;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(p.rot + sec * p.spin);
      ctx.globalAlpha = 0.35 + depth * 0.6;
      ctx.shadowColor = "rgba(0,0,0,0.25)";
      ctx.shadowBlur = 18 * depth;
      ctx.shadowOffsetY = 8 * depth;
      if (p.kind === "capsule") {
        const L = sz * 2.4, R = sz * 0.55;
        const half = (col: string, dir: number) => {
          const g = ctx.createLinearGradient(0, -R, 0, R);
          g.addColorStop(0, shade(col, 40)); g.addColorStop(0.45, col); g.addColorStop(1, shade(col, -45));
          ctx.fillStyle = g;
          ctx.beginPath();
          if (dir < 0) { ctx.moveTo(0, -R); ctx.lineTo(-L / 2 + R, -R); ctx.arc(-L / 2 + R, 0, R, -Math.PI / 2, Math.PI / 2, true); ctx.lineTo(0, R); }
          else { ctx.moveTo(0, -R); ctx.lineTo(L / 2 - R, -R); ctx.arc(L / 2 - R, 0, R, -Math.PI / 2, Math.PI / 2); ctx.lineTo(0, R); }
          ctx.closePath(); ctx.fill();
        };
        half(p.c1, -1); ctx.shadowColor = "transparent"; half(p.c2, 1);
        ctx.fillStyle = "rgba(255,255,255,0.45)";
        ctx.beginPath(); ctx.ellipse(-L * 0.18, -R * 0.45, L * 0.22, R * 0.16, 0, 0, Math.PI * 2); ctx.fill();
      } else {
        const rx = sz * (p.kind === "tablet" ? 1.25 : 0.95), ry = sz * (p.kind === "tablet" ? 0.85 : 0.95);
        const g = ctx.createRadialGradient(-rx * 0.3, -ry * 0.4, 1, 0, 0, rx * 1.2);
        g.addColorStop(0, shade(p.c1, 55)); g.addColorStop(0.6, p.c1); g.addColorStop(1, shade(p.c1, -40));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
        if (p.kind === "tablet") { ctx.shadowColor = "transparent"; ctx.strokeStyle = "rgba(0,0,0,0.18)"; ctx.lineWidth = Math.max(1, sz * 0.06); ctx.beginPath(); ctx.moveTo(-rx * 0.7, 0); ctx.lineTo(rx * 0.7, 0); ctx.stroke(); }
      }
      ctx.restore();
    }
  };
  useFrame(draw, inView);
  return (
    <div ref={(n) => { wrap.current = n; vis.current = n; }} className={`eng-canvas ${className}`} style={{ background }}>
      <canvas ref={ref} aria-hidden="true" />
    </div>
  );
}

/** Lightens (amt > 0) or darkens a hex colour. */
export function shade(hex: string, amt: number) {
  const n = hex.replace("#", "");
  const full = n.length === 3 ? n.split("").map((c) => c + c).join("") : n;
  const num = parseInt(full, 16);
  const clamp = (v: number) => Math.max(0, Math.min(255, v));
  const r = clamp((num >> 16) + amt), g = clamp(((num >> 8) & 255) + amt), b = clamp((num & 255) + amt);
  return `rgb(${r},${g},${b})`;
}

/** Rotating molecular structure (atoms on a sphere joined by bonds), pointer-steered. */
export function Molecule({ color = "#2dd4bf", bond = "rgba(45,212,191,0.35)", atoms = 46, className = "", glow = true }: { color?: string; bond?: string; atoms?: number; className?: string; glow?: boolean }) {
  const { ref, size } = useCanvas();
  const [wrap, ptr] = usePointer<HTMLDivElement>();
  const [vis, inView] = useInView<HTMLDivElement>(0.01);
  const pts = useMemo(() => {
    const r = rand(atoms * 3);
    return Array.from({ length: atoms }, (_, i) => {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / atoms), th = Math.PI * (1 + Math.sqrt(5)) * i;
      const rr = 0.75 + r() * 0.3;
      return { x: Math.cos(th) * Math.sin(phi) * rr, y: Math.sin(th) * Math.sin(phi) * rr, z: Math.cos(phi) * rr, big: r() > 0.8 };
    });
  }, [atoms]);
  const edges = useMemo(() => {
    const e: [number, number][] = [];
    pts.forEach((a, i) => pts.forEach((b, j) => { if (j > i && Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.55) e.push([i, j]); }));
    return e;
  }, [pts]);
  const ptrRef = useRef(ptr);
  ptrRef.current = ptr;
  useFrame((t) => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d")!;
    const { w, h, dpr } = size.current;
    if (!w) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const ay = t / 6000 + ptrRef.current.x * 0.8, ax = 0.4 + ptrRef.current.y * 0.5;
    const R = Math.min(w, h) * 0.42;
    const proj = pts.map((p) => {
      const x1 = p.x * Math.cos(ay) - p.z * Math.sin(ay), z1 = p.x * Math.sin(ay) + p.z * Math.cos(ay);
      const y1 = p.y * Math.cos(ax) - z1 * Math.sin(ax), z2 = p.y * Math.sin(ax) + z1 * Math.cos(ax);
      const k = 1.6 / (2.4 - z2);
      return { x: w / 2 + x1 * R * k, y: h / 2 + y1 * R * k, z: z2, big: p.big };
    });
    ctx.lineWidth = 1;
    for (const [i, j] of edges) {
      const a = proj[i]!, b = proj[j]!;
      ctx.strokeStyle = bond;
      ctx.globalAlpha = 0.25 + ((a.z + b.z) / 2 + 1) * 0.35;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    for (const p of [...proj].sort((a, b) => a.z - b.z)) {
      const s = (p.big ? 6 : 3.2) * (1.2 + p.z * 0.5);
      ctx.globalAlpha = 0.45 + (p.z + 1) * 0.28;
      if (glow) { ctx.shadowColor = color; ctx.shadowBlur = 14; }
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.globalAlpha = 1;
  }, inView);
  return (
    <div ref={(n) => { wrap.current = n; vis.current = n; }} className={`eng-canvas ${className}`}>
      <canvas ref={ref} aria-hidden="true" />
    </div>
  );
}

/** Glowing data particles streaming along gentle curves (inventory "flow"). */
export function ParticleFlow({ color = "#7dd3fc", count = 140, className = "", direction = "up" }: { color?: string; count?: number; className?: string; direction?: "up" | "right" }) {
  const { ref, size } = useCanvas();
  const [vis, inView] = useInView<HTMLDivElement>(0.01);
  const parts = useMemo(() => { const r = rand(count); return Array.from({ length: count }, () => ({ u: r(), v: r(), sp: 0.02 + r() * 0.06, s: 0.6 + r() * 1.8, ph: r() * 6.28 })); }, [count]);
  useFrame((t) => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d")!;
    const { w, h, dpr } = size.current;
    if (!w) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const sec = t / 1000;
    ctx.fillStyle = color;
    for (const p of parts) {
      const prog = (p.v + sec * p.sp) % 1;
      const wob = Math.sin(prog * 6 + p.ph + sec * 0.5) * 22;
      const x = direction === "up" ? p.u * w + wob : prog * w;
      const y = direction === "up" ? h - prog * h : p.u * h + wob;
      ctx.globalAlpha = Math.sin(prog * Math.PI) * 0.85;
      ctx.shadowColor = color; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(x, y, p.s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;
  }, inView);
  return <div ref={vis} className={`eng-canvas ${className}`}><canvas ref={ref} aria-hidden="true" /></div>;
}

/** Deterministic EAN-like bar pattern from a code string. */
export function barPattern(code: string, n = 46) {
  let s = 0;
  for (const ch of code) s = (s * 31 + ch.charCodeAt(0)) % 100003;
  const r = rand(s + 1);
  return Array.from({ length: n }, (_, i) => (i < 3 || i > n - 4 || i === Math.floor(n / 2) ? 2 : 1 + Math.floor(r() * 3)));
}

export function Barcode({ code = "6009880000011", className = "", bars = 46 }: { code?: string; className?: string; bars?: number }) {
  const pattern = useMemo(() => barPattern(code, bars), [code, bars]);
  return (
    <div className={`eng-barcode ${className}`} aria-hidden="true">
      <div className="bc-bars">{pattern.map((w, i) => <i key={i} style={{ flexGrow: w, opacity: i % 2 ? 0 : 1 }} />)}</div>
      <span className="bc-code">{code}</span>
    </div>
  );
}

/**
 * Barcode scanning scene: a beam sweeps the barcode, then the matching inventory record
 * appears (batch, expiry, stock). Cycles through sample products.
 */
export function ScanScene({ className = "", label = "Scanning" }: { className?: string; label?: string }) {
  const motion = useMotion();
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<"scan" | "found">("found");
  useEffect(() => {
    if (!motion) return;
    let alive = true;
    const run = async () => {
      while (alive) {
        setPhase("scan");
        await new Promise((r) => setTimeout(r, 1700));
        if (!alive) return;
        setPhase("found");
        await new Promise((r) => setTimeout(r, 2600));
        if (!alive) return;
        setI((x) => (x + 1) % DEMO_PRODUCTS.length);
      }
    };
    void run();
    return () => { alive = false; };
  }, [motion]);
  const p = DEMO_PRODUCTS[i]!;
  const code = `60098800${String(10000 + i * 137).slice(-5)}`;
  return (
    <div className={`eng-scan ${className}`} data-phase={phase}>
      <div className="sc-target">
        <Barcode code={code} />
        <div className="sc-beam" aria-hidden="true" />
        <span className="sc-corner tl" /><span className="sc-corner tr" /><span className="sc-corner bl" /><span className="sc-corner br" />
      </div>
      <div className="sc-result" aria-live="polite">
        <p className="sc-status">{phase === "scan" ? `${label}…` : "Match found"}</p>
        <p className="sc-name">{p.name}</p>
        <dl>
          <div><dt>Batch</dt><dd>{p.batch}</dd></div>
          <div><dt>Expiry</dt><dd>{p.expiry}</dd></div>
          <div><dt>In stock</dt><dd>{p.stock.toLocaleString()} {p.unit}s</dd></div>
        </dl>
      </div>
    </div>
  );
}
