import { useEffect, useRef, useState, type ReactNode } from "react";
import { compact, type Product, ugx } from "./data";
import { useApp } from "./state";

/* ---------- Icons (24px stroke icons) ---------- */
const PATHS: Record<string, string> = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  cart: "M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h9.2a1 1 0 0 0 1-.8L20 8H6.2M9 20.5a1 1 0 1 0 0-.01M17 20.5a1 1 0 1 0 0-.01",
  box: "M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8",
  truck: "M3 6h11v10H3zM14 9h4l3 3v4h-7M7.5 18.5a1.5 1.5 0 1 0 0-.01M17.5 18.5a1.5 1.5 0 1 0 0-.01",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  bell: "M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  menu: "M4 6h16M4 12h16M4 18h16",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5",
  scan: "M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 9v6M10 9v6M13 9v6M17 9v6",
  plus: "M12 5v14M5 12h14", minus: "M5 12h14", x: "M6 6l12 12M18 6 6 18", check: "M5 12.5 10 17 19 7",
  chevron: "M9 6l6 6-6 6", back: "M15 6l-6 6 6 6", down: "M6 9l6 6 6-6",
  filter: "M4 5h16l-6 8v5l-4 2v-7z", torch: "M9 2h6l-1 6h-4zM10 8h4v12a2 2 0 0 1-4 0zM12 12v2",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0", store: "M4 9 5 4h14l1 5M4 9v11h16V9M4 9a3 3 0 0 0 5 1 3 3 0 0 0 6 0 3 3 0 0 0 5-1M10 20v-5h4v5",
  alert: "M12 3 2 20h20zM12 10v4M12 17.5v.01", clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  logout: "M9 21H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h4M16 17l5-5-5-5M21 12H9", refresh: "M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5",
  trash: "M4 7h16M10 11v6M14 11v6M5 7l1 13a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-13M9 7V4h6v3", cash: "M2 6h20v12H2zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 9v.01M18 15v.01",
  phone: "M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2", wifi: "M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0M12 19h.01",
  wifioff: "M2 2l20 20M8.5 15.5a5 5 0 0 1 7 0M5 12a10 10 0 0 1 5-2.6M19 12a10 10 0 0 0-2.4-1.6M2 8.5A15 15 0 0 1 7 5.6M22 8.5A15 15 0 0 0 12 5M12 19h.01",
  receipt: "M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM9 8h6M9 12h6M9 16h4", pill: "M10.5 20.5a5 5 0 0 1-7-7l10-10a5 5 0 0 1 7 7zM8.5 8.5l7 7",
  calendar: "M4 5h16v16H4zM4 10h16M9 3v4M15 3v4", shield: "M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z", sparkle: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7z",
  up: "M7 14l5-5 5 5", grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z", fingerprint: "M12 11v3a8 8 0 0 0 1 4M8 12a4 4 0 0 1 8 0v2M5 13a7 7 0 0 1 14-1M7.5 19a10 10 0 0 0 1-5M16 18a16 16 0 0 0 .5-3",
  building: "M4 21V5l8-3 8 3v16M9 21v-4h6v4M8 8h.01M12 8h.01M16 8h.01M8 12h.01M12 12h.01M16 12h.01", users: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7M22 21a7 7 0 0 0-4-6.3",
  doc: "M6 2h9l5 5v15H6zM14 2v6h6M9 13h8M9 17h6", sync: "M4 12a8 8 0 0 1 14-5l2 2M20 12a8 8 0 0 1-14 5l-2-2M20 4v5h-5M4 20v-5h5",
};
export function Icon({ name, size = 22, className, stroke = 1.9 }: { name: keyof typeof PATHS | string; size?: number; className?: string; stroke?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={PATHS[name] ?? PATHS.more} />
    </svg>
  );
}

export function Mark({ size = 28, bg = "#C9A85C", fg = "#0B2E24", x = "#0B2E24", className }: { size?: number; bg?: string; fg?: string; x?: string; className?: string }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} className={className} aria-hidden="true">
      <rect width="32" height="32" rx="7" fill={bg} />
      <path d="M11 8h6.5a5.5 5.5 0 0 1 0 11H14v5h-3V8Zm3 3v5h3.4a2.5 2.5 0 0 0 0-5H14Z" fill={fg} />
      <path d="M20.5 19.5 25 24m0-4.5L20.5 24" stroke={x} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/* ---------- Motion helpers ---------- */
