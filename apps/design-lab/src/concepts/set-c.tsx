import { useState } from "react";
import { BRAND, CTAS, DEMO_PRODUCTS, FEATURES } from "../content";
import { Icon, Section } from "../kit";
import { CtaPair, FeatureGrid, Heading } from "../parts";
import { Reveal, useMotion, usePointer, useScrollProgress } from "../runtime";
import { ScanScene } from "../engines/canvas";
import { BranchNetwork, DashboardDemo, ExpiryTimeline, GlassStack, KineticWords, POSDemo, ProductFacts } from "../engines/demos";
import { useTicker } from "./flag-b";
import { Page } from "./shared";
import type { ConceptMeta } from "./types";
import "./set-c.css";

/* 13 — Linear Precision */
function LinearPrecision() {
  const [ref, p] = useScrollProgress<HTMLDivElement>();
  const tilt = Math.max(0, 22 - p * 50);
  return (
    <Page k="c13" mark={{ bg: "#f7f8f8", fg: "#08090a", accent: "#8b8dfc" }}>
      <section className="c13-hero">
        <div className="c13-glow" aria-hidden="true" />
        <div className="wrap c13-copy">
          <A2 />
          <h1>PharmAxis is a better way<br />to run a pharmacy</h1>
          <p className="c13-lede">{BRAND.tagline} Point of sale, inventory, purchasing, prescriptions and finance in one fast system.</p>
          <CtaPair secondary={CTAS.explore} secondaryHref="#features" />
        </div>
        <div className="wrap c13-shot" ref={ref}>
          <div className="c13-tilt" style={{ transform: `perspective(1400px) rotateX(${tilt}deg)` }}><DashboardDemo /></div>
        </div>
      </section>
      <Section id="features" className="c13-feat">
        <div className="wrap">
          <Heading eyebrow="Built for speed" title="Purpose-built for pharmacy operations" sub={BRAND.scope} />
          <FeatureGrid className="c13-fg" />
        </div>
      </Section>
      <Section id="demo" className="c13-demo"><div className="wrap c13-demo-in"><Heading eyebrow="Point of sale" title="Fast at the counter." sub={FEATURES[0]!.body} /><POSDemo /></div></Section>
    </Page>
  );
}
function A2() {
  return <a className="c13-chip" href="#features" onClick={(e) => e.preventDefault()}><span>New</span> Web platform and Android app <Icon name="arrow" size={14} /></a>;
}

