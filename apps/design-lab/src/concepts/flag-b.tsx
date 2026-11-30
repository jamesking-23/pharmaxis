import { useEffect, useState } from "react";
import { BRAND, CTAS, DEMO_PRODUCTS, FEATURES } from "../content";
import { A, FloatingWhatsApp, Icon, Mark, Section } from "../kit";
import { Anchors, ContactSection, CtaPair, FAQSection, FeatureGrid, Heading, PricingSection, SiteFooter, SiteNav, SolutionsSection } from "../parts";
import { Reveal, useMotion, usePointer, useScrollProgress } from "../runtime";
import { DashboardDemo, ExpiryTimeline, Marquee, POSDemo } from "../engines/demos";
import { ScanScene } from "../engines/canvas";
import type { ConceptMeta } from "./types";
import "./flag-b.css";

/** Increments every `ms` while motion is allowed. */
export function useTicker(ms: number) {
  const motion = useMotion();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!motion) return;
    const t = setInterval(() => setN((x) => x + 1), ms);
    return () => clearInterval(t);
  }, [motion, ms]);
  return n;
}
const ugx = (n: number) => `UGX ${n.toLocaleString("en-US")}`;

/* 07 — Control Centre ------------------------------------------------------------------- */
function Clock() {
  const tick = useTicker(1000);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => setNow(new Date()), [tick]);
  return <span className="c07-clock">{now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>;
}
function SalesFeed() {
  const tick = useTicker(1600);
  const rows = Array.from({ length: 5 }, (_, i) => {
    const k = tick + 4 - i;
    const p = DEMO_PRODUCTS[(k * 5) % DEMO_PRODUCTS.length]!;
    const qty = (k % 3) + 1;
    return { key: k, name: p.name, qty, total: p.price * qty, pay: ["Cash", "MTN MoMo", "Airtel Money"][k % 3] };
  });
  return (
    <ul className="c07-feed">
      {rows.map((r, i) => (
        <li key={r.key} data-new={i === 0 ? "1" : "0"}><span>{r.qty} × {r.name}</span><small>{r.pay}</small><b>{ugx(r.total)}</b></li>
      ))}
    </ul>
  );
}
function ControlBoard() {
  const low = DEMO_PRODUCTS.filter((p) => p.stock < 100);
  const expiring = [...DEMO_PRODUCTS].sort((a, b) => a.expiry.localeCompare(b.expiry)).slice(0, 3);
  return (
    <div className="c07-board" aria-label="Sample control board">
      <div className="c07-panel c07-p-head"><span className="c07-led" /> PharmAxis · Main branch <Clock /></div>
      <div className="c07-panel c07-p-feed"><h4>Live sales</h4><SalesFeed /></div>
      <div className="c07-panel c07-p-low"><h4>Low stock</h4>{low.map((p) => <div key={p.sku} className="c07-row"><span>{p.name}</span><b data-warn="1">{p.stock}</b></div>)}</div>
      <div className="c07-panel c07-p-exp"><h4>Expiring first</h4>{expiring.map((p) => <div key={p.sku} className="c07-row"><span>{p.name}<small> · {p.batch}</small></span><b>{p.expiry}</b></div>)}</div>
      <div className="c07-panel c07-p-chart"><h4>Today by hour</h4><div className="c07-bars">{[3, 5, 8, 6, 9, 12, 10, 7, 11, 13, 9, 6].map((h, i) => <i key={i} style={{ height: `${h * 7}%`, animationDelay: `${i * 60}ms` }} />)}</div></div>
      <p className="c07-sample">Sample data</p>
    </div>
  );
}
function ControlCentre() {
  return (
    <div className="site c07">
      <Anchors />
      <SiteNav mark={{ bg: "#38bdf8", fg: "#06121f", accent: "#06121f" }} />
      <section className="c07-hero">
        <div className="wrap">
          <div className="c07-copy">
            <p className="c07-kicker"><span className="c07-led" /> Pharmacy operations</p>
            <h1>Your whole pharmacy.<br /><span>One screen.</span></h1>
            <p className="c07-lede">{BRAND.intro}</p>
            <CtaPair secondary={CTAS.explore} secondaryHref="#features" />
          </div>
          <ControlBoard />
        </div>
      </section>
      <Section id="features" className="c07-feat">
        <div className="wrap">
          <Heading eyebrow="Modules" title="Nine systems. One control centre." sub={BRAND.scope} />
          <ul className="c07-mods">
            {FEATURES.map((f, i) => (
              <Reveal as="li" key={f.key} delay={i * 50} className="c07-mod">
                <span className="c07-mod-id">MOD-{String(i + 1).padStart(2, "0")}</span>
                <Icon name={f.key} />
                <h3>{f.title}</h3>
                <p>{f.body}</p>
              </Reveal>
            ))}
          </ul>
        </div>
      </Section>
      <Section id="demo" className="c07-demo">
        <div className="wrap c07-demo-in">
          <Heading eyebrow="Demo" title="Switch views like an operator." sub={BRAND.detail} />
          <DashboardDemo />
        </div>
      </Section>
      <SolutionsSection className="c07-sec" />
      <PricingSection className="c07-sec" />
      <FAQSection className="c07-sec" />
      <ContactSection className="c07-ct" title="Open a line to the PharmAxis team." />
      <SiteFooter className="c07-ft" mark={{ bg: "#38bdf8", fg: "#06121f", accent: "#06121f" }} />
      <FloatingWhatsApp className="c07-fwa" />
    </div>
  );
}

