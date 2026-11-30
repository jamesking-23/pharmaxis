import { useState } from "react";
import { BRAND, CTAS, DEMO_PRODUCTS, FEATURES } from "../content";
import { Icon, Mark, Section } from "../kit";
import { CtaPair, FeatureGrid, Heading } from "../parts";
import { Reveal, useMotion, usePointer } from "../runtime";
import { Molecule } from "../engines/canvas";
import { BranchNetwork, DashboardDemo, ExpiryTimeline, Orbit, POSDemo, RxSheet, Shelves } from "../engines/demos";
import { useTicker } from "./flag-b";
import { Page } from "./shared";
import type { ConceptMeta } from "./types";
import "./set-e.css";

/* 33 — Motion Graphics: a looping three-scene animation */
function MotionGraphics() {
  const tick = useTicker(3000);
  const scene = tick % 3;
  return (
    <Page k="c33" mark={{ bg: "#ff5f1f", fg: "#1a0b2e", accent: "#1a0b2e" }}>
      <section className="c33-hero">
        <div className="wrap c33-grid">
          <div className="c33-copy">
            <h1>Sell. Stock. <span>Report.</span></h1>
            <p className="c33-lede">{BRAND.intro}</p>
            <CtaPair />
          </div>
          <div className="c33-screen" data-scene={scene} aria-label="Animated sequence: sale, stock, report">
            <div className="c33-sc c33-sell"><div className="c33-receipt">{DEMO_PRODUCTS.slice(0, 4).map((p) => <div key={p.sku}><span>{p.name}</span><b>{p.price}</b></div>)}<div className="c33-rt"><span>Total</span><b>UGX {DEMO_PRODUCTS.slice(0, 4).reduce((a, p) => a + p.price, 0).toLocaleString()}</b></div></div></div>
            <div className="c33-sc c33-stock">{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} style={{ "--i": i } as React.CSSProperties} />)}</div>
            <div className="c33-sc c33-report"><svg viewBox="0 0 300 160"><polyline points="10,140 60,110 110,120 160,70 210,80 260,30 290,40" /></svg></div>
            <div className="c33-labels">{["Sell", "Stock", "Report"].map((l, i) => <span key={l} data-on={i === scene ? "1" : "0"}>{l}</span>)}</div>
            <p className="c33-sample">Sample animation</p>
          </div>
        </div>
      </section>
      <Section id="features" className="c33-feat"><div className="wrap"><Heading eyebrow="Features" title="Every scene of the pharmacy day." sub={BRAND.scope} /><FeatureGrid className="c33-fg" /></div></Section>
      <Section id="demo" className="c33-demo"><div className="wrap c33-demo-in"><Heading eyebrow="Demo" title="Play the first scene yourself." /><POSDemo /></div></Section>
    </Page>
  );
}

/* 34 — Minimal Product-First */
const VIEWS = ["Point of sale", "Reports", "Expiry"] as const;
function ProductFirst() {
  const [v, setV] = useState<(typeof VIEWS)[number]>("Point of sale");
  return (
    <Page k="c34" mark={{ bg: "#111", fg: "#fff", accent: "#22c55e" }}>
      <section className="c34-hero">
        <div className="wrap">
          <div className="c34-top">
            <h1>Pharmacy management system.</h1>
            <p>{BRAND.tagline}</p>
          </div>
          <div className="c34-tabs" role="tablist" aria-label="Product views">{VIEWS.map((x) => <button key={x} type="button" role="tab" aria-selected={v === x} onClick={() => setV(x)}>{x}</button>)}</div>
          <div className="c34-frame">
            <div className="c34-bar"><i /><i /><i /><span>PharmAxis — {v}</span></div>
            <div className="c34-view">{v === "Point of sale" ? <POSDemo /> : v === "Reports" ? <DashboardDemo /> : <ExpiryTimeline />}</div>
          </div>
          <CtaPair className="c34-ctas" secondary={CTAS.explore} secondaryHref="#features" />
        </div>
      </section>
      <Section id="features" className="c34-feat"><div className="wrap"><Heading eyebrow="Features" title="What's inside." /><FeatureGrid className="c34-fg" /></div></Section>
      <span data-anchor="demo" />
    </Page>
  );
}

