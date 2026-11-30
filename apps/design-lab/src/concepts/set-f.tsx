import { useEffect, useRef, useState } from "react";
import { BRAND, CONTACTS, CTAS, DEMO_PRODUCTS, FEATURES } from "../content";
import { Icon, Mark, Section } from "../kit";
import { CtaPair, FeatureGrid, Heading } from "../parts";
import { Reveal, useMotion, usePointer, useStage } from "../runtime";
import { CapsuleField, ParticleFlow } from "../engines/canvas";
import { BranchNetwork, DashboardDemo, ExpiryTimeline, KineticWords, POSDemo } from "../engines/demos";
import { useTicker } from "./flag-b";
import { Page } from "./shared";
import type { ConceptMeta } from "./types";
import "./set-f.css";

/* 43 — Sunrise Health: the opening checklist ticks itself */
const OPENING = ["Check low-stock alerts", "Review batches expiring soon", "Open the till", "Confirm staff access for today", "Ready for the first customer"];
function SunriseHealth() {
  const tick = useTicker(1100);
  const motion = useMotion();
  const done = motion ? tick % (OPENING.length + 3) : OPENING.length;
  return (
    <Page k="c43" mark={{ bg: "#ff8a3d", fg: "#fff", accent: "#fff4e6" }}>
      <section className="c43-hero">
        <div className="wrap c43-grid">
          <div className="c43-copy">
            <p className="c43-kicker">Good morning</p>
            <h1>Start every day with the pharmacy in order.</h1>
            <p className="c43-lede">{BRAND.intro}</p>
            <CtaPair />
          </div>
          <div className="c43-card" aria-label="Sample opening checklist">
            <div className="c43-sun" aria-hidden="true" />
            <h3>Opening checklist</h3>
            <ul>{OPENING.map((t, i) => <li key={t} data-done={i < done ? "1" : "0"}><span><Icon name="check" size={14} /></span>{t}</li>)}</ul>
            <div className="c43-bar"><i style={{ width: `${(Math.min(done, OPENING.length) / OPENING.length) * 100}%` }} /></div>
            <small>Sample checklist</small>
          </div>
        </div>
      </section>
      <Section id="features" className="c43-feat"><div className="wrap"><Heading eyebrow="Features" title="Everything you check, in one place." sub={BRAND.scope} /><FeatureGrid className="c43-fg" /></div></Section>
      <Section id="demo" className="c43-demo"><div className="wrap c43-demo-in"><Heading eyebrow="Demo" title="Serve the first customer." /><POSDemo /></div></Section>
    </Page>
  );
}

/* 44 — Terminal: click commands to print sample output */
const CMDS: { cmd: string; out: () => string[] }[] = [
  { cmd: "pharmaxis stock --low", out: () => ["SKU      PRODUCT                 ON HAND", ...DEMO_PRODUCTS.filter((p) => p.stock < 100).map((p) => `${p.sku.padEnd(8)} ${p.name.padEnd(23)} ${p.stock}`)] },
  { cmd: "pharmaxis expiry --next 3", out: () => ["BATCH    PRODUCT                 EXPIRES", ...[...DEMO_PRODUCTS].sort((a, b) => a.expiry.localeCompare(b.expiry)).slice(0, 3).map((p) => `${p.batch.padEnd(8)} ${p.name.padEnd(23)} ${p.expiry}`)] },
  { cmd: "pharmaxis modules", out: () => FEATURES.map((f, i) => `[${i + 1}] ${f.title}`) },
  { cmd: "pharmaxis contact", out: () => ["Contact sales on WhatsApp:", ...CONTACTS.map((c) => `  ${c.label}: ${c.display}`)] },
];
function Terminal() {
  const [lines, setLines] = useState<string[]>(["PharmAxis pharmacy management system", "Sample data. Choose a command below.", ""]);
  const [typing, setTyping] = useState<string | null>(null);
  const motion = useMotion();
  const box = useRef<HTMLDivElement>(null);
  const run = (c: (typeof CMDS)[number]) => {
    if (typing) return;
    if (!motion) { setLines((l) => [...l, `$ ${c.cmd}`, ...c.out(), ""]); return; }
    let i = 0;
    setTyping("");
    const t = setInterval(() => {
      i++;
      setTyping(c.cmd.slice(0, i));
      if (i >= c.cmd.length) { clearInterval(t); setTyping(null); setLines((l) => [...l, `$ ${c.cmd}`, ...c.out(), ""]); }
    }, 35);
  };
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [lines, typing]);
  return (
    <Page k="c44" mark={{ bg: "#0f0", fg: "#000", accent: "#000" }}>
      <section className="c44-hero">
        <div className="wrap c44-grid">
          <div className="c44-copy">
            <h1><span>&gt;</span> pharmacy<br />management,<br />no clutter_</h1>
            <p className="c44-lede">{BRAND.intro}</p>
            <CtaPair />
          </div>
          <div className="c44-term">
            <div className="c44-bar"><i /><i /><i /><span>pharmaxis — sample</span></div>
            <div className="c44-out" ref={box} aria-live="polite">
              {lines.map((l, i) => <pre key={i} data-cmd={l.startsWith("$") ? "1" : "0"}>{l || " "}</pre>)}
              <pre data-cmd="1">$ {typing ?? ""}<b className="c44-caret">█</b></pre>
            </div>
            <div className="c44-cmds">{CMDS.map((c) => <button key={c.cmd} type="button" onClick={() => run(c)} disabled={typing !== null}>{c.cmd}</button>)}</div>
          </div>
        </div>
      </section>
      <Section id="features" className="c44-feat"><div className="wrap"><Heading eyebrow="// features" title="man pharmaxis" sub={BRAND.scope} /><FeatureGrid className="c44-fg" numbered /></div></Section>
      <Section id="demo" className="c44-demo"><div className="wrap c44-demo-in"><Heading eyebrow="// demo" title="Run a sale." /><POSDemo /></div></Section>
    </Page>
  );
}