/* 08 — Emerald & Gold ------------------------------------------------------------------- */
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"];
function LineCapsule() {
  return (
    <svg className="c08-art" viewBox="0 0 400 400" aria-hidden="true">
      <defs><linearGradient id="c08g" x1="0" x2="1"><stop offset="0" stopColor="#e8cf8f" /><stop offset=".5" stopColor="#b8913f" /><stop offset="1" stopColor="#f3e2b0" /></linearGradient></defs>
      <circle cx="200" cy="200" r="180" className="c08-ring" />
      <circle cx="200" cy="200" r="150" className="c08-ring c08-ring2" />
      <g className="c08-cap">
        <rect x="80" y="160" width="240" height="80" rx="40" className="c08-stroke" />
        <line x1="200" y1="160" x2="200" y2="240" className="c08-stroke" />
        <path d="M100 185 Q 120 172 150 172" className="c08-stroke c08-thin" />
      </g>
      {Array.from({ length: 24 }, (_, i) => <line key={i} x1="200" y1="14" x2="200" y2={i % 6 ? 22 : 30} transform={`rotate(${i * 15} 200 200)`} className="c08-tick" />)}
    </svg>
  );
}
function EmeraldGold() {
  return (
    <div className="site c08">
      <Anchors />
      <SiteNav mark={{ bg: "#c9a85c", fg: "#0b2e24", accent: "#0b2e24" }} cta={CTAS.sales} />
      <section className="c08-hero">
        <div className="c08-frame" aria-hidden="true" />
        <div className="wrap c08-hero-in">
          <LineCapsule />
          <p className="c08-kicker">PharmAxis · Pharmacy management</p>
          <h1><span className="c08-shimmer">Complete control</span><br />of your pharmacy.</h1>
          <p className="c08-lede">{BRAND.intro}</p>
          <CtaPair primary={CTAS.primary} secondary={CTAS.demo} />
        </div>
      </section>
      <section className="c08-holo">
        <div className="wrap c08-holo-in">
          <div className="c08-holo-copy">
            <Heading eyebrow="Advanced inventory" title="Every product, on record." sub={FEATURES[1]!.body} />
            <ul className="c08-holo-list">
              {["Batch numbers", "Expiry dates", "Stock on hand", "Selling price"].map((t, i) => <li key={t}><span>{ROMAN[i]}</span>{t}</li>)}
            </ul>
          </div>
          <HoloCard mark={{ bg: "#0b2e24", fg: "#f3e7c9", accent: "#c9a85c" }} />
        </div>
      </section>
      <Section id="features" className="c08-feat">
        <div className="wrap">
          <Heading eyebrow="The collection" title="Nine instruments of a well-run pharmacy." />
          <ol className="c08-index">
            {FEATURES.map((f, i) => (
              <Reveal as="li" key={f.key} delay={i * 40}>
                <span className="c08-num">{ROMAN[i]}</span>
                <div><h3>{f.title}</h3><p>{f.body}</p></div>
              </Reveal>
            ))}
          </ol>
        </div>
      </Section>
      <Section className="c08-scan">
        <div className="wrap c08-scan-in">
          <Heading eyebrow="Barcode lookup" title="Scan a product. See its record." sub="Scan a barcode to bring up the product with its batch, expiry date and stock on hand." />
          <div className="c08-scan-card"><p className="c08-scan-h">Barcode lookup</p><ScanScene /></div>
        </div>
      </Section>
      <Section id="demo" className="c08-demo">
        <div className="wrap">
          <Heading eyebrow="A private view" title="Your numbers, beautifully kept." sub={BRAND.detail} />
          <div className="c08-demo-frame"><DashboardDemo /></div>
        </div>
      </Section>
      <SolutionsSection className="c08-sec" title="For the owner who wants to see everything" />
      <PricingSection className="c08-sec" title="Membership, tailored to your pharmacy" />
      <FAQSection className="c08-sec" />
      <ContactSection className="c08-ct" title="A personal conversation, on WhatsApp." />
      <SiteFooter className="c08-ft" mark={{ bg: "#c9a85c", fg: "#0b2e24", accent: "#0b2e24" }} />
      <FloatingWhatsApp className="c08-fwa" />
    </div>
  );
}

