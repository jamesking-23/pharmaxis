import { useEffect, useMemo, useState, type ReactNode } from "react";
import { DEMO_PRODUCTS, FEATURES, type FeatureKey } from "../content";
import { Icon, Mark } from "../kit";
import { useCountUp, useInView, useMotion, usePointer, useStickyProgress } from "../runtime";

const ugx = (n: number) => `UGX ${Math.round(n).toLocaleString()}`;

/** Interactive dashboard preview with tabs (sample data, clearly illustrative). */
export function DashboardDemo({ className = "", compact = false }: { className?: string; compact?: boolean }) {
  const [tab, setTab] = useState<"sales" | "stock" | "expiry">("sales");
  const [ref, inView] = useInView<HTMLDivElement>(0.2);
  const motion = useMotion();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!motion || !inView) return;
    const t = setInterval(() => setTick((x) => x + 1), 2200);
    return () => clearInterval(t);
  }, [motion, inView]);
  const week = [42, 58, 51, 66, 73, 61, 80].map((v, i) => v + ((tick + i) % 3) * 2);
  const max = Math.max(...week);
  return (
    <div ref={ref} className={`eng-dash ${compact ? "is-compact" : ""} ${className}`} data-in={inView ? "1" : "0"}>
      <div className="dash-top">
        <span className="dash-brand"><Mark size={18} /> Main branch</span>
        <div className="dash-tabs" role="tablist" aria-label="Dashboard view">
          {(["sales", "stock", "expiry"] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{t === "sales" ? "Sales" : t === "stock" ? "Stock" : "Expiry"}</button>
          ))}
        </div>
      </div>
      {tab === "sales" && (
        <div className="dash-body">
          <div className="dash-kpis">
            <div><span>Today</span><b>{ugx(1840000 + tick * 12500)}</b></div>
            <div><span>Transactions</span><b>{148 + tick}</b></div>
            <div><span>Gross margin</span><b>31.4%</b></div>
          </div>
          <div className="dash-chart" aria-label="Sales this week (sample)">
            {week.map((v, i) => <i key={i} style={{ height: `${(v / max) * 100}%`, transitionDelay: `${i * 60}ms` }}><em>{["M", "T", "W", "T", "F", "S", "S"][i]}</em></i>)}
          </div>
        </div>
      )}
      {tab === "stock" && (
        <div className="dash-body">
          <table className="dash-table">
            <thead><tr><th>Product</th><th>Batch</th><th className="r">On hand</th></tr></thead>
            <tbody>{DEMO_PRODUCTS.slice(0, compact ? 4 : 6).map((p) => <tr key={p.sku} data-low={p.stock < 100 ? "1" : "0"}><td>{p.name}</td><td>{p.batch}</td><td className="r">{p.stock.toLocaleString()}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      {tab === "expiry" && (
        <div className="dash-body">
          <ul className="dash-exp">
            {[...DEMO_PRODUCTS].sort((a, b) => a.expiry.localeCompare(b.expiry)).slice(0, compact ? 4 : 5).map((p, i) => (
              <li key={p.sku} data-level={i < 1 ? "critical" : i < 3 ? "soon" : "ok"}><span>{p.name}</span><span>{p.batch}</span><b>{p.expiry}</b></li>
            ))}
          </ul>
          <p className="dash-note">First-expiry-first-out: the earliest batch is sold first.</p>
        </div>
      )}
      <p className="dash-sample">Sample data</p>
    </div>
  );
}

/** Interactive point-of-sale: add items, choose a payment method, complete the sale. */
export function POSDemo({ className = "" }: { className?: string }) {
  const [cart, setCart] = useState<Record<string, number>>({ PCM500: 2, ORS01: 1 });
  const [pay, setPay] = useState("Cash");
  const [done, setDone] = useState(false);
  const items = DEMO_PRODUCTS.filter((p) => cart[p.sku]);
  const total = items.reduce((s, p) => s + p.price * cart[p.sku]!, 0);
  const add = (sku: string) => { setDone(false); setCart((c) => ({ ...c, [sku]: (c[sku] ?? 0) + 1 })); };
  return (
    <div className={`eng-pos ${className}`}>
      <div className="pos-grid">
        {DEMO_PRODUCTS.slice(0, 6).map((p) => (
          <button key={p.sku} type="button" onClick={() => add(p.sku)} className="pos-item">
            <span className="pos-name">{p.name}</span><span className="pos-price">{ugx(p.price)}</span>
          </button>
        ))}
      </div>
      <div className="pos-cart">
        {done ? (
          <div className="pos-receipt" role="status">
            <Icon name="check" size={28} />
            <p>Sale completed</p>
            <small>{ugx(total)} · {pay} · receipt issued</small>
            <button type="button" onClick={() => { setCart({}); setDone(false); }}>New sale</button>
          </div>
        ) : (
          <>
            <ul>{items.length === 0 ? <li className="pos-empty">Tap a product to add it</li> : items.map((p) => <li key={p.sku}><span>{cart[p.sku]} × {p.name}</span><b>{ugx(p.price * cart[p.sku]!)}</b></li>)}</ul>
            <div className="pos-total"><span>Total</span><b>{ugx(total)}</b></div>
            <div className="pos-pay" role="radiogroup" aria-label="Payment method">
              {["Cash", "MTN MoMo", "Airtel Money"].map((m) => <button key={m} type="button" role="radio" aria-checked={pay === m} onClick={() => setPay(m)}>{m}</button>)}
            </div>
            <button type="button" className="pos-go" disabled={!items.length} onClick={() => setDone(true)}>Complete sale</button>
          </>
        )}
      </div>
    </div>
  );
}

/** Blister pack: each pill pops out to reveal a feature. */
export function Blister({ className = "", cols = 3 }: { className?: string; cols?: number }) {
  const [open, setOpen] = useState<FeatureKey | null>("inventory");
  return (
    <div className={`eng-blister ${className}`}>
      <div className="bl-sheet" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {FEATURES.map((f) => (
          <button key={f.key} type="button" className="bl-cell" data-open={open === f.key ? "1" : "0"} onClick={() => setOpen(f.key)} aria-pressed={open === f.key}>
            <span className="bl-pill"><Icon name={f.key} size={20} /></span>
            <span className="bl-label">{f.title}</span>
          </button>
        ))}
      </div>
      <div className="bl-detail" aria-live="polite">
        {open && <><h3>{FEATURES.find((f) => f.key === open)!.title}</h3><p>{FEATURES.find((f) => f.key === open)!.body}</p></>}
      </div>
    </div>
  );
}

/** Isometric pharmacy shelves; hovering a box shows its inventory label. */
export function Shelves({ className = "" }: { className?: string }) {
  const [hover, setHover] = useState(0);
  const boxes = useMemo(() => DEMO_PRODUCTS.concat(DEMO_PRODUCTS.slice(0, 3)), []);
  const p = boxes[hover]!;
  return (
    <div className={`eng-shelves ${className}`}>
      <div className="sh-scene" aria-hidden="true">
        {[0, 1, 2].map((row) => (
          <div key={row} className="sh-row">
            {boxes.slice(row * 3, row * 3 + 3).map((b, i) => {
              const idx = row * 3 + i;
              return <button key={idx} type="button" tabIndex={-1} className="sh-box" data-on={hover === idx ? "1" : "0"} data-low={b.stock < 100 ? "1" : "0"} onMouseEnter={() => setHover(idx)} onFocus={() => setHover(idx)} onClick={() => setHover(idx)}><i /><span>{b.sku}</span></button>;
            })}
          </div>
        ))}
      </div>
      <div className="sh-label" aria-live="polite">
        <span className="sh-sku">{p.sku}</span>
        <b>{p.name}</b>
        <span>Batch {p.batch} · expires {p.expiry}</span>
        <span data-low={p.stock < 100 ? "1" : "0"}>{p.stock.toLocaleString()} on hand{p.stock < 100 ? " · reorder" : ""}</span>
      </div>
    </div>
  );
}

/** Features orbiting the PharmAxis mark. */
export function Orbit({ className = "", markSize = 72 }: { className?: string; markSize?: number }) {
  return (
    <div className={`eng-orbit ${className}`} aria-hidden="true">
      <div className="orb-core"><Mark size={markSize} /></div>
      <div className="orb-ring r1">{FEATURES.slice(0, 4).map((f, i) => <span key={f.key} style={{ "--i": i, "--n": 4 } as React.CSSProperties}><Icon name={f.key} size={18} /><em>{f.title}</em></span>)}</div>
      <div className="orb-ring r2">{FEATURES.slice(4).map((f, i) => <span key={f.key} style={{ "--i": i, "--n": 5 } as React.CSSProperties}><Icon name={f.key} size={18} /><em>{f.title}</em></span>)}</div>
    </div>
  );
}

/** Rotating words with a vertical slide. */
export function KineticWords({ words, className = "", interval = 2200 }: { words: string[]; className?: string; interval?: number }) {
  const motion = useMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!motion) return;
    const t = setInterval(() => setI((x) => (x + 1) % words.length), interval);
    return () => clearInterval(t);
  }, [motion, words.length, interval]);
  return (
    <span className={`eng-kw ${className}`} aria-live="off">
      <span className="kw-sizer" aria-hidden="true">{words.reduce((a, b) => (b.length > a.length ? b : a))}</span>
      {words.map((w, k) => <span key={w} className="kw-word" data-state={k === i ? "in" : k === (i + words.length - 1) % words.length ? "out" : "wait"}>{w}</span>)}
    </span>
  );
}