/* 45 — Luxury Minimal */
function LuxuryMinimal() {
  return (
    <Page k="c45" mark={{ bg: "#111", fg: "#f7f3ec", accent: "#a88b5a" }} navCta={CTAS.sales}>
      <section className="c45-hero">
        <div className="wrap c45-copy">
          <p className="c45-kicker">PharmAxis</p>
          <h1>Complete control,<br /><em>without the noise.</em></h1>
          <span className="c45-rule" aria-hidden="true" />
          <p className="c45-lede">{BRAND.intro}</p>
          <CtaPair primary={CTAS.sales} secondary={CTAS.explore} secondaryHref="#features" />
        </div>
      </section>
      <Section id="features" className="c45-feat">
        <div className="wrap">
          <Heading eyebrow="Features" title="Nine essentials." />
          <dl className="c45-list">{FEATURES.map((f) => <Reveal key={f.key}><dt>{f.title}</dt><dd>{f.body}</dd></Reveal>)}</dl>
        </div>
      </Section>
      <Section id="demo" className="c45-demo"><div className="wrap c45-demo-in"><Heading eyebrow="Demo" title="Quiet clarity." /><DashboardDemo /></div></Section>
    </Page>
  );
}

/* 46 — Particle Stream */
function ParticleStream() {
  return (
    <Page k="c46" mark={{ bg: "#22d3ee", fg: "#020617", accent: "#020617" }}>
      <section className="c46-hero">
        <ParticleFlow className="c46-flow" color="#67e8f9" count={180} direction="right" />
        <div className="wrap c46-copy">
          <h1>Every transaction,<br />flowing into <span>one platform.</span></h1>
          <p className="c46-lede">{BRAND.scope}</p>
          <CtaPair secondary={CTAS.explore} secondaryHref="#features" />
        </div>
      </section>
      <Section id="features" className="c46-feat"><div className="wrap"><Heading eyebrow="Features" title="Streams that become insight." sub={BRAND.detail} /><FeatureGrid className="c46-fg" /></div></Section>
      <Section id="demo" className="c46-demo"><div className="wrap c46-demo-in"><Heading eyebrow="Demo" title="Watch it add up." /><DashboardDemo /></div></Section>
    </Page>
  );
}

