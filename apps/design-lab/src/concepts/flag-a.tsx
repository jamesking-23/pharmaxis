import { useState } from "react";
import { BRAND, CTAS, FEATURES } from "../content";
import { A, FloatingWhatsApp, Icon, Mark, Section } from "../kit";
import { Anchors, ContactSection, CtaPair, FAQSection, FeatureGrid, Heading, PricingSection, SiteFooter, SiteNav, SolutionsSection } from "../parts";
import { Reveal, usePointer } from "../runtime";
import { Barcode, CapsuleField, Molecule, ScanScene } from "../engines/canvas";
import { Blister, DashboardDemo, FeatureTabs, KineticWords, Marquee, POSDemo, ProductFacts, RxSheet, SplitCapsuleScene, SplitLetters } from "../engines/demos";
import type { ConceptMeta } from "./types";
import "./flag-a.css";

/* 01 — Monolith ------------------------------------------------------------------------- */
function Monolith() {
  return (
    <div className="site c01">
      <Anchors />
      <SiteNav mark={{ bg: "#e8e2d4", fg: "#07090c", accent: "#b89b5e" }} />
      <section className="c01-hero">
        <CapsuleField className="c01-field" palette={["#e8e2d4", "#2a3a3a", "#b89b5e", "#5d7f7a"]} count={22} speed={0.6} />
        <div className="c01-slab" aria-hidden="true"><span>PHARM</span><span>AXIS</span></div>
        <div className="wrap c01-copy">
          <p className="c01-kicker">Pharmacy operating system</p>
          <h1><SplitLetters text="Complete pharmacy control." /></h1>
          <p className="c01-lede">{BRAND.intro}</p>
          <CtaPair />
        </div>
      </section>
      <SplitCapsuleScene className="c01-split" caption={<><h2>Everything the counter, stockroom and office need.</h2><p>{BRAND.scope}</p></>}>
        <DashboardDemo />
      </SplitCapsuleScene>
      <Section id="features" className="c01-feat">
        <div className="wrap">
          <Heading eyebrow="Nine modules. One system." title="Built like infrastructure." />
          <ol className="c01-list">
            {FEATURES.map((f, i) => (
              <Reveal as="li" key={f.key} delay={i * 40}>
                <span className="c01-n">{String(i + 1).padStart(2, "0")}</span>
                <h3>{f.title}</h3>
                <p>{f.body}</p>
              </Reveal>
            ))}
          </ol>
        </div>
      </Section>
      <section className="c01-facts"><div className="wrap"><ProductFacts /></div></section>
      <span data-anchor="demo" />
      <SolutionsSection className="c01-sec" />
      <PricingSection className="c01-sec" />
      <FAQSection className="c01-sec" />
      <ContactSection className="c01-ct" title="Begin with a conversation." />
      <SiteFooter className="c01-ft" mark={{ bg: "#e8e2d4", fg: "#07090c", accent: "#b89b5e" }} />
      <FloatingWhatsApp className="c01-fwa" />
    </div>
  );
}

