import { BRAND, CTAS, DEMO_PRODUCTS, FEATURES } from "../content";
import { Icon, Section } from "../kit";
import { CtaPair, FeatureGrid, Heading } from "../parts";
import { Reveal, usePointer, useScrollProgress, useStickyProgress } from "../runtime";
import { CapsuleField } from "../engines/canvas";
import { DashboardDemo, ExpiryTimeline, POSDemo, RxSheet, SplitCapsuleScene } from "../engines/demos";
import { Page } from "./shared";
import type { ConceptMeta } from "./types";
import "./set-d.css";

/* 23 — Data Story: sticky chart that changes as the story scrolls */
const STEPS = [
  { t: "Every sale is recorded.", b: FEATURES[0]!.body, vals: [4, 6, 5, 8, 7, 9, 11], label: "Sales this week (sample)" },
  { t: "Every batch is counted.", b: FEATURES[1]!.body, vals: DEMO_PRODUCTS.map((p) => Math.round(p.stock / 60) + 1), label: "Stock by product (sample)" },
  { t: "Every expiry is watched.", b: "Stock is tracked by batch, so the earliest expiry is always visible and can be sold first.", vals: [2, 3, 5, 7, 9, 11, 12], label: "Months to expiry (sample)" },
  { t: "Every decision is informed.", b: FEATURES[5]!.body, vals: [3, 5, 6, 6, 8, 10, 12], label: "Revenue trend (sample)" },
];
function DataStory() {
  const [ref, p] = useStickyProgress<HTMLDivElement>();
  const step = Math.min(STEPS.length - 1, Math.floor(p * STEPS.length));
  const s = STEPS[step]!;
  const max = Math.max(...s.vals);
  return (
    <Page k="c23" mark={{ bg: "#1a1a2e", fg: "#fff", accent: "#ff6b35" }}>
      <section className="c23-hero">
        <div className="wrap">
          <p className="c23-kicker">A data story in four parts</p>
          <h1>What happens when your pharmacy <mark>keeps every number?</mark></h1>
          <p className="c23-lede">{BRAND.intro}</p>
          <CtaPair secondary="Read the story" secondaryHref="#demo" />
        </div>
      </section>
      <section className="c23-story" ref={ref} data-anchor="demo">
        <div className="c23-sticky">
          <div className="wrap c23-sgrid">
            <div className="c23-steps">
              {STEPS.map((x, i) => <div key={x.t} className="c23-step" data-on={i === step ? "1" : "0"}><span>0{i + 1}</span><h2>{x.t}</h2><p>{x.b}</p></div>)}
            </div>
            <figure className="c23-chart" aria-label={s.label}>
              <figcaption>{s.label}</figcaption>
              <div className="c23-bars">{s.vals.map((v, i) => <i key={i} style={{ height: `${(v / max) * 100}%`, transitionDelay: `${i * 40}ms` }} data-hi={i === s.vals.indexOf(max) ? "1" : "0"} />)}</div>
              <div className="c23-prog"><i style={{ width: `${p * 100}%` }} /></div>
            </figure>
          </div>
        </div>
      </section>
      <Section id="features" className="c23-feat"><div className="wrap"><Heading eyebrow="Features" title="The modules behind the numbers." sub={BRAND.scope} /><FeatureGrid className="c23-fg" numbered /></div></Section>
      <Section className="c23-demo"><div className="wrap c23-demo-in"><Heading eyebrow="Explore" title="Your own dashboard." sub={BRAND.detail} /><DashboardDemo /></div></Section>
    </Page>
  );
}

/* 24 — Prescription Paper */
function PrescriptionPaper() {
  return (
    <Page k="c24" mark={{ bg: "#1e3a8a", fg: "#fff", accent: "#bfdbfe" }}>
      <section className="c24-hero">
        <div className="wrap c24-grid">
          <div className="c24-pad">
            <div className="c24-pad-head"><span className="c24-rx">℞</span><div><b>PharmAxis</b><small>Pharmacy management system</small></div></div>
            <h1>Take one platform.<br />Run the whole pharmacy.</h1>
            <p className="c24-lede">{BRAND.intro}</p>
            <ol className="c24-dir">
              <li>Record every sale and receipt.</li>
              <li>Track stock by batch and expiry.</li>
              <li>Review reports and refill as needed.</li>
            </ol>
            <CtaPair />
            <span className="c24-stamp">Web &amp; Android</span>
          </div>
          <RxSheet />
        </div>
      </section>
      <Section id="features" className="c24-feat">
        <div className="wrap">
          <Heading eyebrow="Contents" title="What's in the box." sub={BRAND.scope} />
          <ul className="c24-label">{FEATURES.map((f) => <li key={f.key}><b>{f.title}</b><span>{f.body}</span></li>)}</ul>
        </div>
      </Section>
      <Section id="demo" className="c24-demo"><div className="wrap c24-demo-in"><Heading eyebrow="Demo" title="Dispense a sample sale." /><POSDemo /></div></Section>
    </Page>
  );
}