/* 09 — Swiss Grid ----------------------------------------------------------------------- */
function SwissGrid() {
  const [grid, setGrid] = useState(true);
  const [heroRef, p] = useScrollProgress<HTMLElement>();
  return (
    <div className="site c09" data-grid={grid ? "1" : "0"}>
      <Anchors />
      <div className="c09-cols" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <i key={i} />)}</div>
      <SiteNav mark={{ bg: "#111", fg: "#fff", accent: "#e30613" }}>
        <button type="button" className="c09-toggle" aria-pressed={grid} onClick={() => setGrid((g) => !g)}>Grid</button>
      </SiteNav>
      <section className="c09-hero" ref={heroRef}>
        <div className="wrap">
          <p className="c09-meta"><span>PharmAxis</span><span>Pharmacy management system</span><span>Web · Android</span></p>
          <h1>Pharmacy<br />management,<br />simplified.</h1>
          <div className="c09-sq" style={{ transform: `translateX(${p * 260}%)` }} aria-hidden="true" />
          <div className="c09-under">
            <p className="c09-lede">{BRAND.intro}</p>
            <CtaPair />
          </div>
          <ol className="c09-trio">
            {FEATURES.slice(0, 3).map((f, i) => <li key={f.key}><span>0{i + 1}</span><b>{f.title}</b><small>{f.short}</small></li>)}
          </ol>
        </div>
      </section>
      <Section id="features" className="c09-feat">
        <div className="wrap">
          <h2 className="c09-h2"><span>A</span>Modules</h2>
          <ol className="c09-table">
            {FEATURES.map((f, i) => (
              <Reveal as="li" key={f.key}>
                <span className="c09-i">{String(i + 1).padStart(2, "0")}</span><h3>{f.title}</h3><p>{f.body}</p>
              </Reveal>
            ))}
          </ol>
        </div>
      </Section>
      <Section id="demo" className="c09-demo">
        <div className="wrap c09-demo-in">
          <div><h2 className="c09-h2"><span>B</span>Demo</h2><p className="c09-lede">Add items, choose a payment method and complete a sample sale.</p></div>
          <POSDemo />
        </div>
      </Section>
      <SolutionsSection className="c09-sec" title={<><span className="c09-red">C</span> Solutions</>} />
      <PricingSection className="c09-sec" title={<><span className="c09-red">D</span> Pricing</>} />
      <FAQSection className="c09-sec" title={<><span className="c09-red">E</span> Questions</>} />
      <ContactSection className="c09-ct" title={<><span className="c09-red">F</span> Contact</>} />
      <SiteFooter className="c09-ft" mark={{ bg: "#111", fg: "#fff", accent: "#e30613" }} />
      <FloatingWhatsApp className="c09-fwa" />
    </div>
  );
}