/* 02 — Clean Room ----------------------------------------------------------------------- */
function CleanRoom() {
  return (
    <div className="site c02">
      <Anchors />
      <SiteNav />
      <section className="c02-hero">
        <CapsuleField className="c02-field" palette={["#d8f1ef", "#9fd9d4", "#ffffff", "#087F83"]} count={14} speed={0.4} />
        <div className="wrap c02-grid">
          <div className="c02-copy">
            <p className="c02-pill"><span /> Web platform · Android app</p>
            <h1><KineticWords words={["Dispense.", "Sell.", "Restock.", "Report."]} /><br />All in one place.</h1>
            <p className="c02-lede">{BRAND.tagline} {BRAND.intro.split(" designed")[0]}.</p>
            <CtaPair secondary={CTAS.explore} secondaryHref="#features" />
          </div>
          <div className="c02-device"><div className="c02-device-bar"><i /><i /><i /><span>Point of sale</span></div><POSDemo /></div>
        </div>
      </section>
      <Section id="features" className="c02-feat">
        <div className="wrap">
          <Heading eyebrow="Platform" title="Every part of your pharmacy, connected." sub={BRAND.detail} />
          <div className="c02-bento">
            <Reveal className="c02-b c02-b-wide"><h3>Know what's on the shelf — and when it expires.</h3><p>{FEATURES[1]!.body}</p><DashboardDemo compact /></Reveal>
            <Reveal className="c02-b" delay={60}><Icon name="purchasing" size={28} /><h3>{FEATURES[2]!.title}</h3><p>{FEATURES[2]!.body}</p></Reveal>
            <Reveal className="c02-b" delay={120}><Icon name="dispensing" size={28} /><h3>{FEATURES[3]!.title}</h3><p>{FEATURES[3]!.body}</p></Reveal>
            <Reveal className="c02-b" delay={60}><Icon name="finance" size={28} /><h3>{FEATURES[4]!.title}</h3><p>{FEATURES[4]!.body}</p></Reveal>
            <Reveal className="c02-b c02-b-teal" delay={120}><Icon name="branches" size={28} /><h3>{FEATURES[6]!.title}</h3><p>{FEATURES[6]!.body}</p></Reveal>
            <Reveal className="c02-b" delay={180}><Icon name="staff" size={28} /><h3>{FEATURES[7]!.title}</h3><p>{FEATURES[7]!.body}</p></Reveal>
          </div>
        </div>
      </Section>
      <Section id="demo" className="c02-demo"><div className="wrap c02-demo-in"><Heading eyebrow="Reports" title="Decisions backed by your own numbers." sub={FEATURES[5]!.body} /><DashboardDemo /></div></Section>
      <PricingSection />
      <FAQSection />
      <ContactSection className="c02-ct" />
      <SiteFooter />
      <FloatingWhatsApp />
    </div>
  );
}

/* 03 — Apothecary ----------------------------------------------------------------------- */
function Apothecary() {
  const [open, setOpen] = useState(1);
  return (
    <div className="site c03">
      <Anchors />
      <SiteNav mark={{ bg: "#23201c", fg: "#f3efe6", accent: "#b08a4a" }} cta="Request a demo" />
      <section className="c03-hero">
        <div className="wrap c03-grid">
          <div>
            <p className="c03-issue">Est. for modern pharmacies</p>
            <h1>The orderly <em>pharmacy,</em> reimagined.</h1>
            <p className="c03-lede">{BRAND.intro}</p>
            <CtaPair />
          </div>
          <div className="c03-cabinet" role="group" aria-label="Modules cabinet">
            {FEATURES.map((f, i) => (
              <button key={f.key} type="button" className="c03-drawer" data-open={open === i ? "1" : "0"} onClick={() => setOpen(i)} aria-pressed={open === i}>
                <span className="c03-label">{f.title}</span>
                <span className="c03-knob" aria-hidden="true" />
              </button>
            ))}
            <div className="c03-card" aria-live="polite"><span className="c03-no">No. {String(open + 1).padStart(2, "0")}</span><h3>{FEATURES[open]!.title}</h3><p>{FEATURES[open]!.body}</p></div>
          </div>
        </div>
      </section>
      <Section id="features" className="c03-essay">
        <div className="wrap c03-cols">
          <Reveal><p className="c03-drop">{BRAND.scope}</p></Reveal>
          <Reveal delay={80}><p>{BRAND.detail}</p><p>{BRAND.branches}</p></Reveal>
          <Reveal delay={160} className="c03-quote"><p>“Less time managing disconnected records. More time growing the business.”</p><span>— the PharmAxis promise</span></Reveal>
        </div>
      </Section>
      <Section id="demo" className="c03-rx"><div className="wrap c03-rx-in"><Heading eyebrow="Dispensing" title="Records kept with care." sub={FEATURES[3]!.body} /><RxSheet /></div></Section>
      <SolutionsSection className="c03-sec" title="For the independent and the many-branched." />
      <PricingSection className="c03-sec" />
      <FAQSection className="c03-sec" />
      <ContactSection className="c03-ct" title="Write to us — we reply on WhatsApp." />
      <SiteFooter className="c03-ft" mark={{ bg: "#23201c", fg: "#f3efe6", accent: "#b08a4a" }} />
      <FloatingWhatsApp className="c03-fwa" />
    </div>
  );
}