/* 25 — Kinetic */
function KineticRow({ words, dir, speed }: { words: string[]; dir: number; speed: number }) {
  return (
    <div className="c25-row" style={{ "--d": `${speed}s`, "--dir": dir } as React.CSSProperties} aria-hidden="true">
      <div className="c25-track">{[0, 1].map((k) => <span key={k}>{words.map((w, i) => <b key={i} data-alt={i % 2 ? "1" : "0"}>{w}</b>)}</span>)}</div>
    </div>
  );
}
function Kinetic() {
  const [ref, p] = useScrollProgress<HTMLElement>();
  return (
    <Page k="c25" mark={{ bg: "#d4ff3a", fg: "#0a0a0a", accent: "#0a0a0a" }}>
      <section className="c25-hero" ref={ref} style={{ "--p": p } as React.CSSProperties}>
        <h1 className="sr-only">PharmAxis: pharmacy management in motion</h1>
        <KineticRow words={["Dispense", "Sell", "Restock", "Report"]} dir={1} speed={28} />
        <KineticRow words={["Batches", "Expiry", "Suppliers", "Receipts"]} dir={-1} speed={34} />
        <KineticRow words={["PharmAxis", "PharmAxis", "PharmAxis"]} dir={1} speed={22} />
        <div className="wrap c25-under"><p>{BRAND.intro}</p><CtaPair /></div>
      </section>
      <Section id="features" className="c25-feat">
        <div className="wrap">
          <Heading eyebrow="Features" title="Always moving. Always in order." />
          <ul className="c25-list">{FEATURES.map((f, i) => <Reveal as="li" key={f.key}><span>{String(i + 1).padStart(2, "0")}</span><h3>{f.title}</h3><p>{f.body}</p><Icon name="arrow" /></Reveal>)}</ul>
        </div>
      </Section>
      <Section id="demo" className="c25-demo"><div className="wrap c25-demo-in"><Heading eyebrow="Demo" title="Keep the counter moving." /><POSDemo /></div></Section>
    </Page>
  );
}

/* 26 — Parallax Depth */
function ParallaxDepth() {
  const [ref, pt] = usePointer<HTMLElement>();
  const [sref, p] = useScrollProgress<HTMLDivElement>();
  const layer = (d: number) => ({ transform: `translate3d(${pt.x * d * 14}px, ${pt.y * d * 10 - p * d * 120}px, 0)` });
  return (
    <Page k="c26" mark={{ bg: "#7dd3fc", fg: "#04122b", accent: "#04122b" }}>
      <section className="c26-hero" ref={ref}>
        <div className="c26-layers" ref={sref} aria-hidden="true">
          <div className="c26-l c26-l1" style={layer(1)}><CapsuleField palette={["#1e3a8a", "#1d4ed8", "#0e7490"]} count={14} speed={0.3} /></div>
          <div className="c26-l c26-l2" style={layer(2.2)}><CapsuleField palette={["#38bdf8", "#7dd3fc", "#e0f2fe"]} count={9} speed={0.5} kinds={["capsule"]} /></div>
          <div className="c26-l c26-l3" style={layer(4)}><CapsuleField palette={["#f0f9ff", "#fde68a"]} count={4} speed={0.7} kinds={["capsule", "round"]} /></div>
        </div>
        <div className="wrap c26-copy">
          <h1>Depth in every<br />part of your pharmacy.</h1>
          <p className="c26-lede">{BRAND.scope}</p>
          <CtaPair secondary={CTAS.explore} secondaryHref="#features" />
        </div>
      </section>
      <Section id="features" className="c26-feat"><div className="wrap"><Heading eyebrow="Features" title="Layer upon layer of control." sub={BRAND.detail} /><FeatureGrid className="c26-fg" /></div></Section>
      <Section id="demo" className="c26-demo"><div className="wrap c26-demo-in"><Heading eyebrow="Demo" title="Dive into the data." /><DashboardDemo /></div></Section>
    </Page>
  );
}