/* 10 — Holo ----------------------------------------------------------------------------- */
function HoloCard({ mark = { bg: "#1b1640", fg: "#fff", accent: "#c4b5fd" } }: { mark?: { bg: string; fg: string; accent: string } }) {
  const [ref, pt] = usePointer<HTMLDivElement>();
  const p = DEMO_PRODUCTS[0]!;
  return (
    <div ref={ref} className="c10-stage">
      <div className="c10-card" style={{ transform: `rotateY(${pt.x * 16}deg) rotateX(${-pt.y * 12}deg)`, "--hx": `${50 + pt.x * 40}%`, "--hy": `${50 + pt.y * 40}%` } as React.CSSProperties}>
        <div className="c10-foil" />
        <div className="c10-card-in">
          <div className="c10-card-top"><Mark size={30} {...mark} /><span>Product record</span></div>
          <div className="c10-pill" aria-hidden="true"><i /></div>
          <h3>{p.name}</h3>
          <dl>
            <div><dt>Batch</dt><dd>{p.batch}</dd></div>
            <div><dt>Expiry</dt><dd>{p.expiry}</dd></div>
            <div><dt>On hand</dt><dd>{p.stock.toLocaleString()} {p.unit}s</dd></div>
            <div><dt>Price</dt><dd>{ugx(p.price)}</dd></div>
          </dl>
          <p className="c10-sample">Sample record</p>
        </div>
      </div>
    </div>
  );
}
function Holo() {
  return (
    <div className="site c10">
      <Anchors />
      <SiteNav mark={{ bg: "#1b1640", fg: "#fff", accent: "#c4b5fd" }} />
      <section className="c10-hero">
        <div className="c10-blob" aria-hidden="true" />
        <div className="wrap c10-grid">
          <div className="c10-copy">
            <p className="c10-chip">All-in-one pharmacy management</p>
            <h1><span className="c10-holo">The smarter way</span> to manage your pharmacy.</h1>
            <p className="c10-lede">{BRAND.intro}</p>
            <CtaPair secondary={CTAS.explore} secondaryHref="#features" />
          </div>
          <HoloCard />
        </div>
      </section>
      <Section id="features" className="c10-feat">
        <div className="wrap"><Heading eyebrow="Features" title="Everything shimmers into place." sub={BRAND.scope} /><FeatureGrid className="c10-fg" /></div>
      </Section>
      <Section className="c10-exp">
        <div className="wrap c10-exp-in">
          <Heading eyebrow="Advanced inventory" title="See expiry coming." sub={FEATURES[1]!.body} />
          <ExpiryTimeline />
        </div>
      </Section>
      <Section id="demo" className="c10-demo"><div className="wrap"><Heading eyebrow="Demo" title="Explore a live dashboard." /><DashboardDemo /></div></Section>
      <SolutionsSection className="c10-sec" />
      <PricingSection className="c10-sec" />
      <FAQSection className="c10-sec" />
      <ContactSection className="c10-ct" />
      <SiteFooter className="c10-ft" mark={{ bg: "#1b1640", fg: "#fff", accent: "#c4b5fd" }} />
      <FloatingWhatsApp className="c10-fwa" />
    </div>
  );
}