/* 04 — Barcode Cinema ------------------------------------------------------------------- */
function BarcodeCinema() {
  return (
    <div className="site c04">
      <Anchors />
      <SiteNav mark={{ bg: "#000", fg: "#fff", accent: "#00ffa3" }} />
      <section className="c04-hero">
        <div className="c04-bars" aria-hidden="true">{Array.from({ length: 64 }, (_, i) => <i key={i} style={{ animationDelay: `${(i * 37) % 900}ms`, flexGrow: [1, 3, 1, 2, 1, 4, 1, 2][i % 8] }} />)}</div>
        <div className="c04-beam" aria-hidden="true" />
        <div className="wrap c04-copy">
          <p className="c04-code">6 009880 000011 · PHARMAXIS</p>
          <h1>Every product.<br />Every batch.<br /><span>Accounted for.</span></h1>
          <p className="c04-lede">{BRAND.tagline} {FEATURES[1]!.body}</p>
          <CtaPair secondary="Watch a scan" />
        </div>
      </section>
      <Marquee className="c04-mq" items={FEATURES.map((f) => <><b>●</b> {f.title}</>)} />
      <Section id="demo" className="c04-scan"><div className="wrap"><Heading eyebrow="Scan → record" title="From barcode to batch in one beam." sub="Scan a product and PharmAxis shows the batch, expiry date and stock on hand." /><ScanScene /></div></Section>
      <Section id="features" className="c04-feat"><div className="wrap"><Heading eyebrow="Modules" title="The full system behind the scan." /><FeatureTabs /></div></Section>
      <PricingSection className="c04-sec" />
      <FAQSection className="c04-sec" />
      <ContactSection className="c04-ct" title="Scan the code. Start the conversation." />
      <SiteFooter className="c04-ft" mark={{ bg: "#000", fg: "#fff", accent: "#00ffa3" }} />
      <FloatingWhatsApp className="c04-fwa" />
    </div>
  );
}