/* 35 — Color Block */
const BLOCKS = ["#ff6b6b", "#ffd93d", "#6bcB77", "#4d96ff", "#9b5de5", "#f15bb5", "#00bbf9", "#fee440", "#00f5d4"];
function ColorBlock() {
  return (
    <Page k="c35" mark={{ bg: "#111", fg: "#ffd93d", accent: "#ff6b6b" }}>
      <section className="c35-hero">
        <div className="c35-grid">
          <div className="c35-a"><h1>Pharmacy management in full colour.</h1></div>
          <div className="c35-b"><p>{BRAND.intro}</p><CtaPair /></div>
          <div className="c35-c" aria-hidden="true"><Mark size={120} bg="#111" fg="#fff" accent="#ffd93d" /></div>
          <div className="c35-d"><b>9</b><span>modules</span></div>
        </div>
      </section>
      <Section id="features" className="c35-feat">
        {FEATURES.map((f, i) => (
          <div key={f.key} className="c35-band" style={{ background: BLOCKS[i] }}>
            <div className="wrap c35-band-in"><span>{String(i + 1).padStart(2, "0")}</span><h3>{f.title}</h3><p>{f.body}</p><Icon name={f.key} size={40} /></div>
          </div>
        ))}
      </Section>
      <Section id="demo" className="c35-demo"><div className="wrap c35-demo-in"><Heading eyebrow="Demo" title="Try a colourful checkout." /><POSDemo /></div></Section>
    </Page>
  );
}

/* 36 — Navy & Teal */
function NavyTeal() {
  return (
    <Page k="c36" mark={{ bg: "#14b8a6", fg: "#0b1f3a", accent: "#0b1f3a" }}>
      <section className="c36-hero">
        <div className="wrap c36-grid">
          <div className="c36-copy">
            <p className="c36-kicker">Pharmacy management system</p>
            <h1>The trusted core of a modern pharmacy.</h1>
            <p className="c36-lede">{BRAND.intro}</p>
            <CtaPair />
          </div>
          <div className="c36-mol"><Molecule color="#2dd4bf" bond="rgba(45,212,191,0.3)" atoms={40} /></div>
        </div>
        <svg className="c36-wave" viewBox="0 0 1440 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 60 C 240 120 480 0 720 50 S 1200 110 1440 40 V120 H0Z" /></svg>
      </section>
      <Section id="features" className="c36-feat"><div className="wrap"><Heading eyebrow="Features" title="Built around the pharmacy's daily work." sub={BRAND.scope} /><FeatureGrid className="c36-fg" /></div></Section>
      <Section className="c36-rx"><div className="wrap c36-rx-in"><Heading eyebrow="Prescriptions & dispensing" title="Records kept in order." sub={FEATURES[3]!.body} /><RxSheet /></div></Section>
      <Section id="demo" className="c36-demo"><div className="wrap c36-demo-in"><Heading eyebrow="Demo" title="See the dashboard." /><DashboardDemo /></div></Section>
    </Page>
  );
}

/* 37 — Light & Shadow: pointer is the light source */
function LightShadow() {
  const [ref, pt] = usePointer<HTMLDivElement>();
  return (
    <Page k="c37" mark={{ bg: "#e8e6e1", fg: "#3a3631", accent: "#c08552" }}>
      <div ref={ref} style={{ "--lx": -pt.x, "--ly": -pt.y } as React.CSSProperties}>
        <section className="c37-hero">
          <div className="wrap c37-grid">
            <div className="c37-copy">
              <h1>Quietly, completely in control.</h1>
              <p className="c37-lede">{BRAND.intro}</p>
              <CtaPair />
            </div>
            <div className="c37-tiles">{FEATURES.slice(0, 6).map((f) => <div key={f.key} className="c37-tile"><Icon name={f.key} size={30} /><span>{f.title}</span></div>)}</div>
          </div>
        </section>
        <Section id="features" className="c37-feat"><div className="wrap"><Heading eyebrow="Features" title="Shaped by light, built for work." sub={BRAND.detail} /><FeatureGrid className="c37-fg" /></div></Section>
      </div>
      <Section id="demo" className="c37-demo"><div className="wrap c37-demo-in"><Heading eyebrow="Demo" title="A calm counter." /><POSDemo /></div></Section>
    </Page>
  );
}