/* 11 — Isometric Pharmacy --------------------------------------------------------------- */
type Pt = [number, number];
const iso = (x: number, y: number, z: number): Pt => [300 + (x - y) * 26, 150 + (x + y) * 15 - z * 30];
const poly = (pts: Pt[]) => pts.map((p) => p.join(",")).join(" ");
function IsoBox({ x, y, z = 0, w, d, h, top, left, right }: { x: number; y: number; z?: number; w: number; d: number; h: number; top: string; left: string; right: string }) {
  const T = [iso(x, y, z + h), iso(x + w, y, z + h), iso(x + w, y + d, z + h), iso(x, y + d, z + h)];
  const L = [iso(x, y + d, z + h), iso(x + w, y + d, z + h), iso(x + w, y + d, z), iso(x, y + d, z)];
  const R = [iso(x + w, y, z + h), iso(x + w, y + d, z + h), iso(x + w, y + d, z), iso(x + w, y, z)];
  return <g><polygon points={poly(L)} fill={left} /><polygon points={poly(R)} fill={right} /><polygon points={poly(T)} fill={top} /></g>;
}
const SPOTS: { key: (typeof FEATURES)[number]["key"]; at: [number, number, number] }[] = [
  { key: "pos", at: [7.5, 2, 1.6] }, { key: "inventory", at: [1.5, 1, 3.2] }, { key: "purchasing", at: [1, 7, 1.6] },
  { key: "dispensing", at: [5, 7.5, 1.6] }, { key: "finance", at: [9, 6, 1.2] }, { key: "reports", at: [4, 1, 3.2] },
  { key: "branches", at: [9.5, 9.5, 0.4] }, { key: "staff", at: [6, 4.5, 1.8] }, { key: "access", at: [9.3, 2.5, 2.2] },
];
function IsoPharmacy() {
  const motion = useMotion();
  const [active, setActive] = useState(0);
  const [manual, setManual] = useState(false);
  const tick = useTicker(2600);
  useEffect(() => { if (!manual && motion) setActive(tick % SPOTS.length); }, [tick, manual, motion]);
  const f = FEATURES.find((x) => x.key === SPOTS[active]!.key)!;
  return (
    <div className="c11-scene">
      <div className="c11-svgwrap">
        <svg viewBox="0 0 600 470" className="c11-svg" role="img" aria-label="Isometric illustration of a pharmacy">
          <polygon points={poly([iso(0, 0, 0), iso(11, 0, 0), iso(11, 11, 0), iso(0, 11, 0)])} fill="#dbeefe" />
          <IsoBox x={0} y={0} w={11} d={0.3} h={4} top="#ffffff" left="#f4f9ff" right="#cfe3f6" />
          <IsoBox x={0} y={0} w={0.3} d={11} h={4} top="#ffffff" left="#e6f1fc" right="#f4f9ff" />
          <IsoBox x={0.6} y={0.4} w={5} d={1.2} h={3} top="#ffd9a8" left="#ff9f43" right="#e8862a" />
          {[0.8, 1.6, 2.4].map((z) => <IsoBox key={z} x={0.7} y={1.55} z={z} w={4.8} d={0.08} h={0.08} top="#fff" left="#c96f1d" right="#c96f1d" />)}
          {[1, 2, 3, 4].map((x) => [0.9, 1.7].map((z) => <IsoBox key={`${x}-${z}`} x={x} y={1.2} z={z} w={0.5} d={0.4} h={0.5} top="#fff" left={x % 2 ? "#3aa0ff" : "#2ecc9a"} right={x % 2 ? "#1f7fd6" : "#20a57b"} />))}
          <IsoBox x={6} y={1.2} w={3.5} d={1.6} h={1.4} top="#1e3a5f" left="#2c5282" right="#244672" />
          <IsoBox x={7.2} y={1.6} z={1.4} w={0.9} d={0.6} h={0.6} top="#cde4ff" left="#0f2440" right="#16325a" />
          <IsoBox x={0.6} y={6} w={1.4} d={1.4} h={1.2} top="#e8c9a0" left="#c9a06a" right="#b48a56" />
          <IsoBox x={0.6} y={7.6} w={1.4} d={1.4} h={0.9} top="#e8c9a0" left="#c9a06a" right="#b48a56" />
          <IsoBox x={0.75} y={6.2} z={1.2} w={1} d={1} h={0.7} top="#f1dcbc" left="#d4ad7a" right="#bf9764" />
          <IsoBox x={4} y={7} w={2.6} d={1.4} h={1.3} top="#ffffff" left="#dfe9f3" right="#c9d7e5" />
          <IsoBox x={4.4} y={7.3} z={1.3} w={0.8} d={0.6} h={0.06} top="#ff7a59" left="#ff7a59" right="#ff7a59" />
          <IsoBox x={8.5} y={5.5} w={1.8} d={1.2} h={1} top="#ffffff" left="#dfe9f3" right="#c9d7e5" />
          <IsoBox x={8.7} y={5.6} z={1} w={1} d={0.1} h={0.7} top="#1e3a5f" left="#1e3a5f" right="#2c5282" />
          <IsoBox x={9} y={2.2} z={0} w={0.25} d={0.25} h={1.6} top="#94a3b8" left="#64748b" right="#475569" />
          <IsoBox x={8.8} y={2} z={1.6} w={0.65} d={0.12} h={0.9} top="#0f172a" left="#0f172a" right="#1e293b" />
          <IsoBox x={5.7} y={4.2} w={0.6} d={0.6} h={1.5} top="#ffb4a2" left="#ff7a59" right="#e5603f" />
          <IsoBox x={9} y={9} w={1.6} d={1.6} h={0.3} top="#2ecc9a" left="#20a57b" right="#1a8f6a" />
        </svg>
        {SPOTS.map((s, i) => {
          const [px, py] = iso(...s.at);
          return (
            <button key={s.key} type="button" className="c11-spot" data-on={i === active ? "1" : "0"} style={{ left: `${(px / 600) * 100}%`, top: `${(py / 470) * 100}%` }} onClick={() => { setManual(true); setActive(i); }} aria-label={FEATURES.find((x) => x.key === s.key)!.title}>
              {i + 1}
            </button>
          );
        })}
      </div>
      <div className="c11-card" aria-live="polite">
        <span className="c11-card-n">{String(active + 1).padStart(2, "0")} / 09</span>
        <Icon name={f.key} size={28} />
        <h3>{f.title}</h3>
        <p>{f.body}</p>
        <div className="c11-dots">{SPOTS.map((s, i) => <button key={s.key} type="button" data-on={i === active ? "1" : "0"} onClick={() => { setManual(true); setActive(i); }} aria-label={`Show ${FEATURES.find((x) => x.key === s.key)!.title}`} />)}</div>
      </div>
    </div>
  );
}
function IsometricPharmacy() {
  return (
    <div className="site c11">
      <Anchors />
      <SiteNav mark={{ bg: "#ff7a59", fg: "#fff", accent: "#fff" }} />
      <section className="c11-hero">
        <div className="wrap">
          <div className="c11-copy">
            <h1>Your pharmacy,<br /><span>every corner</span> covered.</h1>
            <p className="c11-lede">{BRAND.scope}</p>
            <CtaPair secondary={CTAS.explore} secondaryHref="#features" />
          </div>
          <IsoPharmacy />
        </div>
      </section>
      <Section id="features" className="c11-feat"><div className="wrap"><Heading eyebrow="Features" title="From counter to stockroom to office." sub={BRAND.detail} /><FeatureGrid className="c11-fg" /></div></Section>
      <Section id="demo" className="c11-demo"><div className="wrap"><Heading eyebrow="Demo" title="Try the counter." sub="Add items, choose cash, MTN MoMo or Airtel Money, and complete a sample sale." /><POSDemo /></div></Section>
      <SolutionsSection className="c11-sec" />
      <PricingSection className="c11-sec" />
      <FAQSection className="c11-sec" />
      <ContactSection className="c11-ct" />
      <SiteFooter className="c11-ft" mark={{ bg: "#ff7a59", fg: "#fff", accent: "#fff" }} />
      <FloatingWhatsApp className="c11-fwa" />
    </div>
  );
}

