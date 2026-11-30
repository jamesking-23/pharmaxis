import { BRAND, CTAS, FEATURES } from "../content";
import { FloatingWhatsApp, Section } from "../kit";
import { Anchors, ContactSection, CtaPair, FAQSection, Heading, PricingSection, SiteFooter, SiteNav, SolutionsSection } from "../parts";
import { Reveal } from "../runtime";
import { ScanScene } from "../engines/canvas";
import { DashboardDemo } from "../engines/demos";
import { HoloCard } from "../engines/holo";
import type { ConceptMeta } from "./types";
import "./c08.css";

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
export function EmeraldGold() {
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


export const C08: ConceptMeta = { id: "c08", num: 8, name: "Emerald & Gold", category: "Luxury", desc: "Deep emerald and engraved gold: a line-drawn capsule inside a watch-face ring, roman-numeral feature index and a shimmering headline.", palette: ["#0b2e24", "#12402f", "#c9a85c", "#f3e7c9"], type: { display: "Cormorant Garamond", body: "Manrope" }, hero: "Centered serif inside a gilded frame with line-art capsule", nav: "Quiet transparent bar, gold CTA", motion: "Slow line drawing, gold shimmer, rotating dial", bg: "#0b2e24", Component: EmeraldGold };