/* 38 — 3D Interface: carousel of product screens */
const SCREENS: { t: string; el: () => React.ReactNode }[] = [
  { t: "Point of sale", el: () => <POSDemo /> },
  { t: "Reports", el: () => <DashboardDemo compact /> },
  { t: "Expiry", el: () => <ExpiryTimeline /> },
  { t: "Branches", el: () => <BranchNetwork /> },
];
function Interface3D() {
  const [i, setI] = useState(0);
  const motion = useMotion();
  const n = SCREENS.length;
  return (
    <Page k="c38" mark={{ bg: "#a3e635", fg: "#0c0f0a", accent: "#0c0f0a" }}>
      <section className="c38-hero">
        <div className="wrap c38-copy">
          <h1>The whole platform, <span>in three dimensions.</span></h1>
          <p className="c38-lede">{BRAND.scope}</p>
          <CtaPair secondary={CTAS.explore} secondaryHref="#features" />
        </div>
        <div className="c38-ring" style={{ "--i": i } as React.CSSProperties} data-motion={motion ? "1" : "0"}>
          {SCREENS.map((s, k) => (
            <div key={s.t} className="c38-screen" style={{ "--k": k, "--n": n } as React.CSSProperties} data-on={k === i ? "1" : "0"} inert={k !== i || undefined}>
              <p>{s.t}</p>{s.el()}
            </div>
          ))}
        </div>
        <div className="c38-ctrl">
          <button type="button" onClick={() => setI((i + n - 1) % n)} aria-label="Previous screen">‹</button>
          {SCREENS.map((s, k) => <button key={s.t} type="button" aria-pressed={k === i} onClick={() => setI(k)}>{s.t}</button>)}
          <button type="button" onClick={() => setI((i + 1) % n)} aria-label="Next screen">›</button>
        </div>
      </section>
      <Section id="features" className="c38-feat"><div className="wrap"><Heading eyebrow="Features" title="Every surface, connected." /><FeatureGrid className="c38-fg" /></div></Section>
      <span data-anchor="demo" />
    </Page>
  );
}

/* 39 — Orbit */
function OrbitConcept() {
  return (
    <Page k="c39" mark={{ bg: "#c084fc", fg: "#0d0618", accent: "#0d0618" }}>
      <section className="c39-hero">
        <div className="c39-stars" aria-hidden="true" />
        <div className="wrap c39-grid">
          <div className="c39-copy">
            <h1>Everything in your pharmacy, <span>orbiting one centre.</span></h1>
            <p className="c39-lede">{BRAND.intro}</p>
            <CtaPair />
          </div>
          <Orbit className="c39-orbit" markSize={84} />
        </div>
      </section>
      <Section id="features" className="c39-feat"><div className="wrap"><Heading eyebrow="Features" title="Nine modules in one system." sub={BRAND.scope} /><FeatureGrid className="c39-fg" /></div></Section>
      <Section id="demo" className="c39-demo"><div className="wrap c39-demo-in"><Heading eyebrow="Demo" title="Mission control for your sales." /><DashboardDemo /></div></Section>
    </Page>
  );
}

/* 40 — Shelf Life */
function ShelfLife() {
  return (
    <Page k="c40" mark={{ bg: "#7c4a2d", fg: "#fff6e9", accent: "#f2c14e" }}>
      <section className="c40-hero">
        <div className="wrap c40-grid">
          <div className="c40-copy">
            <p className="c40-kicker">Advanced inventory</p>
            <h1>Know the shelf life of every product.</h1>
            <p className="c40-lede">{FEATURES[1]!.body} {BRAND.tagline}</p>
            <CtaPair />
          </div>
          <Shelves className="c40-shelves" />
        </div>
      </section>
      <Section className="c40-exp"><div className="wrap c40-exp-in"><Heading eyebrow="Expiry" title="Sell what expires first." sub="Stock is tracked by batch, so the earliest expiry is always visible." /><ExpiryTimeline /></div></Section>
      <Section id="features" className="c40-feat"><div className="wrap"><Heading eyebrow="Features" title="More than the shelf." sub={BRAND.scope} /><FeatureGrid className="c40-fg" /></div></Section>
      <Section id="demo" className="c40-demo"><div className="wrap c40-demo-in"><Heading eyebrow="Demo" title="Take stock off the shelf." /><POSDemo /></div></Section>
    </Page>
  );
}