/* 12 — Kampala Rising ------------------------------------------------------------------- */
function Sunrise() {
  const [ref, p] = useScrollProgress<HTMLDivElement>();
  const lift = Math.min(1, p * 1.6);
  return (
    <div ref={ref} className="c12-sky" aria-hidden="true">
      <div className="c12-sun" style={{ transform: `translate(-50%, ${30 - lift * 40}%)` }} />
      <svg viewBox="0 0 1200 300" preserveAspectRatio="none" className="c12-hills">
        <path d="M0 210 C 180 140 320 190 470 150 S 760 120 900 170 S 1100 140 1200 160 V300 H0Z" fill="#e0884f" style={{ transform: `translateY(${lift * 10}px)` }} />
        <path d="M0 240 C 200 190 360 240 560 200 S 900 210 1200 190 V300 H0Z" fill="#b5532c" style={{ transform: `translateY(${lift * 20}px)` }} />
        <path d="M0 270 C 240 240 420 280 640 250 S 1000 260 1200 240 V300 H0Z" fill="#1f4d3a" style={{ transform: `translateY(${lift * 30}px)` }} />
      </svg>
    </div>
  );
}
function KampalaRising() {
  return (
    <div className="site c12">
      <Anchors />
      <SiteNav mark={{ bg: "#1f4d3a", fg: "#fbe9c9", accent: "#f2b632" }} />
      <section className="c12-hero">
        <Sunrise />
        <div className="wrap c12-copy">
          <p className="c12-kicker">PharmAxis</p>
          <h1>A brighter day for <em>your pharmacy.</em></h1>
          <p className="c12-lede">{BRAND.intro}</p>
          <CtaPair />
        </div>
      </section>
      <Marquee className="c12-mq" items={FEATURES.map((f) => <><Icon name={f.key} size={18} /> {f.title}</>)} />
      <Section id="features" className="c12-feat">
        <div className="wrap">
          <Heading eyebrow="Features" title="Everything your pharmacy runs on." sub={BRAND.scope} />
          <ul className="c12-tiles">
            {FEATURES.map((f, i) => (
              <Reveal as="li" key={f.key} delay={(i % 3) * 80} className="c12-tile" style={{ "--pat": i % 4 } as React.CSSProperties}>
                <span className="c12-pat" aria-hidden="true" />
                <Icon name={f.key} size={26} />
                <h3>{f.title}</h3>
                <p>{f.body}</p>
              </Reveal>
            ))}
          </ul>
        </div>
      </Section>
      <Section id="demo" className="c12-demo">
        <div className="wrap c12-demo-in">
          <Heading eyebrow="Demo" title="Ring up a sale, the way your customers pay." sub="Pick products, choose cash, MTN MoMo or Airtel Money, and complete a sample sale." />
          <POSDemo />
        </div>
      </Section>
      <SolutionsSection className="c12-sec" />
      <PricingSection className="c12-sec" />
      <FAQSection className="c12-sec" />
      <ContactSection className="c12-ct" title="Let's talk on WhatsApp." />
      <SiteFooter className="c12-ft" mark={{ bg: "#f2b632", fg: "#1f4d3a", accent: "#1f4d3a" }} />
      <FloatingWhatsApp className="c12-fwa" />
    </div>
  );
}