/** Splits text into letters that rise in sequence. */
export function SplitLetters({ text, className = "" }: { text: string; className?: string }) {
  return (
    <span className={`eng-letters ${className}`} aria-label={text}>
      {text.split(" ").map((word, w, words) => {
        const offset = words.slice(0, w).join(" ").length + (w ? 1 : 0);
        return (
          <span key={w} className="eng-word" aria-hidden="true">
            {word.split("").map((ch, i) => <span key={i} style={{ animationDelay: `${(offset + i) * 28}ms` }}>{ch}</span>)}
            {w < words.length - 1 ? " " : null}
          </span>
        );
      })}
    </span>
  );
}

export function Marquee({ items, className = "", reverse }: { items: ReactNode[]; className?: string; reverse?: boolean }) {
  return (
    <div className={`eng-marquee ${className}`} data-rev={reverse ? "1" : "0"} aria-hidden="true">
      <div className="mq-track">{[...items, ...items].map((x, i) => <span key={i} className="mq-item">{x}</span>)}</div>
    </div>
  );
}

/** Batches laid out by months until expiry (FEFO visualisation). */
export function ExpiryTimeline({ className = "" }: { className?: string }) {
  const months = ["Nov", "Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug"];
  const [sel, setSel] = useState(0);
  const batches = [...DEMO_PRODUCTS].sort((a, b) => a.expiry.localeCompare(b.expiry));
  return (
    <div className={`eng-exp ${className}`}>
      <div className="ex-axis">{months.map((m) => <span key={m}>{m}</span>)}</div>
      <div className="ex-rows">
        {batches.map((b, i) => {
          const pos = ((parseInt(b.expiry.slice(0, 4)) - 2026) * 12 + parseInt(b.expiry.slice(5)) - 11) / 10;
          return (
            <button key={b.sku} type="button" className="ex-row" data-sel={sel === i ? "1" : "0"} onClick={() => setSel(i)} data-level={i === 0 ? "critical" : i < 3 ? "soon" : "ok"}>
              <span className="ex-name">{b.name}</span>
              <span className="ex-track"><i style={{ left: `${Math.min(96, Math.max(2, pos * 100))}%` }} /></span>
            </button>
          );
        })}
      </div>
      <p className="ex-note">{batches[sel]!.name} · batch {batches[sel]!.batch} expires {batches[sel]!.expiry}{sel === 0 ? " — sell first" : ""}</p>
    </div>
  );
}