/* 47 — Medicine Cabinet: doors that open */
function MedicineCabinet() {
  const [open, setOpen] = useState(false);
  const motion = useMotion();
  const { still } = useStage();
  useEffect(() => { if (motion) { const t = setTimeout(() => setOpen(true), 900); return () => clearTimeout(t); } if (still) setOpen(true); }, [motion, still]);
  return (
    <Page k="c47" mark={{ bg: "#0f766e", fg: "#fff", accent: "#ccfbf1" }}>
      <section className="c47-hero">
        <div className="wrap c47-grid">
          <div className="c47-copy">
            <h1>Open the cabinet. Everything's where it should be.</h1>
            <p className="c47-lede">{BRAND.intro}</p>
            <CtaPair />
          </div>
          <div className="c47-cab" data-open={open ? "1" : "0"}>
            <div className="c47-inside">
              {FEATURES.map((f) => <div key={f.key} className="c47-item"><Icon name={f.key} size={20} /><span>{f.title}</span></div>)}
            </div>
            <button type="button" className="c47-door c47-dl" onClick={() => setOpen((o) => !o)} aria-label={open ? "Close cabinet" : "Open cabinet"}><span className="c47-mirror" /><i /></button>
            <button type="button" className="c47-door c47-dr" onClick={() => setOpen((o) => !o)} aria-label={open ? "Close cabinet" : "Open cabinet"}><span className="c47-mirror" /><i /></button>
          </div>
        </div>
      </section>
      <Section id="features" className="c47-feat"><div className="wrap"><Heading eyebrow="Features" title="A place for everything." sub={BRAND.scope} /><FeatureGrid className="c47-fg" /></div></Section>
      <Section id="demo" className="c47-demo"><div className="wrap c47-demo-in"><Heading eyebrow="Demo" title="Take something off the shelf." /><POSDemo /></div></Section>
    </Page>
  );
}

/* 48 — Pill Typography */
const PILLS = ["#ff4f79", "#ffb627", "#2ec4b6", "#3a86ff", "#8338ec"];
function PillTypography() {
  const [on, setOn] = useState<string[]>([FEATURES[0]!.key]);
  return (
    <Page k="c48" mark={{ bg: "#111", fg: "#fff", accent: "#ff4f79" }}>
      <section className="c48-hero">
        <div className="wrap">
          <h1 className="c48-h1">
            {["One", "platform.", "Complete", "pharmacy", "control."].map((w, i) => <span key={w} className="c48-pill" style={{ "--c": PILLS[i], animationDelay: `${i * 0.12}s` } as React.CSSProperties}>{w}</span>)}
          </h1>
          <div className="c48-under"><p>{BRAND.intro}</p><CtaPair /></div>
        </div>
      </section>
      <Section id="features" className="c48-feat">
        <div className="wrap">
          <Heading eyebrow="Features" title="Pick your prescription." sub="Tap a module to read what it does." />
          <div className="c48-picker">{FEATURES.map((f, i) => <button key={f.key} type="button" aria-pressed={on.includes(f.key)} onClick={() => setOn((s) => (s.includes(f.key) ? s.filter((x) => x !== f.key) : [...s, f.key]))} style={{ "--c": PILLS[i % PILLS.length] } as React.CSSProperties}>{f.title}</button>)}</div>
          <div className="c48-read">{FEATURES.filter((f) => on.includes(f.key)).map((f) => <div key={f.key}><b>{f.title}</b><p>{f.body}</p></div>)}</div>
        </div>
      </Section>
      <Section id="demo" className="c48-demo"><div className="wrap c48-demo-in"><Heading eyebrow="Demo" title="Fill a sample order." /><POSDemo /></div></Section>
    </Page>
  );
}

/* 49 — Map Room */
function MapRoom() {
  return (
    <Page k="c49" mark={{ bg: "#d9f99d", fg: "#0f1a14", accent: "#0f1a14" }}>
      <section className="c49-hero">
        <div className="wrap c49-grid">
          <div className="c49-copy">
            <p className="c49-coord">Multi-branch management</p>
            <h1>Every branch on one map.</h1>
            <p className="c49-lede">{BRAND.branches}</p>
            <CtaPair />
          </div>
          <div className="c49-map"><span className="c49-compass" aria-hidden="true">N</span><BranchNetwork /><p className="c49-legend">Illustrative branch network</p></div>
        </div>
      </section>
      <Section id="features" className="c49-feat"><div className="wrap"><Heading eyebrow="Features" title="Coordinates for the whole business." sub={BRAND.scope} /><FeatureGrid className="c49-fg" /></div></Section>
      <Section id="demo" className="c49-demo"><div className="wrap c49-demo-in"><Heading eyebrow="Demo" title="Compare branch performance." /><DashboardDemo /></div></Section>
    </Page>
  );
}

