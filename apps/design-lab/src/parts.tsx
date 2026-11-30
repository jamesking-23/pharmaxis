import type { ReactNode } from "react";
import { BRAND, CONTACTS, CTAS, FEATURES, NAV, SIGN_IN_HREF, SOLUTIONS, waLink } from "./content";
import { A, Burger, FAQList, Icon, Mark, NavLinks, Plans, Section, WhatsAppList, useMenu, year } from "./kit";

/**
 * Structural building blocks shared by concepts. They emit stable class names
 * (nav, fg, sol, prc, faq, ct, ft …) that every concept styles in its own CSS, scoped
 * under its root class — so the same structure can look completely different.
 */

type MarkProps = Parameters<typeof Mark>[0];

export function SiteNav({ mark, children, cta = CTAS.primary, signIn = true, className = "" }: { mark?: MarkProps; children?: ReactNode; cta?: string; signIn?: boolean; className?: string }) {
  const m = useMenu();
  return (
    <header className={`nav ${className}`} data-open={m.open ? "1" : "0"}>
      <div className="nav-in">
        <A href="#top" className="nav-brand" aria-label="PharmAxis home"><Mark size={28} {...mark} /><span>PharmAxis</span></A>
        <NavLinks className="nav-links" linkClass="nav-link" />
        <div className="nav-actions">
          {children}
          {signIn && <A href={SIGN_IN_HREF} className="nav-signin">{CTAS.signIn}</A>}
          <A href="#contact" className="nav-cta">{cta}</A>
          <Burger open={m.open} onClick={m.toggle} className="nav-burger" />
        </div>
      </div>
      {m.open && (
        <div className="nav-sheet">
          <NavLinks className="nav-sheet-links" linkClass="nav-sheet-link" onNavigate={m.close} />
          <div className="nav-sheet-cta">
            <A href={SIGN_IN_HREF} className="nav-signin" onClick={m.close}>{CTAS.signIn}</A>
            <A href="#contact" className="nav-cta" onClick={m.close}>{cta}</A>
          </div>
        </div>
      )}
    </header>
  );
}

export function CtaPair({ primary = CTAS.primary, secondary = CTAS.demo, className = "", secondaryHref = "#demo" }: { primary?: string; secondary?: string; className?: string; secondaryHref?: string }) {
  return (
    <div className={`ctas ${className}`}>
      <A href="#contact" className="btn btn-primary">{primary}<Icon name="arrow" size={18} /></A>
      <A href={secondaryHref} className="btn btn-ghost">{secondary}</A>
    </div>
  );
}

export function FeatureGrid({ className = "", limit, numbered }: { className?: string; limit?: number; numbered?: boolean }) {
  return (
    <ul className={`fg ${className}`}>
      {FEATURES.slice(0, limit).map((f, i) => (
        <li key={f.key} className="fg-item">
          <span className="fg-icon">{numbered ? String(i + 1).padStart(2, "0") : <Icon name={f.key} />}</span>
          <h3 className="fg-title">{f.title}</h3>
          <p className="fg-body">{f.body}</p>
        </li>
      ))}
    </ul>
  );
}

export function Heading({ eyebrow, title, sub, className = "" }: { eyebrow?: ReactNode; title: ReactNode; sub?: ReactNode; className?: string }) {
  return (
    <div className={`hd ${className}`}>
      {eyebrow && <p className="hd-eyebrow">{eyebrow}</p>}
      <h2 className="hd-title">{title}</h2>
      {sub && <p className="hd-sub">{sub}</p>}
    </div>
  );
}

export function SolutionsSection({ className = "", title = "Built for how pharmacies actually run" }: { className?: string; title?: ReactNode }) {
  return (
    <Section id="solutions" className={`sol ${className}`}>
      <span data-anchor="about" />
      <div className="wrap">
        <Heading eyebrow="Solutions" title={title} sub={BRAND.branches} />
        <div className="sol-grid">
          {SOLUTIONS.map((s) => <article key={s.title} className="sol-card"><h3>{s.title}</h3><p>{s.body}</p></article>)}
        </div>
      </div>
    </Section>
  );
}

export function PricingSection({ className = "", title = "Plans that grow with your pharmacy" }: { className?: string; title?: ReactNode }) {
  return (
    <Section id="pricing" className={`prc ${className}`}>
      <div className="wrap">
        <Heading eyebrow="Pricing" title={title} sub="Tell us about your pharmacy and we will recommend the right plan. Prices are shared on request." />
        <Plans className="prc-grid" cardClass="prc-card" />
      </div>
    </Section>
  );
}

export function FAQSection({ className = "", title = "Questions pharmacy owners ask" }: { className?: string; title?: ReactNode }) {
  return (
    <Section id="faq" className={`faq ${className}`}>
      <div className="wrap">
        <Heading eyebrow="FAQ" title={title} />
        <FAQList className="faq-list" itemClass="faq-item" />
      </div>
    </Section>
  );
}

export function ContactSection({ className = "", title = "Talk to the PharmAxis team", children }: { className?: string; title?: ReactNode; children?: ReactNode }) {
  return (
    <Section id="contact" className={`ct ${className}`}>
      <div className="wrap ct-in">
        <div className="ct-copy">
          <p className="hd-eyebrow">Contact sales</p>
          <h2 className="hd-title">{title}</h2>
          <p className="hd-sub">Ask a question, request a demo or get a recommendation for your pharmacy. Choose either WhatsApp contact.</p>
          {children}
        </div>
        <div className="ct-options" data-anchor="signin">
          {CONTACTS.map((c) => (
            <A key={c.id} href={waLink(c.number)} className="ct-option" aria-label={`${c.label} ${c.display}, opens WhatsApp`}>
              <span className="ct-ic"><Icon name="wa" size={22} /></span>
              <span className="ct-txt"><b>{c.label}</b><span>{c.display}</span></span>
              <Icon name="arrow" size={18} className="ct-arrow" />
            </A>
          ))}
          <A href={SIGN_IN_HREF} className="ct-signin">Already a customer? {CTAS.signIn}</A>
        </div>
      </div>
    </Section>
  );
}

export function SiteFooter({ className = "", mark }: { className?: string; mark?: MarkProps }) {
  return (
    <footer className={`ft ${className}`}>
      <div className="wrap ft-in">
        <div className="ft-brand">
          <span className="ft-logo"><Mark size={26} {...mark} /> PharmAxis</span>
          <p>{BRAND.closing}</p>
        </div>
        <div className="ft-col">
          <p className="ft-h">Product</p>
          {NAV.slice(0, 4).map((n) => <A key={n.href} href={n.href}>{n.label}</A>)}
        </div>
        <div className="ft-col">
          <p className="ft-h">Company</p>
          <A href="#about">About</A>
          <A href="#faq">FAQ</A>
          <A href="#contact">{CTAS.sales}</A>
          <A href={SIGN_IN_HREF}>{CTAS.signIn}</A>
        </div>
        <div className="ft-col">
          <p className="ft-h">WhatsApp</p>
          <WhatsAppList className="ft-wa" itemClass="ft-wa-item" compact />
        </div>
      </div>
      <div className="wrap ft-base"><span>© {year} PharmAxis</span><span>Web platform · Android app</span></div>
    </footer>
  );
}

/** Anchors referenced by nav/CTA links that some concepts do not render as full sections. */
export function Anchors() {
  return <span data-anchor="top" />;
}