/* 05 — Molecular ------------------------------------------------------------------------ */
function Molecular() {
  return (
    <div className="site c05">
      <Anchors />
      <SiteNav mark={{ bg: "#7ce7d6", fg: "#06142a", accent: "#06142a" }} />
      <section className="c05-hero">
        <Molecule className="c05-mol" color="#7ce7d6" bond="rgba(124,231,214,0.35)" atoms={60} />
        <div className="wrap c05-copy">
          <p className="c05-k">Structure for your pharmacy</p>
          <h1>Every part of the pharmacy, bonded into one system.</h1>
          <p className="c05-lede">{BRAND.scope}</p>
          <CtaPair />
        </div>
      </section>
      <Section id="features" className="c05-feat">
        <div className="wrap">
          <Heading eyebrow="The compound" title="Nine elements. One stable platform." />
          <div className="c05-table">
            {FEATURES.map((f, i) => (
              <Reveal key={f.key} className="c05-el" delay={i * 50}>
                <span className="c05-num">{i + 1}</span>
                <span className="c05-sym">{["Ps", "In", "Pu", "Rx", "Fi", "Bi", "Mb", "Sa", "Wa"][i]}</span>
                <h3>{f.title}</h3>
                <p>{f.short}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </Section>
      <Section id="demo" className="c05-demo"><div className="wrap c05-demo-in"><DashboardDemo /><Heading eyebrow="Observe" title="Watch the reaction in real time." sub={FEATURES[5]!.body} /></div></Section>
      <section className="c05-facts"><div className="wrap"><ProductFacts /></div></section>
      <SolutionsSection className="c05-sec" />
      <FAQSection className="c05-sec" />
      <ContactSection className="c05-ct" />
      <SiteFooter className="c05-ft" mark={{ bg: "#7ce7d6", fg: "#06142a", accent: "#06142a" }} />
      <FloatingWhatsApp className="c05-fwa" />
    </div>
  );
}

/* 06 — Blister -------------------------------------------------------------------------- */
function BlisterConcept() {
  const [ref, p] = usePointer<HTMLDivElement>();
  return (
    <div className="site c06">
      <Anchors />
      <SiteNav mark={{ bg: "#ff5a45", fg: "#fff", accent: "#ffe3dc" }} />
      <section className="c06-hero" ref={ref}>
        <div className="wrap c06-grid">
          <div>
            <h1>Pharmacy<br />management,<br /><span className="c06-cap" style={{ transform: `rotate(${-4 + p.x * 4}deg)` }}>beautifully</span> <span className="c06-tab">simple.</span></h1>
            <p className="c06-lede">{BRAND.intro}</p>
            <CtaPair />
          </div>
          <Blister className="c06-bl" />
        </div>
      </section>
      <Section id="features" className="c06-feat"><div className="wrap"><Heading eyebrow="What's in the pack" title="One dose of everything you need." /><FeatureGrid className="c06-fg" /></div></Section>
      <Section id="demo" className="c06-demo"><div className="wrap"><Heading eyebrow="Try the counter" title="Ring up a sale. Right here." sub="Tap products, pick MTN MoMo, Airtel Money or cash, and complete the sale." /><POSDemo /></div></Section>
      <PricingSection className="c06-sec" />
      <FAQSection className="c06-sec" />
      <ContactSection className="c06-ct" title="Say hello on WhatsApp." />
      <SiteFooter className="c06-ft" mark={{ bg: "#ff5a45", fg: "#fff", accent: "#ffe3dc" }} />
      <FloatingWhatsApp className="c06-fwa" />
    </div>
  );
}

export const FLAG_A: ConceptMeta[] = [
  { id: "c01", num: 1, name: "Monolith", category: "Cinematic", desc: "A towering architectural wordmark, drifting capsules and a capsule that splits open on scroll to reveal the live platform.", palette: ["#07090c", "#e8e2d4", "#b89b5e", "#5d7f7a"], type: { display: "Unbounded", body: "Inter" }, hero: "Monumental vertical wordmark over a 3D capsule field", nav: "Translucent sticky bar", motion: "Letter-by-letter entrance, pointer parallax, scroll-split capsule", bg: "#07090c", Component: Monolith },
  { id: "c02", num: 2, name: "Clean Room", category: "Bright healthcare", desc: "Clinical clarity in white and pharmacy teal, with a working point-of-sale in the hero and a bento of live modules.", palette: ["#ffffff", "#087f83", "#d8f1ef", "#142c43"], type: { display: "Manrope", body: "Manrope" }, hero: "Split: kinetic verbs + interactive POS device", nav: "White sticky bar", motion: "Rotating verbs, soft floating pills, staggered bento", bg: "#ffffff", Component: CleanRoom },
  { id: "c03", num: 3, name: "Apothecary", category: "Editorial", desc: "A modern apothecary cabinet: nine labelled drawers open to reveal each module, set in elegant cream-and-charcoal editorial type.", palette: ["#f3efe6", "#23201c", "#b08a4a", "#6b5d4f"], type: { display: "Fraunces", body: "Inter" }, hero: "Serif headline beside an interactive drawer cabinet", nav: "Hairline editorial bar", motion: "Drawers slide, prescription writes itself", bg: "#f3efe6", Component: Apothecary },
  { id: "c04", num: 4, name: "Barcode Cinema", category: "Pharmaceutical", desc: "A full-screen barcode breathes while a scanning beam sweeps; scans resolve into real batch, expiry and stock records.", palette: ["#000000", "#00ffa3", "#ffffff", "#1a1a1a"], type: { display: "Syne", body: "JetBrains Mono" }, hero: "Animated barcode wall with sweeping beam", nav: "Black bar, mono links", motion: "Breathing bars, beam sweep, scan-to-record loop", bg: "#000000", Component: BarcodeCinema },
  { id: "c05", num: 5, name: "Molecular", category: "Immersive 3D", desc: "A rotating molecular structure steered by your pointer; modules become elements in a periodic table of the pharmacy.", palette: ["#06142a", "#7ce7d6", "#123a5a", "#e9f7ff"], type: { display: "Sora", body: "Sora" }, hero: "Centered headline over a 3D molecule", nav: "Floating dark bar", motion: "3D rotation, element-card stagger", bg: "#06142a", Component: Molecular },
  { id: "c06", num: 6, name: "Blister", category: "Pharmaceutical", desc: "Vibrant coral and mint; a blister pack whose pills pop out to reveal each feature, and a counter you can ring up yourself.", palette: ["#fff6f2", "#ff5a45", "#1db9a0", "#1c1c28"], type: { display: "Bricolage Grotesque", body: "Plus Jakarta Sans" }, hero: "Playful headline with capsule highlights + interactive blister", nav: "Rounded floating bar", motion: "Spring pill pops, pointer-tilted capsule word", bg: "#fff6f2", Component: BlisterConcept },
];