/* 50 — Spectrum: pointer-reactive bars, one per module */
const SPEC = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6", "#0ea5e9", "#6366f1", "#a855f7", "#ec4899"];
function Spectrum() {
  const [ref, pt] = usePointer<HTMLDivElement>();
  const tick = useTicker(120);
  const motion = useMotion();
  return (
    <Page k="c50" mark={{ bg: "#fff", fg: "#09090b", accent: "#a855f7" }}>
      <section className="c50-hero">
        <div className="wrap c50-copy">
          <h1>The full spectrum of pharmacy management.</h1>
          <p className="c50-lede">{BRAND.intro}</p>
          <CtaPair />
        </div>
        <div className="wrap">
          <div className="c50-eq" ref={ref}>
            {FEATURES.map((f, i) => {
              const pos = (i / (FEATURES.length - 1)) * 2 - 1;
              const near = 1 - Math.min(1, Math.abs(pos - pt.x) * 1.1);
              const wave = motion ? (Math.sin(tick / 3 + i * 0.8) + 1) / 2 : 0.6;
              const h = 30 + near * 50 + wave * 20;
              return <div key={f.key} className="c50-bar" style={{ "--c": SPEC[i], height: `${h}%` } as React.CSSProperties}><Icon name={f.key} size={18} /><span>{f.title}</span></div>;
            })}
          </div>
        </div>
      </section>
      <Section id="features" className="c50-feat"><div className="wrap"><Heading eyebrow="Features" title="Nine colours. One picture." sub={BRAND.scope} /><FeatureGrid className="c50-fg" /></div></Section>
      <Section id="demo" className="c50-demo"><div className="wrap c50-demo-in"><Heading eyebrow="Demo" title="See the numbers." /><DashboardDemo /></div></Section>
    </Page>
  );
}

/* 51 — Zen */
function Zen() {
  return (
    <Page k="c51" mark={{ bg: "#3d3a33", fg: "#ece6da", accent: "#9c8f74" }}>
      <section className="c51-hero">
        <div className="wrap c51-copy">
          <svg className="c51-enso" viewBox="0 0 200 200" aria-hidden="true"><path d="M100 22 A78 78 0 1 1 54 37" /></svg>
          <h1>Less managing.<br />More pharmacy.</h1>
          <p className="c51-lede">{BRAND.value}</p>
          <CtaPair />
        </div>
      </section>
      <Section id="features" className="c51-feat">
        <div className="wrap">
          <Heading eyebrow="Features" title="Nine things, done well." />
          <ul className="c51-list">{FEATURES.map((f) => <Reveal as="li" key={f.key}><h3>{f.title}</h3><p>{f.short}</p></Reveal>)}</ul>
        </div>
      </Section>
      <Section id="demo" className="c51-demo"><div className="wrap c51-demo-in"><Heading eyebrow="Demo" title="See what expires first." sub="Stock tracked by batch keeps expiry calm and visible." /><ExpiryTimeline /></div></Section>
    </Page>
  );
}

/* 52 — Wonder */
function Wonder() {
  return (
    <Page k="c52" mark={{ bg: "#fff", fg: "#05010f", accent: "#7c3aed" }}>
      <section className="c52-hero">
        <div className="c52-aurora" aria-hidden="true"><i /><i /><i /></div>
        <CapsuleField className="c52-field" palette={["#f5f3ff", "#c4b5fd", "#67e8f9", "#fbcfe8"]} count={16} speed={0.4} />
        <div className="wrap c52-copy">
          <p className="c52-kicker"><Mark size={22} bg="#fff" fg="#05010f" accent="#7c3aed" /> PharmAxis</p>
          <h1>Pharmacy management, <span className="c52-kw"><KineticWords words={["reimagined.", "simplified.", "connected.", "in control."]} /></span></h1>
          <p className="c52-lede">{BRAND.intro}</p>
          <CtaPair secondary={CTAS.explore} secondaryHref="#features" />
        </div>
      </section>
      <Section id="features" className="c52-feat"><div className="wrap"><Heading eyebrow="Features" title="A little wonder in every module." sub={BRAND.scope} /><FeatureGrid className="c52-fg" /></div></Section>
      <Section id="demo" className="c52-demo"><div className="wrap c52-demo-in"><Heading eyebrow="Demo" title="Try it for yourself." /><POSDemo /></div></Section>
    </Page>
  );
}