/** A prescription sheet whose lines write themselves in. */
export function RxSheet({ className = "" }: { className?: string }) {
  const [ref, inView] = useInView<HTMLDivElement>(0.3);
  const lines = [
    ["Patient", "A. Nakato · 34 y"],
    ["Rx 1", "Amoxicillin 250mg · 1 cap tds · 5 days"],
    ["Rx 2", "Paracetamol 500mg · 2 tabs prn"],
    ["Dispensed", "Batch A-0925 · verified by pharmacist"],
  ];
  return (
    <div ref={ref} className={`eng-rx ${className}`} data-in={inView ? "1" : "0"}>
      <div className="rx-head"><span className="rx-sym">℞</span><span>Prescription record</span></div>
      {lines.map(([k, v], i) => <div key={k} className="rx-line" style={{ "--d": `${i * 420}ms` } as React.CSSProperties}><span>{k}</span><b>{v}</b></div>)}
      <div className="rx-stamp">Access controlled</div>
    </div>
  );
}

/** Branches linked to a head office with travelling pulses (multi-branch). */
export function BranchNetwork({ className = "" }: { className?: string }) {
  const nodes = [
    { x: 50, y: 50, n: "Head office" }, { x: 18, y: 24, n: "Branch 1" }, { x: 82, y: 20, n: "Branch 2" },
    { x: 14, y: 76, n: "Branch 3" }, { x: 84, y: 78, n: "Branch 4" }, { x: 50, y: 12, n: "Branch 5" },
  ];
  return (
    <div className={`eng-net ${className}`}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        {nodes.slice(1).map((n, i) => <line key={i} x1="50" y1="50" x2={n.x} y2={n.y} className="net-line" />)}
        {nodes.slice(1).map((n, i) => <circle key={`p${i}`} r="1.2" className="net-pulse" style={{ offsetPath: `path('M50 50 L${n.x} ${n.y}')`, animationDelay: `${i * 0.5}s` } as React.CSSProperties} />)}
        {nodes.map((n, i) => <circle key={`n${i}`} cx={n.x} cy={n.y} r={i ? 2.6 : 4.4} className={i ? "net-node" : "net-hub"} />)}
      </svg>
      {nodes.map((n, i) => <span key={n.n} className="net-label" style={{ left: `${n.x}%`, top: `${n.y}%` }} data-hub={i ? "0" : "1"}>{n.n}</span>)}
    </div>
  );
}

