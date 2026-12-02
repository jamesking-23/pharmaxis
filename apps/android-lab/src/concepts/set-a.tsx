import { CATEGORY_MIX, SALES_7D, SALES_HOURS, ugx } from "../app/data";
import { Count, Donut, Icon, Mark, Ring, Scroll, Skeleton, Spark } from "../app/kit";
import { AlertsPreview, Kpis, QuickActions, RecentSales, Section, TodaySales, WeekChart, OfflineBanner } from "../app/screens";
import { ConceptApp, NAV_ALL, NAV_DEFAULT } from "../app/shell";
import { useApp } from "../app/state";
import type { ConceptMeta } from "./types";
import "./set-a.css";

const greet = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };

/* 01 — Atelier: premium minimalist */
function AtelierHome() {
  const app = useApp();
  return (
    <Scroll>
      <div className="k01-hero">
        <p className="k01-date">{new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</p>
        <h1 className="k01-greet">{greet()},<br /><em>Grace.</em></h1>
      </div>
      <OfflineBanner />
      {app.booting ? <Skeleton lines={4} /> : (
        <div className="ax-pad">
          <div className="k01-sales">
            <span>Sales today</span>
            <Count value={app.sales.reduce((s, x) => s + x.total, 0) + 581300} money className="k01-big" />
            <Spark data={SALES_HOURS} fill={false} />
            <div className="k01-split"><span><b>{app.sales.length + 37}</b> sales</span><span><b>31%</b> margin</span><span><b>+12%</b> vs last week</span></div>
          </div>
          <Section title="Needs your attention" action={<button type="button" className="k01-link" onClick={() => app.go("alerts")}>All</button>}><AlertsPreview /></Section>
          <Section title="Recently sold"><RecentSales limit={3} /></Section>
          <div className="k01-actions">{([["Sell", "pos"], ["Stock", "inventory"], ["Orders", "purchasing"], ["Reports", "reports"]] as const).map(([l, t]) => <button key={l} type="button" onClick={() => app.go(t)}>{l}<Icon name="chevron" size={16} /></button>)}</div>
          <p className="ax-foot">Sample data</p>
        </div>
      )}
    </Scroll>
  );
}
const Atelier = ({ still }: { still?: boolean }) => (
  <ConceptApp cls="k01" nav="bar" still={still} items={[{ tab: "home", label: "Today", icon: "home" }, { tab: "pos", label: "Sell", icon: "cart" }, { tab: "inventory", label: "Stock", icon: "box" }, { tab: "reports", label: "Insight", icon: "chart" }, { tab: "more", label: "You", icon: "user" }]}
    cfg={{ variants: { inventory: "list", pos: "list", header: "large", chips: "underline" }, markBg: "#1e4d3c", markFg: "#f7f4ee" }} home={<AtelierHome />} />
);

/* 02 — Nocturne: futuristic pharmacy technology */
function NocturneHome() {
  const app = useApp();
  return (
    <Scroll>
      <div className="k02-top"><Mark size={30} bg="#38e1ff" fg="#001018" x="#001018" /><span><b>PharmAxis</b><small><i className="k02-live" /> Live · {app.branch.name}</small></span><button type="button" className="ax-icon-btn" onClick={() => app.go("alerts")} aria-label="Alerts"><Icon name="bell" />{app.unread > 0 && <i className="ax-dot" />}</button></div>
      <OfflineBanner />
      <div className="k02-gauge">
        <Ring value={72} label="of daily target" />
        <div className="k02-gauge-txt"><span>Revenue today</span><Count value={648500} money /><small>Target UGX 900,000 · sample</small></div>
      </div>
      <div className="ax-pad"><Kpis /></div>
      <div className="ax-pad"><Section title="Hourly flow"><div className="k02-flow"><Spark data={SALES_HOURS} /><span className="k02-scanline" /></div></Section></div>
      <div className="ax-pad"><Section title="Signals" action={<button type="button" className="k02-chip" onClick={() => app.go("alerts")}>{app.unread} active</button>}><AlertsPreview /></Section></div>
      <div className="ax-pad"><Section title="Transactions"><RecentSales limit={3} /></Section></div>
    </Scroll>
  );
}
const Nocturne = ({ still }: { still?: boolean }) => (
  <ConceptApp cls="k02" nav="dock" still={still} items={NAV_DEFAULT}
    cfg={{ variants: { inventory: "cards", pos: "grid", header: "compact", chips: "pill" }, markBg: "#38e1ff", markFg: "#001018" }} home={<NocturneHome />} />
);

/* 03 — Emerald Reserve: luxury enterprise, the PharmAxis web brand on Android */
function ReserveHome() {
  const app = useApp();
  return (
    <Scroll>
      <div className="k03-hero">
        <div className="k03-frame" aria-hidden="true" />
        <div className="k03-row"><Mark size={30} /><span className="k03-brand">PharmAxis</span><button type="button" className="k03-branch" onClick={() => app.openSheet({ kind: "branch" })}>{app.branch.name}<Icon name="down" size={14} /></button></div>
        <p className="k03-eyebrow">{greet()}, Grace</p>
        <p className="k03-label">Sales today</p>
        <Count value={648500} money className="k03-big" />
        <p className="k03-delta"><Icon name="up" size={14} /> 12% on last {new Date().toLocaleDateString("en-GB", { weekday: "long" })} · sample</p>
      </div>
      <OfflineBanner />
      <div className="ax-pad k03-body">
        <div className="k03-kpis">{([["Gross profit", 201000], ["Stock value", 982700], ["Payables", 2455000]] as const).map(([l, v]) => <div key={l}><span>{l}</span><Count value={v} money /></div>)}</div>
        <Section title="Attention" action={<button type="button" className="k03-link" onClick={() => app.go("alerts")}>View all</button>}><AlertsPreview /></Section>
        <Section title="This week" action={<button type="button" className="k03-link" onClick={() => app.go("reports")}>Reports</button>}><WeekChart /></Section>
        <Section title="Recent sales"><RecentSales limit={4} /></Section>
      </div>
    </Scroll>
  );
}
const Reserve = ({ still }: { still?: boolean }) => (
  <ConceptApp cls="k03" nav="bar-fab" still={still} items={[{ tab: "home", label: "Home", icon: "home" }, { tab: "inventory", label: "Stock", icon: "box" }, { tab: "purchasing", label: "Orders", icon: "truck" }, { tab: "more", label: "More", icon: "more" }]}
    cfg={{ variants: { inventory: "table", pos: "list", header: "large", chips: "underline" } }} home={<ReserveHome />} />
);

/* 04 — Material Pharmacy: modern Material Design 3 */
function MaterialHome() {
  const app = useApp();
  return (
    <div className="ax-pos">
      <Scroll>
        <div className="k04-appbar"><button type="button" className="k04-searchbar" onClick={() => app.go("inventory")}><Icon name="search" size={20} /><span>Search medicines</span><span className="k04-av">GN</span></button></div>
        <OfflineBanner />
        <div className="ax-pad">
          <h1 className="k04-h">{greet()}, Grace</h1>
          <div className="k04-assist">{([["Scan", "scan", () => app.openScanner("lookup")], ["Receive", "truck", () => app.go("purchasing")], ["Low stock", "box", () => { app.setStockFilter("low"); app.go("inventory"); }], ["Reports", "chart", () => app.go("reports")], [`Alerts${app.unread ? ` ${app.unread}` : ""}`, "bell", () => app.go("alerts")]] as [string, string, () => void][]).map(([l, ic, fn]) => <button key={l} type="button" onClick={fn}><Icon name={ic} size={18} />{l}</button>)}</div>
          {app.booting ? <Skeleton lines={3} /> : (
            <>
              <div className="k04-filled"><TodaySales /></div>
              <div className="k04-grid2"><Kpis /></div>
              <Section title="Expiry and stock"><AlertsPreview /></Section>
              <Section title="Recent sales"><RecentSales /></Section>
            </>
          )}
        </div>
      </Scroll>
      <button type="button" className="ax-fab k04-efab" onClick={() => app.go("pos")}><Icon name="cart" /> <span>New sale</span></button>
    </div>
  );
}
const Material = ({ still }: { still?: boolean }) => (
  <ConceptApp cls="k04" nav="m3" still={still} items={[{ tab: "home", label: "Home", icon: "home" }, { tab: "pos", label: "Sell", icon: "cart" }, { tab: "inventory", label: "Inventory", icon: "box" }, { tab: "purchasing", label: "Orders", icon: "truck" }, { tab: "more", label: "More", icon: "menu" }]}
    cfg={{ variants: { inventory: "list", pos: "grid", header: "large", chips: "pill" }, markBg: "#1b6b4f", markFg: "#fff" }} home={<MaterialHome />} />
);

export const SET_A: ConceptMeta[] = [
  { id: "k01", num: 1, name: "Atelier", category: "Minimal", desc: "Quiet ivory, a serif greeting and one hero figure per screen. Labels appear only for the active tab; everything else steps back.", palette: ["#f7f4ee", "#1b1b19", "#1e4d3c", "#b8975a"], type: { display: "Cormorant Garamond", body: "Manrope" }, nav: "Bottom bar, dot indicator", layout: "Generous single column, list inventory", motion: "Slow fades, line-drawn chart, soft press", scanner: "Gold corner frame, thin laser", bg: "#f7f4ee", Component: Atelier },
  { id: "k02", num: 2, name: "Nocturne", category: "Futuristic", desc: "A dark operations console with cyan glow: live target gauge, neon meters on stock cards and a floating dock that names only the current tab.", palette: ["#05070d", "#0d1220", "#38e1ff", "#a78bfa", "#34f5a6"], type: { display: "Sora", body: "Space Grotesk" }, nav: "Floating glow dock", layout: "Card grid inventory, tile POS", motion: "Glow pulses, scanline sweep, gauge fill", scanner: "Cyan reticle with glowing beam", bg: "#05070d", Component: Nocturne },
  { id: "k03", num: 3, name: "Emerald Reserve", category: "Luxury", desc: "The PharmAxis web identity on Android: a gold-framed emerald hero, serif figures, a table-precise stock list and a gold Sell button at the centre.", palette: ["#0b2e24", "#f6f3ec", "#c9a85c", "#14533f"], type: { display: "Cormorant Garamond", body: "Manrope" }, nav: "Bottom bar with centre Sell action", layout: "Hero + KPIs, table inventory", motion: "Measured fades, gold accents on press", scanner: "Gold frame on emerald, ivory sheet", bg: "#0b2e24", Component: Reserve },
  { id: "k04", num: 4, name: "Material Pharmacy", category: "Material", desc: "Material Design 3 done properly: search app bar, tonal cards, assist chips, a pill-indicator navigation bar and an extended FAB for new sales.", palette: ["#f7faf6", "#1b6b4f", "#c8ecd9", "#e1e3df"], type: { display: "Roboto Flex", body: "Roboto Flex" }, nav: "M3 navigation bar with pill indicator", layout: "Tonal cards, grid POS", motion: "Material emphasised easing, FAB entrance", scanner: "Rounded M3 frame, tonal result card", bg: "#f7faf6", Component: Material },
];
export { NAV_ALL };