/* 27 — Capsule Split */
function CapsuleSplit() {
  return (
    <Page k="c27" mark={{ bg: "#e11d48", fg: "#fff", accent: "#fff" }}>
      <section className="c27-hero">
        <div className="wrap c27-copy">
          <p className="c27-kicker">Scroll to open</p>
          <h1>Everything your pharmacy needs, <span>inside one capsule.</span></h1>
          <p className="c27-lede">{BRAND.intro}</p>
          <CtaPair />
        </div>
      </section>
      <SplitCapsuleScene className="c27-split" caption={<><h2>One platform. Complete pharmacy control.</h2><p>{BRAND.scope}</p></>}>
        <DashboardDemo />
      </SplitCapsuleScene>
      <Section id="features" className="c27-feat"><div className="wrap"><Heading eyebrow="Ingredients" title="Nine active ingredients." /><FeatureGrid className="c27-fg" /></div></Section>
      <Section id="demo" className="c27-demo"><div className="wrap c27-demo-in"><Heading eyebrow="Demo" title="Ring up a sample sale." /><POSDemo /></div></Section>
    </Page>
  );
}

/* 28 — Gradient Atmosphere */
function GradientAtmosphere() {
  return (
    <Page k="c28" mark={{ bg: "#fff", fg: "#3b2f63", accent: "#f97362" }}>
      <section className="c28-hero">
        <div className="c28-mesh" aria-hidden="true"><i /><i /><i /><i /></div>
        <div className="wrap c28-copy">
          <h1>Calm, clear<br />pharmacy management.</h1>
          <p className="c28-lede">{BRAND.intro}</p>
          <CtaPair />
        </div>
      </section>
      <Section id="features" className="c28-feat"><div className="wrap"><Heading eyebrow="Features" title="A softer way to see everything." sub={BRAND.scope} /><FeatureGrid className="c28-fg" /></div></Section>
      <Section id="demo" className="c28-demo"><div className="wrap c28-demo-in"><Heading eyebrow="Demo" title="Explore the dashboard." /><DashboardDemo /></div></Section>
    </Page>
  );
}

/* 29 — Enterprise Classic */
function EnterpriseClassic() {
  return (
    <Page k="c29" mark={{ bg: "#0b3d91", fg: "#fff", accent: "#8ec5ff" }} navCta={CTAS.sales}>
      <section className="c29-hero">
        <div className="wrap c29-grid">
          <div className="c29-copy">
            <p className="c29-kicker">Pharmacy management for single sites and multi-branch groups</p>
            <h1>Reliable, secure pharmacy operations at every location.</h1>
            <p className="c29-lede">{BRAND.branches}</p>
            <CtaPair primary={CTAS.sales} secondary={CTAS.demo} />
            <ul className="c29-ticks">{["Role-based staff access", "Organisation-specific controls", "Web platform and Android app"].map((t) => <li key={t}><Icon name="check" size={16} />{t}</li>)}</ul>
          </div>
          <div className="c29-panel"><DashboardDemo /></div>
        </div>
      </section>
      <section className="c29-pillars">
        <div className="wrap c29-pgrid">{["Efficiency", "Reliability", "Security", "Growth"].map((t, i) => <Reveal key={t} delay={i * 80} className="c29-pillar"><b>{t}</b><span>Designed with {t.toLowerCase()} in mind.</span></Reveal>)}</div>
      </section>
      <Section id="features" className="c29-feat"><div className="wrap"><Heading eyebrow="Capabilities" title="A complete operating platform." sub={BRAND.scope} /><FeatureGrid className="c29-fg" /></div></Section>
      <Section id="demo" className="c29-demo"><div className="wrap c29-demo-in"><Heading eyebrow="Demo" title="Point of sale, ready for every branch." /><POSDemo /></div></Section>
    </Page>
  );
}