export const FLAG_B: ConceptMeta[] = [
  { id: "c07", num: 7, name: "Control Centre", category: "Data & product", desc: "A dark operations board fills the hero: a live clock, a ticking sales feed, low-stock and expiry panels booting into place.", palette: ["#06121f", "#0d1f33", "#38bdf8", "#facc15", "#e2e8f0"], type: { display: "Space Grotesk", body: "IBM Plex Mono" }, hero: "Headline beside a live multi-panel control board", nav: "Dark bar with status LED", motion: "Boot-up panel sequence, live ticking feed, scanline", bg: "#06121f", Component: ControlCentre },
  { id: "c08", num: 8, name: "Emerald & Gold", category: "Luxury", desc: "Deep emerald and engraved gold: a line-drawn capsule inside a watch-face ring, roman-numeral feature index and a shimmering headline.", palette: ["#0b2e24", "#12402f", "#c9a85c", "#f3e7c9"], type: { display: "Cormorant Garamond", body: "Manrope" }, hero: "Centered serif inside a gilded frame with line-art capsule", nav: "Quiet transparent bar, gold CTA", motion: "Slow line drawing, gold shimmer, rotating dial", bg: "#0b2e24", Component: EmeraldGold },
  { id: "c09", num: 9, name: "Swiss Grid", category: "Minimal", desc: "International Typographic Style: visible 12-column grid you can toggle, huge flush-left type and a red square that travels with scroll.", palette: ["#ffffff", "#111111", "#e30613", "#efefef"], type: { display: "Inter", body: "Inter" }, hero: "Massive flush-left headline on a visible grid", nav: "Hairline bar with grid toggle", motion: "Scroll-driven red square, grid draw-in", bg: "#ffffff", Component: SwissGrid },
  { id: "c10", num: 10, name: "Holo", category: "Experimental", desc: "Iridescent foil on lilac: a holographic product record that tilts and refracts with your pointer, with shimmering gradient type.", palette: ["#f4f1ff", "#1b1640", "#c4b5fd", "#67e8f9", "#f9a8d4"], type: { display: "Outfit", body: "Outfit" }, hero: "Headline with a pointer-tilted holographic card", nav: "Frosted pill bar", motion: "Foil refraction, 3D tilt, flowing gradients", bg: "#f4f1ff", Component: Holo },
  { id: "c11", num: 11, name: "Isometric Pharmacy", category: "Immersive 3D", desc: "A bright isometric pharmacy (counter, shelves, stockroom, Rx desk and office) with numbered hotspots that tour every module.", palette: ["#f2f9ff", "#1e3a5f", "#ff7a59", "#3aa0ff", "#2ecc9a"], type: { display: "Plus Jakarta Sans", body: "Plus Jakarta Sans" }, hero: "Headline above an explorable isometric scene", nav: "White rounded bar", motion: "Auto-touring hotspots, pulsing markers", bg: "#f2f9ff", Component: IsometricPharmacy },
  { id: "c12", num: 12, name: "Kampala Rising", category: "Brand-native", desc: "A warm sunrise over layered hills that lifts as you scroll, terracotta and green patterned tiles, and mobile-money checkout front and centre.", palette: ["#fbf1e1", "#c4512d", "#f2b632", "#1f4d3a"], type: { display: "DM Serif Display", body: "Outfit" }, hero: "Serif headline over a scroll-driven sunrise", nav: "Cream bar with green CTA", motion: "Rising sun parallax, marquee, pattern tiles", bg: "#fbf1e1", Component: KampalaRising },
];