export const SET_F: ConceptMeta[] = [
  { id: "c43", num: 43, name: "Sunrise Health", category: "Bright healthcare", desc: "Warm peach and morning orange; an opening-checklist card ticks itself off as the pharmacy gets ready for the day.", palette: ["#fff4e6", "#ff8a3d", "#18a058", "#2b2118"], type: { display: "Plus Jakarta Sans", body: "Plus Jakarta Sans" }, hero: "Copy beside a self-completing opening checklist", nav: "Warm white bar", motion: "Checklist ticks, progress fill, glowing sun", bg: "#fff4e6", Component: SunriseHealth },
  { id: "c44", num: 44, name: "Terminal", category: "Experimental", desc: "Green-on-black command line: click a command and it types itself, printing sample stock, expiry and module output.", palette: ["#000000", "#00ff66", "#0a1f0f", "#e5ffe9"], type: { display: "JetBrains Mono", body: "JetBrains Mono" }, hero: "Prompt-style headline beside an interactive terminal", nav: "Mono black bar", motion: "Typed commands, blinking caret", bg: "#000000", Component: Terminal },
  { id: "c45", num: 45, name: "Luxury Minimal", category: "Luxury", desc: "Ivory, black and one thin gold rule. Vast whitespace, a refined serif and nothing that doesn't need to be there.", palette: ["#f7f3ec", "#111111", "#a88b5a"], type: { display: "Cormorant Garamond", body: "Inter" }, hero: "Centred serif with a single gold rule", nav: "Hairline ivory bar", motion: "Slow fades, rule draws in", bg: "#f7f3ec", Component: LuxuryMinimal },
  { id: "c46", num: 46, name: "Particle Stream", category: "Immersive 3D", desc: "Thousands of cyan particles stream across deep navy, a living picture of transactions flowing into one platform.", palette: ["#020617", "#0e7490", "#22d3ee", "#e0f2fe"], type: { display: "Outfit", body: "Inter" }, hero: "Headline over a full-bleed particle stream", nav: "Transparent bar on navy", motion: "Continuous particle flow", bg: "#020617", Component: ParticleStream },
  { id: "c47", num: 47, name: "Medicine Cabinet", category: "Pharmaceutical", desc: "A mirrored medicine cabinet whose doors swing open to reveal every module neatly shelved inside.", palette: ["#f1f5f4", "#0f766e", "#ffffff", "#cbd5e1"], type: { display: "Manrope", body: "Manrope" }, hero: "Copy beside a cabinet with opening doors", nav: "White enamel bar", motion: "3D door swing, shelf reveal", bg: "#f1f5f4", Component: MedicineCabinet },
  { id: "c48", num: 48, name: "Pill Typography", category: "Typographic", desc: "Every word of the headline sits in its own coloured capsule; modules become pills you tap to read.", palette: ["#fffaf3", "#ff4f79", "#ffb627", "#2ec4b6", "#3a86ff"], type: { display: "Archivo Black", body: "Inter" }, hero: "Headline words set inside colourful capsules", nav: "Simple dark-on-cream bar", motion: "Pills drop in with spring, toggle states", bg: "#fffaf3", Component: PillTypography },
  { id: "c49", num: 49, name: "Map Room", category: "Data & product", desc: "A cartographer's table for multi-branch owners: compass, grid and a branch network with travelling pulses.", palette: ["#0f1a14", "#1c2b22", "#d9f99d", "#86efac"], type: { display: "IBM Plex Mono", body: "Inter" }, hero: "Copy beside a gridded branch map", nav: "Dark green bar", motion: "Network pulses, grid shimmer", bg: "#0f1a14", Component: MapRoom },
  { id: "c50", num: 50, name: "Spectrum", category: "Experimental", desc: "Nine rainbow bars, one per module, rise like an equaliser and follow your pointer across the screen.", palette: ["#ffffff", "#ef4444", "#22c55e", "#0ea5e9", "#a855f7"], type: { display: "Inter", body: "Inter" }, hero: "Headline above a pointer-reactive equaliser", nav: "Clean white bar", motion: "Wave + pointer-driven bar heights", bg: "#ffffff", Component: Spectrum },
  { id: "c51", num: 51, name: "Zen", category: "Minimal", desc: "Stone and sand, an ensō brush circle drawing itself, very few words and plenty of breathing room.", palette: ["#ece6da", "#3d3a33", "#9c8f74", "#d8cfbd"], type: { display: "Instrument Serif", body: "Inter" }, hero: "Ensō circle around a two-line headline", nav: "Quiet sand bar", motion: "Brush stroke draw, breathing", bg: "#ece6da", Component: Zen },
  { id: "c52", num: 52, name: "Wonder", category: "Cinematic", desc: "A shifting aurora, floating capsules and a headline whose last word keeps transforming. The showpiece.", palette: ["#05010f", "#7c3aed", "#22d3ee", "#f472b6", "#f5f3ff"], type: { display: "Syne", body: "Inter" }, hero: "Aurora sky, capsule field, rotating final word", nav: "Transparent bar on aurora", motion: "Aurora drift, capsule parallax, word morph", bg: "#05010f", Component: Wonder },
];
