import { useState, type ReactNode } from "react";
import { CONTACTS, CTAS, FAQ, NAV, PLANS, waLink, type FeatureKey } from "./content";
import { Overlay, useAnchorNav } from "./runtime";

/** Link that scrolls within the stage for "#anchor" hrefs and opens external URLs in a new tab. */
export function A({ href, className, children, onClick, ...rest }: { href: string; className?: string; children: ReactNode; onClick?: () => void } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "onClick">) {
  const nav = useAnchorNav();
  const external = href.startsWith("http");
  return (
    <a
      href={href}
      className={className}
      onClick={(e) => { nav(e, href); onClick?.(); }}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      {...rest}
    >
      {children}
    </a>
  );
}

export const Section = ({ id, className, children, style }: { id?: string; className?: string; children: ReactNode; style?: React.CSSProperties }) => (
  <section data-anchor={id} className={className} style={style}>{children}</section>
);

/** The PharmAxis mark (P with an ℞-style cross). Colours come from props or currentColor. */
export function Mark({ size = 28, bg = "#087F83", fg = "#fff", accent = "#EAF3F4", className }: { size?: number; bg?: string; fg?: string; accent?: string; className?: string }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} className={className} aria-hidden="true">
      <rect width="32" height="32" rx="7" fill={bg} />
      <path d="M11 8h6.5a5.5 5.5 0 0 1 0 11H14v5h-3V8Zm3 3v5h3.4a2.5 2.5 0 0 0 0-5H14Z" fill={fg} />
      <path d="M20.5 19.5 25 24m0-4.5L20.5 24" stroke={accent} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark({ className, markProps }: { className?: string; markProps?: Parameters<typeof Mark>[0] }) {
  return (
    <span className={`wm ${className ?? ""}`}>
      <Mark {...markProps} />
      <span>PharmAxis</span>
    </span>
  );
}

const ICONS: Record<FeatureKey | "wa" | "arrow" | "menu" | "close" | "check" | "play", string> = {
  pos: "M4 7h16v10H4zM8 17v3h8v-3M7 11h4",
  inventory: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8",
  purchasing: "M5 6h14l-1.5 8h-11zM7 19a1 1 0 1 0 0 .1M17 19a1 1 0 1 0 0 .1M3 3h2l1 3",
  dispensing: "M9 3h6v4H9zM7 7h10v14H7zM10 13h4M12 11v4",
  finance: "M4 18V6M4 18h16M8 14l3-3 3 2 5-6",
  reports: "M5 20V10M10 20V4M15 20v-7M20 20v-4",
  branches: "M6 20V9l6-5 6 5v11M10 20v-5h4v5M3 20h18",
  staff: "M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 20a7 7 0 0 1 14 0",
  access: "M7 3h10v18H7zM11 18h2M3 9h2M19 9h2",
  wa: "M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3zm4.5 12.4c-.2.6-1.2 1.1-1.7 1.2-.4 0-1 .1-3.1-.7-2.6-1-4.2-3.7-4.4-3.9-.1-.2-1-1.4-1-2.6s.6-1.8.9-2.1c.2-.2.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 1.9c.1.1.1.3 0 .5l-.3.5-.4.4c-.1.1-.3.3-.1.6.1.3.6 1 1.3 1.7.9.8 1.7 1.1 2 1.2.2.1.4.1.6-.1l.8-1c.2-.2.4-.2.6-.1l1.8.9c.3.1.4.2.5.3 0 .2 0 .7-.2 1.1z",
  arrow: "M5 12h14M13 6l6 6-6 6",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6L6 18",
  check: "M5 12l4 4 10-10",
  play: "M8 5v14l11-7z",
};

export function Icon({ name, size = 22, className, fill }: { name: keyof typeof ICONS; size?: number; className?: string; fill?: boolean }) {
  const solid = fill || name === "wa" || name === "play";
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true" fill={solid ? "currentColor" : "none"} stroke={solid ? "none" : "currentColor"} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={ICONS[name]} />
    </svg>
  );
}

/** Mobile navigation state: concepts render their own menu styling. */
export function useMenu() {
  const [open, setOpen] = useState(false);
  return { open, toggle: () => setOpen((o) => !o), close: () => setOpen(false) };
}

export function NavLinks({ className, linkClass, onNavigate, items = NAV }: { className?: string; linkClass?: string; onNavigate?: () => void; items?: typeof NAV }) {
  return (
    <nav className={className} aria-label="Main">
      {items.map((n) => (
        <A key={n.href} href={n.href} className={linkClass} onClick={onNavigate}>{n.label}</A>
      ))}
    </nav>
  );
}

export function Burger({ open, onClick, className }: { open: boolean; onClick: () => void; className?: string }) {
  return (
    <button type="button" className={className} onClick={onClick} aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"}>
      <Icon name={open ? "close" : "menu"} />
    </button>
  );
}

/** Two WhatsApp contact options, used in contact sections and footers. */
export function WhatsAppList({ className, itemClass, showNumber = true, compact }: { className?: string; itemClass?: string; showNumber?: boolean; compact?: boolean }) {
  return (
    <div className={className}>
      {CONTACTS.map((c) => (
        <A key={c.id} href={waLink(c.number)} className={itemClass} aria-label={`${c.label}, ${c.display}, opens WhatsApp`}>
          <Icon name="wa" size={compact ? 16 : 20} />
          <span className="wa-l">{c.label}</span>
          {showNumber && <span className="wa-n">{c.display}</span>}
        </A>
      ))}
    </div>
  );
}

/**
 * Floating WhatsApp control. It expands to show both contacts so visitors choose one.
 * `variant` only selects the base class; each concept styles `.fwa-*` itself.
 */
export function FloatingWhatsApp({ className = "", label = "Chat on WhatsApp" }: { className?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Overlay>
      <div className={`fwa ${className}`} data-open={open ? "1" : "0"}>
        {open && (
          <div className="fwa-menu" role="menu">
            <p className="fwa-title">Talk to the PharmAxis team</p>
            {CONTACTS.map((c) => (
              <A key={c.id} href={waLink(c.number)} className="fwa-item" role="menuitem" onClick={() => setOpen(false)}>
                <Icon name="wa" size={18} />
                <span><b>{c.label}</b><small>{c.display}</small></span>
              </A>
            ))}
          </div>
        )}
        <button type="button" className="fwa-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={label}>
          <Icon name={open ? "close" : "wa"} size={24} />
        </button>
      </div>
    </Overlay>
  );
}

export function FAQList({ className, itemClass }: { className?: string; itemClass?: string }) {
  return (
    <div className={className}>
      {FAQ.map((f) => (
        <details key={f.q} className={itemClass}>
          <summary>{f.q}</summary>
          <p>{f.a}</p>
        </details>
      ))}
    </div>
  );
}

export function Plans({ className, cardClass, featured = 1 }: { className?: string; cardClass?: string; featured?: number }) {
  return (
    <div className={className}>
      {PLANS.map((p, i) => (
        <article key={p.name} className={cardClass} data-featured={i === featured ? "1" : "0"}>
          <p className="pl-for">{p.for}</p>
          <h3 className="pl-name">{p.name}</h3>
          <ul>{p.points.map((x) => <li key={x}><Icon name="check" size={16} />{x}</li>)}</ul>
          <A href="#contact" className="pl-cta">{CTAS.sales}</A>
        </article>
      ))}
    </div>
  );
}

export const year = new Date().getFullYear();

/** Standard legal/footer line shared by concepts (styled per concept). */
export function FooterLine({ className }: { className?: string }) {
  return <p className={className}>© {year} PharmAxis. One platform. Complete pharmacy control.</p>;
}