/** Layered glass panels that tilt with the pointer. */
export function GlassStack({ className = "" }: { className?: string }) {
  const [ref, p] = usePointer<HTMLDivElement>();
  return (
    <div ref={ref} className={`eng-glass ${className}`} style={{ "--rx": `${-p.y * 8}deg`, "--ry": `${p.x * 10}deg` } as React.CSSProperties}>
      <div className="gl-card gl-1"><span>Today's sales</span><b>UGX 1,840,000</b><small>Sample</small></div>
      <div className="gl-card gl-2"><span>Expiring in 30 days</span><b>3 batches</b><small>Sell first</small></div>
      <div className="gl-card gl-3"><span>Reorder</span><b>Amoxicillin 250mg</b><small>86 left</small></div>
    </div>
  );
}

/** Capsule that splits open as the visitor scrolls, revealing its contents. */
export function SplitCapsuleScene({ children, className = "", caption }: { children: ReactNode; className?: string; caption?: ReactNode }) {
  const [ref, p] = useStickyProgress<HTMLDivElement>();
  const open = Math.min(1, Math.max(0, (p - 0.1) / 0.5));
  return (
    <div ref={ref} className={`eng-split ${className}`}>
      <div className="sp-sticky">
        <div className="sp-stage" style={{ "--o": open } as React.CSSProperties}>
          <div className="sp-content">{children}</div>
          <div className="sp-half sp-a" aria-hidden="true" />
          <div className="sp-half sp-b" aria-hidden="true" />
        </div>
        {caption && <div className="sp-caption" style={{ opacity: 0.4 + open * 0.6 }}>{caption}</div>}
      </div>
    </div>
  );
}

/** Interactive feature showcase: pick a module, see its description and a matching mini-visual. */
export function FeatureTabs({ className = "", vertical }: { className?: string; vertical?: boolean }) {
  const [k, setK] = useState<FeatureKey>("pos");
  const f = FEATURES.find((x) => x.key === k)!;
  return (
    <div className={`eng-ftabs ${vertical ? "is-v" : ""} ${className}`}>
      <div className="ft-list" role="tablist" aria-label="Platform modules">
        {FEATURES.map((x) => <button key={x.key} type="button" role="tab" aria-selected={k === x.key} onClick={() => setK(x.key)}><Icon name={x.key} size={18} /><span>{x.title}</span></button>)}
      </div>
      <div className="ft-panel" role="tabpanel" key={k}>
        <Icon name={k} size={40} />
        <h3>{f.title}</h3>
        <p>{f.body}</p>
      </div>
    </div>
  );
}

/** Only verifiable product facts: modules, platforms, and the one-platform promise. */
export function ProductFacts({ className = "" }: { className?: string }) {
  const [r1, v1] = useCountUp(9);
  const [r2, v2] = useCountUp(2);
  const [r3, v3] = useCountUp(1);
  return (
    <div className={`eng-facts ${className}`}>
      <div><span ref={r1} className="fx-n">{v1}</span><span className="fx-l">integrated modules</span></div>
      <div><span ref={r2} className="fx-n">{v2}</span><span className="fx-l">ways to work: web & Android</span></div>
      <div><span ref={r3} className="fx-n">{v3}</span><span className="fx-l">platform for every branch</span></div>
    </div>
  );
}