/* 41 — Counter: the hero is the point of sale */
function Counter() {
  return (
    <Page k="c41" mark={{ bg: "#111", fg: "#fffdf6", accent: "#ef4444" }}>
      <section className="c41-hero">
        <div className="wrap">
          <div className="c41-head">
            <h1>Open the counter.</h1>
            <p>{FEATURES[0]!.body} Try it now: this is a working sample point of sale.</p>
          </div>
          <div className="c41-till"><POSDemo /></div>
          <div className="c41-under"><p>{BRAND.intro}</p><CtaPair secondary={CTAS.explore} secondaryHref="#features" /></div>
        </div>
      </section>
      <Section id="features" className="c41-feat">
        <div className="wrap">
          <Heading eyebrow="Beyond the counter" title="The receipt is only the start." />
          <div className="c41-roll">{FEATURES.map((f) => <div key={f.key} className="c41-item"><span>{f.title}</span><i /><b>✓</b><small>{f.body}</small></div>)}</div>
        </div>
      </Section>
      <span data-anchor="demo" />
    </Page>
  );
}

/* 42 — Blueprint */
const BP_NODES = [
  { k: "pos", x: 8, y: 14 }, { k: "inventory", x: 38, y: 8 }, { k: "purchasing", x: 68, y: 14 },
  { k: "dispensing", x: 8, y: 52 }, { k: "reports", x: 68, y: 52 },
  { k: "finance", x: 8, y: 86 }, { k: "branches", x: 38, y: 92 }, { k: "staff", x: 68, y: 86 },
] as const;
function Blueprint() {
  return (
    <Page k="c42" mark={{ bg: "#fff", fg: "#0b3a8c", accent: "#0b3a8c" }}>
      <section className="c42-hero">
        <div className="wrap c42-grid">
          <div className="c42-copy">
            <p className="c42-kicker">DWG. 001 — System overview</p>
            <h1>Engineered for the way a pharmacy works.</h1>
            <p className="c42-lede">{BRAND.scope}</p>
            <CtaPair />
          </div>
          <div className="c42-plan" aria-label="Diagram: PharmAxis modules connected to one core">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              {BP_NODES.map((n) => <line key={n.k} x1={n.x + 12} y1={n.y} x2="50" y2="50" />)}
            </svg>
            <div className="c42-core"><Mark size={36} bg="#fff" fg="#0b3a8c" accent="#0b3a8c" /><span>PharmAxis core</span></div>
            {BP_NODES.map((n, i) => {
              const f = FEATURES.find((x) => x.key === n.k)!;
              return <div key={n.k} className="c42-node" style={{ left: `${n.x}%`, top: `${n.y}%`, animationDelay: `${0.4 + i * 0.12}s` }}><Icon name={f.key} size={16} /><span>{f.title}</span></div>;
            })}
            <span className="c42-dim">Web &amp; Android</span>
          </div>
        </div>
      </section>
      <Section id="features" className="c42-feat"><div className="wrap"><Heading eyebrow="Specification" title="Components." /><FeatureGrid className="c42-fg" numbered /></div></Section>
      <Section id="demo" className="c42-demo"><div className="wrap c42-demo-in"><Heading eyebrow="Test rig" title="Run a sample sale." /><POSDemo /></div></Section>
    </Page>
  );
}