/* 30 — Magazine */
function Magazine() {
  return (
    <Page k="c30" mark={{ bg: "#111", fg: "#fff", accent: "#ff4d2e" }}>
      <section className="c30-hero">
        <div className="wrap">
          <div className="c30-mast"><span>Issue 01</span><b>The PharmAxis Review</b><span>Pharmacy management</span></div>
          <div className="c30-cover">
            <h1>The <em>orderly</em> pharmacy issue.</h1>
            <div className="c30-cols">
              <p className="c30-drop">{BRAND.intro} {BRAND.scope}</p>
              <p>{BRAND.detail}</p>
              <aside className="c30-pull">“Less time managing disconnected records. More time growing the business.”</aside>
            </div>
            <CtaPair />
          </div>
        </div>
      </section>
      <Section id="features" className="c30-feat">
        <div className="wrap">
          <div className="c30-mast"><span>Inside</span><b>Nine features</b><span>p. 2–10</span></div>
          <div className="c30-toc">{FEATURES.map((f, i) => <Reveal key={f.key} className="c30-art"><span>p. {i + 2}</span><h3>{f.title}</h3><p>{f.body}</p></Reveal>)}</div>
        </div>
      </Section>
      <Section id="demo" className="c30-demo"><div className="wrap c30-demo-in"><Heading eyebrow="Hands on" title="Try the counter, centre spread." /><POSDemo /></div></Section>
    </Page>
  );
}

/* 31 — Geometric */
function Geometric() {
  const [ref, pt] = usePointer<HTMLDivElement>();
  return (
    <Page k="c31" mark={{ bg: "#1d3fbb", fg: "#fff", accent: "#ffcc00" }}>
      <section className="c31-hero">
        <div className="wrap c31-grid">
          <div className="c31-copy">
            <h1>Order,<br />shape &amp;<br />control.</h1>
            <p className="c31-lede">{BRAND.intro}</p>
            <CtaPair />
          </div>
          <div className="c31-shapes" ref={ref} aria-hidden="true" style={{ "--px": pt.x, "--py": pt.y } as React.CSSProperties}>
            <i className="c31-circle" /><i className="c31-square" /><i className="c31-tri" /><i className="c31-bar" /><i className="c31-cross" />
          </div>
        </div>
      </section>
      <Section id="features" className="c31-feat"><div className="wrap"><Heading eyebrow="Features" title="Every module, a building block." /><FeatureGrid className="c31-fg" /></div></Section>
      <Section id="demo" className="c31-demo"><div className="wrap c31-demo-in"><Heading eyebrow="Demo" title="Build a sale." /><POSDemo /></div></Section>
    </Page>
  );
}

/* 32 — Asymmetric */
function Asymmetric() {
  return (
    <Page k="c32" mark={{ bg: "#1b1b1b", fg: "#f0ebe3", accent: "#2f6b4f" }}>
      <section className="c32-hero">
        <div className="wrap c32-grid">
          <span className="c32-vert">Pharmacy management system</span>
          <h1><span>The smarter</span><span className="c32-off"><em>way</em> to manage</span><span>your pharmacy.</span></h1>
          <div className="c32-card"><ExpiryTimeline /></div>
          <div className="c32-side"><p>{BRAND.intro}</p><CtaPair /></div>
        </div>
      </section>
      <Section id="features" className="c32-feat">
        <div className="wrap">
          <Heading eyebrow="Features" title="Nine parts, deliberately arranged." />
          <ul className="c32-zig">{FEATURES.map((f, i) => <Reveal as="li" key={f.key} style={{ "--i": i } as React.CSSProperties}><span>{String(i + 1).padStart(2, "0")}</span><h3>{f.title}</h3><p>{f.body}</p></Reveal>)}</ul>
        </div>
      </Section>
      <Section id="demo" className="c32-demo"><div className="wrap c32-demo-in"><Heading eyebrow="Demo" title="Off-centre, on point." /><DashboardDemo /></div></Section>
    </Page>
  );
}