/* 14 — Stripe Prism */
function StripePrism() {
  return (
    <Page k="c14" mark={{ bg: "#0a2540", fg: "#fff", accent: "#00d4b8" }}>
      <section className="c14-hero">
        <div className="c14-band" aria-hidden="true"><i /><i /><i /><i /></div>
        <div className="wrap c14-grid">
          <div className="c14-copy">
            <h1>Pharmacy infrastructure for the whole business</h1>
            <p className="c14-lede">{BRAND.intro}</p>
            <CtaPair primary={CTAS.primary} secondary={CTAS.sales} secondaryHref="#contact" />
          </div>
          <div className="c14-devices">
            <div className="c14-phone"><div className="c14-phone-in"><b>Receipt</b>{DEMO_PRODUCTS.slice(0, 3).map((p) => <div key={p.sku} className="c14-line"><span>{p.name}</span><span>{p.price}</span></div>)}<div className="c14-line c14-tot"><span>Total UGX</span><span>{DEMO_PRODUCTS.slice(0, 3).reduce((a, p) => a + p.price, 0).toLocaleString()}</span></div><small>Sample</small></div></div>
            <div className="c14-card"><DashboardDemo compact /></div>
          </div>
        </div>
      </section>
      <Section id="features" className="c14-feat">
        <div className="wrap">
          <Heading eyebrow="A complete platform" title="One integrated system for every pharmacy operation" sub={BRAND.detail} />
          <div className="c14-cols">
            {FEATURES.map((f, i) => (
              <Reveal key={f.key} className="c14-col" delay={(i % 3) * 70}>
                <span className="c14-ic"><Icon name={f.key} size={20} /></span>
                <h3>{f.title}</h3><p>{f.body}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </Section>
      <Section id="demo" className="c14-demo"><div className="wrap c14-demo-in"><Heading eyebrow="Demo" title="Take a sale end to end." /><POSDemo /></div></Section>
    </Page>
  );
}

/* 15 — Product Theatre */
function ProductTheatre() {
  const [ref, pt] = usePointer<HTMLDivElement>();
  const motion = useMotion();
  const x = 50 + pt.x * 40, y = 50 + pt.y * 40;
  return (
    <Page k="c15" mark={{ bg: "#f5efe6", fg: "#0c0a09", accent: "#e11d48" }} navCta={CTAS.demo}>
      <section className="c15-hero">
        <div className="wrap c15-copy">
          <p className="c15-kicker">Now showing</p>
          <h1>The pharmacy,<br /><em>in the spotlight.</em></h1>
          <p className="c15-lede">Move your pointer across the stage. {BRAND.scope}</p>
        </div>
        <div className="wrap">
          <div ref={ref} className="c15-stage" style={{ "--x": `${motion ? x : 50}%`, "--y": `${motion ? y : 45}%` } as React.CSSProperties}>
            <div className="c15-curtain c15-l" aria-hidden="true" /><div className="c15-curtain c15-r" aria-hidden="true" />
            <DashboardDemo />
            <div className="c15-dark" aria-hidden="true" />
          </div>
          <CtaPair className="c15-ctas" />
        </div>
      </section>
      <Section id="features" className="c15-feat">
        <div className="wrap">
          <Heading eyebrow="The cast" title="Nine modules. One production." />
          <ol className="c15-cast">{FEATURES.map((f, i) => <Reveal as="li" key={f.key} delay={i * 40}><span>Act {i + 1}</span><h3>{f.title}</h3><p>{f.body}</p></Reveal>)}</ol>
        </div>
      </Section>
      <Section id="demo" className="c15-demo"><div className="wrap c15-demo-in"><Heading eyebrow="Encore" title="Take the counter yourself." /><POSDemo /></div></Section>
    </Page>
  );
}

/* 16 — Neo-Brutal */
function NeoBrutal() {
  const [n, setN] = useState(0);
  return (
    <Page k="c16" mark={{ bg: "#111", fg: "#ffe14d", accent: "#ff5c8a" }}>
      <section className="c16-hero">
        <div className="wrap c16-grid">
          <div className="c16-copy">
            <span className="c16-sticker">Web + Android!</span>
            <h1>Run your pharmacy <mark>without the mess.</mark></h1>
            <p className="c16-lede">{BRAND.value}</p>
            <CtaPair />
          </div>
          <div className="c16-stack">
            {FEATURES.slice(0, 4).map((f, i) => (
              <button key={f.key} type="button" className="c16-block" data-on={n === i ? "1" : "0"} onClick={() => setN(i)} style={{ "--r": `${[-4, 3, -2, 5][i]}deg` } as React.CSSProperties}>
                <Icon name={f.key} size={26} /><b>{f.title}</b>{n === i && <span>{f.body}</span>}
              </button>
            ))}
          </div>
        </div>
      </section>
      <div className="c16-tape" aria-hidden="true">{Array.from({ length: 2 }, (_, k) => <span key={k}>{FEATURES.map((f) => `${f.title} ★ `).join("")}</span>)}</div>
      <Section id="features" className="c16-feat"><div className="wrap"><Heading eyebrow="Features" title="Everything. In one box." sub={BRAND.scope} /><FeatureGrid className="c16-fg" /></div></Section>
      <Section id="demo" className="c16-demo"><div className="wrap c16-demo-in"><Heading eyebrow="Demo" title="Go on, press the buttons." /><POSDemo /></div></Section>
    </Page>
  );
}

/* 17 — Glass Lab */
function GlassLab() {
  return (
    <Page k="c17" mark={{ bg: "rgba(255,255,255,.18)", fg: "#fff", accent: "#a5f3fc" }}>
      <div className="c17-orbs" aria-hidden="true"><i /><i /><i /><i /></div>
      <section className="c17-hero">
        <div className="wrap c17-grid">
          <div className="c17-copy">
            <p className="c17-chip">Pharmacy management</p>
            <h1>Clarity for every part of your pharmacy.</h1>
            <p className="c17-lede">{BRAND.intro}</p>
            <CtaPair secondary={CTAS.explore} secondaryHref="#features" />
          </div>
          <GlassStack />
        </div>
      </section>
      <Section id="features" className="c17-feat"><div className="wrap"><Heading eyebrow="Features" title="Layered, connected, transparent." sub={BRAND.detail} /><FeatureGrid className="c17-fg" /></div></Section>
      <Section id="demo" className="c17-demo"><div className="wrap c17-demo-in"><Heading eyebrow="Demo" title="Look through the glass." /><DashboardDemo /></div></Section>
    </Page>
  );
}

/* 18 — Bento Board */
function BentoBoard() {
  return (
    <Page k="c18" mark={{ bg: "#111827", fg: "#fff", accent: "#34d399" }}>
      <section className="c18-hero">
        <div className="wrap">
          <div className="c18-head">
            <h1>Every pharmacy tool,<br />in one tidy box.</h1>
            <div><p className="c18-lede">{BRAND.intro}</p><CtaPair /></div>
          </div>
          <div className="c18-bento">
            <div className="c18-b c18-pos"><h3>Point of sale</h3><POSDemo /></div>
            <div className="c18-b c18-scan"><h3>Barcode lookup</h3><ScanScene /></div>
            <div className="c18-b c18-exp"><h3>Expiry</h3><ExpiryTimeline /></div>
            <div className="c18-b c18-net"><h3>Branches</h3><BranchNetwork /></div>
            <div className="c18-b c18-facts"><ProductFacts /></div>
          </div>
        </div>
      </section>
      <Section id="features" className="c18-feat"><div className="wrap"><Heading eyebrow="Features" title="Nine modules, sized to fit." /><FeatureGrid className="c18-fg" /></div></Section>
      <Section id="demo" className="c18-demo"><div className="wrap"><Heading eyebrow="Demo" title="Open the reports." /><DashboardDemo /></div></Section>
    </Page>
  );
}

/* 19 — Typeface */
function Typeface() {
  return (
    <Page k="c19" mark={{ bg: "#000", fg: "#fff", accent: "#fff" }}>
      <section className="c19-hero">
        <div className="wrap">
          <p className="c19-spec"><span>PharmAxis</span><span>Specimen № 1</span><span>Bodoni Moda / Inter</span></p>
          <h1>
            <span className="c19-a">Pharmacy</span>
            <span className="c19-b"><KineticWords words={["dispensing", "inventory", "purchasing", "reporting", "selling"]} /></span>
            <span className="c19-c">made <i>simple.</i></span>
          </h1>
          <div className="c19-under"><p>{BRAND.intro}</p><CtaPair /></div>
        </div>
      </section>
      <Section id="features" className="c19-feat">
        <div className="wrap">
          <p className="c19-spec"><span>Features</span><span>Nine weights</span><span>Aa</span></p>
          <ul className="c19-scale">{FEATURES.map((f, i) => <Reveal as="li" key={f.key} style={{ fontSize: `${2.8 - i * 0.18}em` }}><b>{f.title}</b><small>{f.body}</small></Reveal>)}</ul>
        </div>
      </Section>
      <Section id="demo" className="c19-demo"><div className="wrap c19-demo-in"><h2 className="c19-big">Try it.</h2><POSDemo /></div></Section>
    </Page>
  );
}

/* 20 — Pastel Pharma */
function PastelPharma() {
  return (
    <Page k="c20" mark={{ bg: "#7c6cf0", fg: "#fff", accent: "#ffd6e8" }}>
      <section className="c20-hero">
        <div className="c20-blobs" aria-hidden="true"><i /><i /><i /></div>
        <div className="wrap c20-copy">
          <h1>Pharmacy management that feels <em>gentle.</em></h1>
          <p className="c20-lede">{BRAND.intro}</p>
          <CtaPair />
          <div className="c20-chips">{FEATURES.map((f) => <span key={f.key}><Icon name={f.key} size={16} />{f.title}</span>)}</div>
        </div>
      </section>
      <Section id="features" className="c20-feat"><div className="wrap"><Heading eyebrow="Features" title="Soft on the eyes, serious underneath." sub={BRAND.scope} /><FeatureGrid className="c20-fg" /></div></Section>
      <Section id="demo" className="c20-demo"><div className="wrap c20-demo-in"><Heading eyebrow="Demo" title="Ring up a sample sale." /><POSDemo /></div></Section>
    </Page>
  );
}

/* 21 — Monochrome */
function Monochrome() {
  return (
    <Page k="c21" mark={{ bg: "#fff", fg: "#000", accent: "#000" }}>
      <section className="c21-hero">
        <div className="wrap">
          <h1><span>Black.</span><span>White.</span><span>Complete control.</span></h1>
          <div className="c21-row"><p>{BRAND.intro}</p><CtaPair /></div>
        </div>
      </section>
      <Section id="features" className="c21-feat c21-inv">
        <div className="wrap">
          <Heading eyebrow="Features" title="Nothing extra. Everything needed." />
          <ol className="c21-list">{FEATURES.map((f, i) => <Reveal as="li" key={f.key}><span>{String(i + 1).padStart(2, "0")}</span><h3>{f.title}</h3><p>{f.body}</p></Reveal>)}</ol>
        </div>
      </Section>
      <Section id="demo" className="c21-demo"><div className="wrap c21-demo-in"><Heading eyebrow="Demo" title="Switch reports." /><DashboardDemo /></div></Section>
    </Page>
  );
}

/* 22 — Night Pharmacy */
function NightPharmacy() {
  const t = useTicker(4200);
  return (
    <Page k="c22" mark={{ bg: "#0a0f1e", fg: "#39ff88", accent: "#39ff88" }}>
      <section className="c22-hero">
        <div className="c22-rain" aria-hidden="true" />
        <div className="wrap c22-grid">
          <div className="c22-sign" aria-hidden="true" data-f={t % 3 === 0 ? "1" : "0"}>
            <div className="c22-cross"><i /><i /></div>
            <span className="c22-neon">PharmAxis</span>
          </div>
          <div className="c22-copy">
            <h1>Lights on. <span>Records straight.</span></h1>
            <p className="c22-lede">{BRAND.intro}</p>
            <CtaPair />
          </div>
        </div>
      </section>
      <Section id="features" className="c22-feat"><div className="wrap"><Heading eyebrow="Features" title="Everything glows when it's organised." sub={BRAND.detail} /><FeatureGrid className="c22-fg" /></div></Section>
      <Section id="demo" className="c22-demo"><div className="wrap c22-demo-in"><Heading eyebrow="Demo" title="The counter, after dark." /><POSDemo /></div></Section>
    </Page>
  );
}

export const SET_C: ConceptMeta[] = [
  { id: "c13", num: 13, name: "Linear Precision", category: "Dark premium", desc: "Near-black software minimalism: a soft violet glow, crisp type and a product view that flattens from a tilt as you scroll.", palette: ["#08090a", "#1c1d21", "#8b8dfc", "#f7f8f8"], type: { display: "Inter", body: "Inter" }, hero: "Centred headline over a tilted live dashboard", nav: "Thin dark bar", motion: "Scroll-flattening 3D tilt, glow breathing", bg: "#08090a", Component: LinearPrecision },
  { id: "c14", num: 14, name: "Stripe Prism", category: "Data & product", desc: "An angled band of moving colour behind a confident fintech-style hero, with a receipt phone and dashboard card overlapping.", palette: ["#f6f9fc", "#0a2540", "#635bff", "#00d4b8", "#ff7a59"], type: { display: "Sora", body: "Inter" }, hero: "Skewed animated gradient band, copy left, layered devices right", nav: "Transparent bar over colour", motion: "Flowing gradient stripes, staggered columns", bg: "#f6f9fc", Component: StripePrism },
  { id: "c15", num: 15, name: "Product Theatre", category: "Cinematic", desc: "A dark stage with velvet curtains; your pointer is the spotlight that reveals the live dashboard beneath.", palette: ["#0c0a09", "#7f1d1d", "#f5efe6", "#e11d48"], type: { display: "Playfair Display", body: "Inter" }, hero: "Pointer-driven spotlight on a curtained stage", nav: "Dark bar, demo CTA", motion: "Curtains part, spotlight follows pointer", bg: "#0c0a09", Component: ProductTheatre },
  { id: "c16", num: 16, name: "Neo-Brutal", category: "Experimental", desc: "Thick black outlines, hard offset shadows, sticker labels and tilted blocks you can click open. Loud and memorable.", palette: ["#fff8e7", "#111111", "#ffe14d", "#ff5c8a", "#4dd4ff"], type: { display: "Archivo Black", body: "Space Grotesk" }, hero: "Chunky headline with clickable tilted feature blocks", nav: "Bordered bar with hard shadow", motion: "Press-down buttons, scrolling tape", bg: "#fff8e7", Component: NeoBrutal },
  { id: "c17", num: 17, name: "Glass Lab", category: "Dark premium", desc: "Frosted glass panels floating over slow, glowing colour orbs; the module stack tilts toward your pointer.", palette: ["#0b1026", "#3b2a8f", "#22d3ee", "#f472b6", "#ffffff"], type: { display: "Manrope", body: "Manrope" }, hero: "Copy beside a pointer-tilted glass stack", nav: "Frosted floating bar", motion: "Drifting orbs, glass tilt, blur depth", bg: "#0b1026", Component: GlassLab },
  { id: "c18", num: 18, name: "Bento Board", category: "Data & product", desc: "The hero is a bento box of working widgets: a POS, barcode lookup, expiry timeline and branch network, all live.", palette: ["#f4f4f5", "#111827", "#34d399", "#ffffff"], type: { display: "Inter", body: "Inter" }, hero: "Split headline above a grid of live widgets", nav: "Light minimal bar", motion: "Each tile animates on its own", bg: "#f4f4f5", Component: BentoBoard },
  { id: "c19", num: 19, name: "Typeface", category: "Typographic", desc: "A type specimen: towering Bodoni with a rotating verb, and modules set in a descending scale like a font proof.", palette: ["#ffffff", "#000000", "#f1f1f1"], type: { display: "Bodoni Moda", body: "Inter" }, hero: "Three-line specimen headline with rotating word", nav: "Hairline specimen bar", motion: "Rotating verbs, scale reveal", bg: "#ffffff", Component: Typeface },
  { id: "c20", num: 20, name: "Pastel Pharma", category: "Bright healthcare", desc: "Soft lavender, peach and mint blobs, rounded friendly cards and a gentle serif. Calm, approachable healthcare.", palette: ["#fdf7ff", "#7c6cf0", "#ffd6e8", "#c8f2e1", "#ffe7c7"], type: { display: "Instrument Serif", body: "Inter" }, hero: "Centred serif headline over morphing pastel blobs", nav: "Soft rounded bar", motion: "Morphing blobs, floating chips", bg: "#fdf7ff", Component: PastelPharma },
  { id: "c21", num: 21, name: "Monochrome", category: "Minimal", desc: "Strict black and white only, stacked three-word hero and inverted sections. Discipline as a design statement.", palette: ["#ffffff", "#000000", "#777777"], type: { display: "Inter", body: "Inter" }, hero: "Stacked three-line statement", nav: "Plain black-on-white", motion: "Line-by-line reveals, inverted bands", bg: "#ffffff", Component: Monochrome },
  { id: "c22", num: 22, name: "Night Pharmacy", category: "Dark premium", desc: "A glowing green neon pharmacy cross and sign that flickers in the rain, set against deep midnight blue.", palette: ["#0a0f1e", "#111a33", "#39ff88", "#ff4fd8"], type: { display: "Major Mono Display", body: "Manrope" }, hero: "Neon cross and sign beside headline", nav: "Dark bar with neon CTA", motion: "Neon flicker, falling rain", bg: "#0a0f1e", Component: NightPharmacy },
];