export const SET_E: ConceptMeta[] = [
  { id: "c33", num: 33, name: "Motion Graphics", category: "Cinematic", desc: "An explainer-style animated screen loops through three scenes: a receipt prints, stock stacks up, a report line draws.", palette: ["#1a0b2e", "#ff5f1f", "#ffd166", "#ffffff"], type: { display: "Bricolage Grotesque", body: "Inter" }, hero: "Three-word headline beside a looping animated screen", nav: "Dark purple bar", motion: "Scene-based keyframe loop", bg: "#1a0b2e", Component: MotionGraphics },
  { id: "c34", num: 34, name: "Product-First", category: "Minimal", desc: "Almost no marketing: one line of copy and the product itself, in a browser frame you can switch between POS, reports and expiry.", palette: ["#fafafa", "#111111", "#22c55e", "#e5e5e5"], type: { display: "Inter", body: "Inter" }, hero: "Tabbed live product in a browser frame", nav: "Bare minimal bar", motion: "Instant view switching", bg: "#fafafa", Component: ProductFirst },
  { id: "c35", num: 35, name: "Color Block", category: "Bright healthcare", desc: "Flat blocks of saturated colour: a four-tile hero and a full-width colour band for every module.", palette: ["#ff6b6b", "#ffd93d", "#4d96ff", "#9b5de5", "#111111"], type: { display: "Outfit", body: "Outfit" }, hero: "Four-tile colour grid", nav: "Black bar, yellow mark", motion: "Bands slide on hover", bg: "#ffffff", Component: ColorBlock },
  { id: "c36", num: 36, name: "Navy & Teal", category: "Pharmaceutical", desc: "Classic pharmaceutical confidence: navy hero, teal molecule and a soft wave into clean white sections.", palette: ["#0b1f3a", "#14b8a6", "#ffffff", "#e6f7f5"], type: { display: "Plus Jakarta Sans", body: "Plus Jakarta Sans" }, hero: "Copy beside a teal molecule, wave divider", nav: "Navy bar, teal CTA", motion: "Molecule rotation, gentle reveals", bg: "#0b1f3a", Component: NavyTeal },
  { id: "c37", num: 37, name: "Light & Shadow", category: "Luxury", desc: "Soft embossed tiles on warm stone; your pointer acts as the light source and every shadow moves with it.", palette: ["#e8e6e1", "#3a3631", "#c08552", "#ffffff"], type: { display: "Cormorant Garamond", body: "Manrope" }, hero: "Copy beside embossed module tiles", nav: "Stone-coloured bar", motion: "Pointer-driven shadows", bg: "#e8e6e1", Component: LightShadow },
  { id: "c38", num: 38, name: "3D Interface", category: "Immersive 3D", desc: "Live product screens arranged on a rotating 3D ring; spin it to bring POS, reports, expiry or branches to the front.", palette: ["#0c0f0a", "#a3e635", "#1f2a14", "#ffffff"], type: { display: "Space Grotesk", body: "Space Grotesk" }, hero: "Headline above a 3D carousel of live screens", nav: "Dark bar, lime CTA", motion: "3D ring rotation", bg: "#0c0f0a", Component: Interface3D },
  { id: "c39", num: 39, name: "Orbit", category: "Brand-native", desc: "The PharmAxis mark at the centre of a starfield, with every module orbiting it on its own path.", palette: ["#0d0618", "#c084fc", "#38bdf8", "#f5f3ff"], type: { display: "Sora", body: "Sora" }, hero: "Copy beside orbiting module icons", nav: "Dark violet bar", motion: "Orbits, twinkling stars", bg: "#0d0618", Component: OrbitConcept },
  { id: "c40", num: 40, name: "Shelf Life", category: "Pharmaceutical", desc: "Warm wood and amber: an isometric shelf of stock and an expiry timeline that puts inventory at the centre.", palette: ["#fff6e9", "#7c4a2d", "#f2c14e", "#2f5d50"], type: { display: "DM Serif Display", body: "Inter" }, hero: "Copy beside isometric pharmacy shelves", nav: "Cream bar, wood CTA", motion: "Shelves fill, expiry dots pulse", bg: "#fff6e9", Component: ShelfLife },
  { id: "c41", num: 41, name: "Counter", category: "Data & product", desc: "The hero is the till: a full working point of sale on thermal-receipt paper, with features listed like a receipt roll.", palette: ["#fffdf6", "#111111", "#ef4444", "#e7e3d6"], type: { display: "IBM Plex Mono", body: "Inter" }, hero: "Full-width working POS as the hero", nav: "Receipt-white bar", motion: "Interactive cart, receipt feel", bg: "#fffdf6", Component: Counter },
  { id: "c42", num: 42, name: "Blueprint", category: "Experimental", desc: "A technical drawing on blueprint blue: modules wire into the PharmAxis core one by one, with drawing-sheet annotations.", palette: ["#0b3a8c", "#1e4fa8", "#ffffff", "#9cc3ff"], type: { display: "JetBrains Mono", body: "Inter" }, hero: "System diagram drawing itself on a blueprint grid", nav: "Blueprint bar", motion: "Lines draw, nodes plot in sequence", bg: "#0b3a8c", Component: Blueprint },
];