export const SET_D: ConceptMeta[] = [
  { id: "c23", num: 23, name: "Data Story", category: "Data & product", desc: "Scrollytelling: a sticky chart redraws as four short chapters scroll past: sales, stock, expiry, decisions.", palette: ["#fffdf7", "#1a1a2e", "#ff6b35", "#ffd8c2"], type: { display: "Fraunces", body: "Inter" }, hero: "Editorial question headline, then a sticky scroll-driven chart", nav: "Light paper bar", motion: "Scroll-linked chart transitions, progress bar", bg: "#fffdf7", Component: DataStory },
  { id: "c24", num: 24, name: "Prescription Paper", category: "Pharmaceutical", desc: "The hero is a prescription pad: ℞ heading, numbered directions, a rubber stamp and a record that writes itself.", palette: ["#eef4ff", "#1e3a8a", "#ffffff", "#dc2626"], type: { display: "Instrument Serif", body: "JetBrains Mono" }, hero: "Prescription pad with directions and stamp", nav: "Clinical blue bar", motion: "Stamp thud, record writing", bg: "#eef4ff", Component: PrescriptionPaper },
  { id: "c25", num: 25, name: "Kinetic", category: "Typographic", desc: "Giant words stream across the screen in opposing rows, in acid lime on black. Pure typographic motion.", palette: ["#0a0a0a", "#d4ff3a", "#ffffff"], type: { display: "Unbounded", body: "Space Grotesk" }, hero: "Three streaming rows of oversized words", nav: "Black bar, lime CTA", motion: "Opposing marquees, scroll-skew, hover slides", bg: "#0a0a0a", Component: Kinetic },
  { id: "c26", num: 26, name: "Parallax Depth", category: "Immersive 3D", desc: "Three layers of floating capsules at different depths shift with your pointer and scroll for a deep, dimensional hero.", palette: ["#04122b", "#1d4ed8", "#38bdf8", "#fde68a"], type: { display: "Sora", body: "Inter" }, hero: "Centred copy floating in multi-layer depth", nav: "Transparent bar on deep blue", motion: "Pointer + scroll parallax across three planes", bg: "#04122b", Component: ParallaxDepth },
  { id: "c27", num: 27, name: "Capsule Split", category: "Cinematic", desc: "A red-and-white capsule splits apart as you scroll, revealing the live platform inside.", palette: ["#fff5f5", "#e11d48", "#ffffff", "#1f1f1f"], type: { display: "Bricolage Grotesque", body: "Inter" }, hero: "Bold headline, then a scroll-driven capsule reveal", nav: "White bar, red CTA", motion: "Sticky split-capsule reveal", bg: "#fff5f5", Component: CapsuleSplit },
  { id: "c28", num: 28, name: "Gradient Atmosphere", category: "Minimal", desc: "A slowly drifting mesh gradient of coral, lilac and sky; a calm oversized headline and very little else.", palette: ["#fff7f3", "#f97362", "#a78bfa", "#7dd3fc", "#3b2f63"], type: { display: "Space Grotesk", body: "Inter" }, hero: "Big light headline on a living mesh gradient", nav: "Minimal translucent bar", motion: "Slow mesh drift", bg: "#fff7f3", Component: GradientAtmosphere },
  { id: "c29", num: 29, name: "Enterprise Classic", category: "Data & product", desc: "Trustworthy corporate blue, clear value pillars and a sales-led layout aimed at multi-branch groups.", palette: ["#ffffff", "#0b3d91", "#e8f1ff", "#14b8a6"], type: { display: "Manrope", body: "Manrope" }, hero: "Copy with ticks beside a framed dashboard", nav: "White bar, Contact Sales CTA", motion: "Restrained fades", bg: "#ffffff", Component: EnterpriseClassic },
  { id: "c30", num: 30, name: "Magazine", category: "Editorial", desc: "A magazine cover and contents page: masthead, multi-column copy with drop cap, pull quote and page numbers.", palette: ["#f6f1ea", "#111111", "#ff4d2e"], type: { display: "Playfair Display", body: "Inter" }, hero: "Magazine cover with masthead and columns", nav: "Newsprint bar", motion: "Gentle column reveals", bg: "#f6f1ea", Component: Magazine },
  { id: "c31", num: 31, name: "Geometric", category: "Experimental", desc: "Bauhaus primaries: circle, square, triangle and a cross that shift with your pointer beside stacked headline type.", palette: ["#f4efe6", "#1d3fbb", "#e63b2e", "#ffcc00", "#111111"], type: { display: "Syne", body: "Inter" }, hero: "Stacked headline beside pointer-reactive shapes", nav: "Flat bar", motion: "Rotating, pointer-shifted shapes", bg: "#f4efe6", Component: Geometric },
  { id: "c32", num: 32, name: "Asymmetric", category: "Editorial", desc: "Off-grid composition: staggered headline lines, vertical caption, overlapping card and a zig-zag feature list.", palette: ["#f0ebe3", "#1b1b1b", "#2f6b4f", "#d8cfc0"], type: { display: "Fraunces", body: "Space Grotesk" }, hero: "Staggered headline with overlapping expiry card", nav: "Warm minimal bar", motion: "Offset reveals, zig-zag stagger", bg: "#f0ebe3", Component: Asymmetric },
];