export function useCount(to: number, ms = 900) {
  const { still } = useApp();
  const [v, setV] = useState(still ? to : 0);
  useEffect(() => {
    if (still) { setV(to); return; }
    let raf = 0; const t0 = performance.now(); const from = 0;
    const step = (t: number) => { const k = Math.min(1, (t - t0) / ms); setV(from + (to - from) * (1 - Math.pow(1 - k, 3))); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, ms, still]);
  return v;
}
export function Count({ value, money, className }: { value: number; money?: boolean; className?: string }) {
  const v = useCount(value);
  return <span className={className}>{money ? ugx(v) : Math.round(v).toLocaleString("en-US")}</span>;
}

/* ---------- Charts (animated SVG, demo data) ---------- */
export function Bars({ data, labels, className = "", highlight = data.length - 1, onPick }: { data: number[]; labels?: string[]; className?: string; highlight?: number; onPick?: (i: number) => void }) {
  const max = Math.max(...data);
  const [sel, setSel] = useState(highlight);
  return (
    <div className={`ax-bars ${className}`} role="img" aria-label="Bar chart (sample data)">
      {data.map((v, i) => (
        <button key={i} type="button" className="ax-bar" data-on={i === sel ? "1" : "0"} onClick={() => { setSel(i); onPick?.(i); }} aria-label={`${labels?.[i] ?? i}: ${compact(v)}`}>
          <span className="ax-bar-tip">{compact(v)}</span>
          <i style={{ height: `${(v / max) * 100}%`, animationDelay: `${i * 45}ms` }} />
          {labels && <small>{labels[i]}</small>}
        </button>
      ))}
    </div>
  );
}
export function Spark({ data, className = "", fill = true }: { data: number[]; className?: string; fill?: boolean }) {
  const max = Math.max(...data), min = Math.min(...data);
  const pts = data.map((v, i) => [(i / (data.length - 1)) * 100, 36 - ((v - min) / (max - min || 1)) * 32]);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0]!.toFixed(1)} ${p[1]!.toFixed(1)}`).join(" ");
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" className={`ax-spark ${className}`} aria-hidden="true">
      {fill && <path d={`${d} L100 40 L0 40Z`} className="ax-spark-fill" />}
      <path d={d} className="ax-spark-line" pathLength={1} />
      <circle cx={pts[pts.length - 1]![0]} cy={pts[pts.length - 1]![1]} r="2.2" className="ax-spark-dot" />
    </svg>
  );
}
export function Donut({ data, className = "", size = 120 }: { data: { label: string; value: number }[]; className?: string; size?: number }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  let acc = 0;
  const [sel, setSel] = useState(0);
  return (
    <div className={`ax-donut ${className}`}>
      <svg viewBox="0 0 42 42" width={size} height={size} role="img" aria-label="Sales by category (sample)">
        {data.map((d, i) => {
          const len = (d.value / total) * 100; const off = 25 - acc; acc += len;
          return <circle key={d.label} cx="21" cy="21" r="15.9" fill="none" className={`ax-donut-seg s${i}`} data-on={i === sel ? "1" : "0"} strokeDasharray={`${len} ${100 - len}`} strokeDashoffset={off} onClick={() => setSel(i)} />;
        })}
        <text x="21" y="20" className="ax-donut-v">{data[sel]!.value}%</text>
        <text x="21" y="25.5" className="ax-donut-l">{data[sel]!.label}</text>
      </svg>
      <ul>{data.map((d, i) => <li key={d.label}><button type="button" data-on={i === sel ? "1" : "0"} onClick={() => setSel(i)}><i className={`s${i}`} />{d.label}<b>{d.value}%</b></button></li>)}</ul>
    </div>
  );
}
export function Ring({ value, label, className = "" }: { value: number; label: string; className?: string }) {
  const { still } = useApp();
  const [v, setV] = useState(still ? value : 0);
  useEffect(() => { const t = setTimeout(() => setV(value), 60); return () => clearTimeout(t); }, [value]);
  return (
    <div className={`ax-ring ${className}`}>
      <svg viewBox="0 0 42 42"><circle cx="21" cy="21" r="17" className="ax-ring-bg" /><circle cx="21" cy="21" r="17" className="ax-ring-fg" strokeDasharray={`${v * 1.068} 106.8`} /></svg>
      <span><b>{value}%</b><small>{label}</small></span>
    </div>
  );
}

/* ---------- Structural helpers ---------- */
export function Skeleton({ lines = 4, className = "" }: { lines?: number; className?: string }) {
  return <div className={`ax-skel ${className}`} aria-busy="true" aria-label="Loading">{Array.from({ length: lines }, (_, i) => <i key={i} style={{ width: `${92 - (i % 3) * 18}%` }} />)}</div>;
}
export function Empty({ icon = "box", title, body, action }: { icon?: string; title: string; body?: string; action?: ReactNode }) {
  return <div className="ax-empty"><span className="ax-empty-ic"><Icon name={icon} size={26} /></span><b>{title}</b>{body && <p>{body}</p>}{action}</div>;
}
export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="ax-switch" onClick={() => onChange(!on)}><i /></button>;
}

/** Scroll area with pull-to-refresh (drag down past the top) and a progress indicator. */
export function Scroll({ children, className = "", onRefresh }: { children: ReactNode; className?: string; onRefresh?: () => void }) {
  const { refreshing, refresh } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  const [pull, setPull] = useState(0);
  const start = useRef<number | null>(null);
  const down = (y: number) => { if ((ref.current?.scrollTop ?? 1) <= 0) start.current = y; };
  const move = (y: number) => { if (start.current != null) setPull(Math.max(0, Math.min(90, (y - start.current) * 0.5))); };
  const up = () => { if (pull > 56) (onRefresh ?? refresh)(); setPull(0); start.current = null; };
  return (
    <div ref={ref} className={`ax-scroll ${className}`} onPointerDown={(e) => down(e.clientY)} onPointerMove={(e) => e.buttons && move(e.clientY)} onPointerUp={up} onPointerLeave={up}>
      <div className="ax-ptr" style={{ height: refreshing ? 48 : pull }} data-ready={pull > 56 ? "1" : "0"} data-busy={refreshing ? "1" : "0"} aria-hidden={!refreshing}>
        <Icon name="refresh" size={18} className="ax-ptr-ic" />
      </div>
      {children}
    </div>
  );
}

/** Bottom sheet with drag handle; drag down to dismiss. */
export function BottomSheet({ open, onClose, title, children, className = "" }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; className?: string }) {
  const [dy, setDy] = useState(0);
  const start = useRef<number | null>(null);
  if (!open) return null;
  return (
    <div className={`ax-sheet-wrap ${className}`} role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : "Sheet"}>
      <button type="button" className="ax-scrim" aria-label="Close" onClick={onClose} />
      <div className="ax-sheet" style={{ transform: dy ? `translateY(${dy}px)` : undefined }}>
        <div className="ax-handle" onPointerDown={(e) => { start.current = e.clientY; (e.target as HTMLElement).setPointerCapture(e.pointerId); }} onPointerMove={(e) => start.current != null && setDy(Math.max(0, e.clientY - start.current))} onPointerUp={() => { if (dy > 80) onClose(); setDy(0); start.current = null; }}><i /></div>
        {title && <h3 className="ax-sheet-title">{title}</h3>}
        <div className="ax-sheet-body">{children}</div>
      </div>
    </div>
  );
}

/** Row that can be swiped left to reveal an action (or tapped). */
export function SwipeRow({ children, onSwipe, actionLabel = "Dismiss", className = "" }: { children: ReactNode; onSwipe: () => void; actionLabel?: string; className?: string }) {
  const [dx, setDx] = useState(0);
  const start = useRef<number | null>(null);
  return (
    <div className={`ax-swipe ${className}`}>
      <button type="button" className="ax-swipe-act" onClick={onSwipe} tabIndex={-1}>{actionLabel}</button>
      <div className="ax-swipe-fg" style={{ transform: `translateX(${dx}px)` }}
        onPointerDown={(e) => { start.current = e.clientX; }} onPointerMove={(e) => e.buttons && start.current != null && setDx(Math.min(0, Math.max(-140, e.clientX - start.current)))}
        onPointerUp={() => { if (dx < -100) onSwipe(); setDx(dx < -50 ? -96 : 0); start.current = null; }}>
        {children}
      </div>
    </div>
  );
}

export function Snackbar() {
  const { toast } = useApp();
  if (!toast) return null;
  return <div key={toast.id} className="ax-toast" data-tone={toast.tone} role="status"><Icon name={toast.tone === "error" ? "alert" : toast.tone === "success" ? "check" : "sparkle"} size={18} /><span>{toast.text}</span></div>;
}

export function StockBadge({ p, className = "" }: { p: Product; className?: string }) {
  const on = p.batches.filter((b) => b.status === "available").reduce((s, b) => s + b.qty, 0);
  const st = on === 0 ? "out" : on <= p.reorder ? "low" : "ok";
  return <span className={`ax-stock ${className}`} data-s={st}>{st === "out" ? "Out of stock" : st === "low" ? `Low · ${on}` : `${on.toLocaleString()} ${p.unit}s`}</span>;
}

/* ---------- Barcode scanner (simulated camera in the lab; native camera in the app) ---------- */
export function Scanner({ className = "" }: { className?: string }) {
  const { scanner, closeScanner, toggleTorch, simulateScan, scanRetry, grantCamera, denyCamera, still } = useApp();
  useEffect(() => {
    if (!scanner || scanner.phase !== "scanning" || still) return;
    const t = setTimeout(() => simulateScan(true), 2600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanner?.phase]);
  if (!scanner) return null;
  const { phase, torch, found } = scanner;
  return (
    <div className={`ax-scanner ${className}`} data-phase={phase} data-torch={torch ? "1" : "0"} role="dialog" aria-label="Barcode scanner">
      <div className="ax-cam" aria-hidden="true"><div className="ax-cam-shelf" /><div className="ax-cam-box"><svg viewBox="0 0 100 40" preserveAspectRatio="none">{Array.from({ length: 34 }, (_, i) => <rect key={i} x={i * 2.9 + 1} y="2" width={[1.2, 0.6, 2, 0.8][i % 4]} height="30" fill="#111" />)}</svg><small>6009880010013</small></div></div>
      <div className="ax-scan-top">
        <button type="button" className="ax-scan-btn" onClick={closeScanner} aria-label="Close scanner"><Icon name="x" /></button>
        <span className="ax-scan-title">{scanner.target === "pos" ? "Scan to add to sale" : "Scan to look up"}</span>
        <button type="button" className="ax-scan-btn" aria-pressed={torch} onClick={toggleTorch} aria-label={torch ? "Turn torch off" : "Turn torch on"}><Icon name="torch" /></button>
      </div>
      {phase === "denied" ? (
        <div className="ax-scan-denied"><Icon name="shield" size={30} /><b>Camera permission needed</b><p>Allow camera access to scan barcodes. You can still type the code.</p><button type="button" className="ax-scan-cta" onClick={grantCamera}>Allow camera</button></div>
      ) : (
        <div className="ax-frame" data-phase={phase}>
          <i className="tl" /><i className="tr" /><i className="bl" /><i className="br" />
          {phase === "scanning" && <span className="ax-laser" />}
          {phase === "starting" && <span className="ax-focus">Focusing…</span>}
          {phase === "found" && <span className="ax-found"><Icon name="check" size={34} stroke={2.6} /></span>}
        </div>
      )}
      <div className="ax-scan-sheet">
        {phase === "found" && found ? (
          <div className="ax-scan-result" data-ok="1"><b>{found.name}</b><span>{scanner.target === "pos" ? "Added to the sale" : "Opening product"} · {ugx(found.price)}</span></div>
        ) : phase === "notfound" ? (
          <div className="ax-scan-result" data-ok="0"><b>No product with this barcode</b><span>Check the code or add it to a product.</span><button type="button" onClick={scanRetry}>Try again</button></div>
        ) : phase === "denied" ? null : (
          <>
            <p className="ax-scan-hint">Hold the barcode inside the frame. It scans automatically.</p>
            <div className="ax-scan-demo"><button type="button" onClick={() => simulateScan(true)}>Simulate scan</button><button type="button" onClick={() => simulateScan(false)}>Unknown code</button><button type="button" onClick={denyCamera}>No permission</button></div>
          </>
        )}
      </div>
    </div>
  );
}
