import { useState } from "react";
import { CATEGORY_MIX, DAYS_7, PRODUCTS, SALES_7D, SALES_HOURS, daysUntil, stockOf, ugx } from "../app/data";
import { Bars, Count, Donut, Icon, Mark, Ring, Scroll, Skeleton, Spark } from "../app/kit";
import { AlertsPreview, Kpis, RecentSales, Section, TodaySales, OfflineBanner } from "../app/screens";
import { ConceptApp, NAV_ALL } from "../app/shell";
import { useApp } from "../app/state";
import type { ConceptMeta } from "./types";
import "./set-b.css";

/* 05 — Prism Glass: cinematic translucent surfaces */
function PrismHome() {
  const app = useApp();
  return (
    <Scroll>
      <div className="k05-top"><Mark size={32} bg="rgba(255,255,255,.2)" fg="#fff" x="#ffd6f5" /><span><small>Demo Pharmacy</small><b>{app.branch.name}</b></span><button type="button" className="k05-pill" onClick={() => app.go("alerts")}><Icon name="bell" size={18} />{app.unread}</button></div>
      <OfflineBanner />
      <div className="ax-pad">
        <div className="k05-glass k05-hero">
          <span className="k05-l">Today</span>
          <Count value={648500} money className="k05-big" />
          <Spark data={SALES_HOURS} />
          <div className="k05-row"><span><b>42</b> sales</span><span><b>UGX 15.4K</b> avg</span><span><b>31%</b> margin</span></div>
        </div>
        <div className="k05-duo">
          <button type="button" className="k05-glass" onClick={() => { app.setStockFilter("low"); app.go("inventory"); }}><Icon name="box" /><b>3</b><span>low stock</span></button>
          <button type="button" className="k05-glass" onClick={() => { app.setStockFilter("expiring"); app.go("inventory"); }}><Icon name="calendar" /><b>4</b><span>expiring soon</span></button>
          <button type="button" className="k05-glass k05-wide" onClick={() => app.go("purchasing")}><Icon name="truck" /><b>{app.pos.filter((o) => o.status !== "received").length}</b><span>open purchase orders</span></button>
        </div>
        <div className="k05-glass k05-mix"><p className="k05-l">Category mix</p><Donut data={CATEGORY_MIX} size={110} /></div>
        <Section title="Recent"><div className="k05-glass"><RecentSales limit={3} /></div></Section>
      </div>
    </Scroll>
  );
}
const Prism = ({ still }: { still?: boolean }) => (
  <ConceptApp cls="k05" nav="glass" still={still} extra={<div className="k05-aurora" aria-hidden="true"><i /><i /><i /></div>}
    items={[{ tab: "home", label: "Home", icon: "home" }, { tab: "pos", label: "Sell", icon: "cart" }, { tab: "inventory", label: "Stock", icon: "box" }, { tab: "reports", label: "Insight", icon: "chart" }, { tab: "more", label: "Me", icon: "user" }]}
    cfg={{ variants: { inventory: "cards", pos: "grid", header: "large", chips: "pill" }, markBg: "rgba(255,255,255,.25)", markFg: "#fff" }} home={<PrismHome />} />
);

/* 06 — Broadsheet: editorial modern */
function BroadsheetHome() {
  const app = useApp();
  const exp = PRODUCTS.flatMap((p) => p.batches.filter((b) => b.qty > 0 && daysUntil(b.expiry) < 90).map((b) => ({ p, d: daysUntil(b.expiry) }))).sort((a, b) => a.d - b.d);
  return (
    <Scroll>
      <div className="k06-mast"><span>No. {new Date().getDate()}</span><b>The Counter</b><span>{app.branch.code}</span></div>
      <OfflineBanner />
      <div className="ax-pad">
        <p className="k06-kicker">Today&apos;s takings</p>
        <Count value={648500} className="k06-huge" />
        <p className="k06-deck">Shillings across 42 sales, <em>up 12%</em> on last week. Antimalarials lead the day. <span className="k06-sample">Sample figures.</span></p>
        <div className="k06-cols">
          <div><span>Margin</span><b>31%</b></div><div><span>Avg. sale</span><b>15.4K</b></div><div><span>Pending sync</span><b>{app.sales.filter((s) => s.status === "pending_sync").length}</b></div>
        </div>
        <h2 className="k06-h2">Expiry watch</h2>
        <ol className="k06-list">{exp.slice(0, 4).map(({ p, d }, i) => <li key={p.id + i}><button type="button" onClick={() => app.push({ name: "product", id: p.id })}><span>{String(i + 1).padStart(2, "0")}</span><b>{p.name}</b><em>{d < 0 ? "expired" : `${d} days`}</em></button></li>)}</ol>
        <h2 className="k06-h2">The week</h2>
        <Bars data={SALES_7D} labels={DAYS_7} />
        <h2 className="k06-h2">Latest receipts</h2>
        <RecentSales limit={3} />
      </div>
    </Scroll>
  );
}
const Broadsheet = ({ still }: { still?: boolean }) => (
  <ConceptApp cls="k06" nav="toptabs" still={still} items={[{ tab: "home", label: "Today", icon: "home" }, { tab: "pos", label: "Sell", icon: "cart" }, { tab: "inventory", label: "Stock", icon: "box" }, { tab: "purchasing", label: "Orders", icon: "truck" }, { tab: "reports", label: "Figures", icon: "chart" }, { tab: "alerts", label: "Notices", icon: "bell" }, { tab: "more", label: "Desk", icon: "settings" }]}
    cfg={{ variants: { inventory: "table", pos: "list", header: "editorial", chips: "underline" }, markBg: "#111", markFg: "#f4f1ea" }} home={<BroadsheetHome />} />
);

/* 07 — Signal: data intelligence */
function Heat() {
  const rows = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const [sel, setSel] = useState<string | null>(null);
  return (
    <div className="k07-heat" role="img" aria-label="Sales by hour heatmap (sample)">
      {rows.map((r, ri) => (
        <div key={r} className="k07-heat-row"><span>{r}</span>{SALES_HOURS.map((v, ci) => { const k = ((v / 110000) * (0.6 + ((ri * 7 + ci * 3) % 5) / 10)); const id = `${r}-${ci}`; return <button key={ci} type="button" style={{ opacity: 0.15 + Math.min(0.85, k) }} data-on={sel === id ? "1" : "0"} onClick={() => setSel(id)} aria-label={`${r} ${8 + ci}:00`} />; })}</div>
      ))}
      <p className="k07-heat-cap">{sel ? `${sel.split("-")[0]} ${8 + Number(sel.split("-")[1])}:00 · busiest hours are 15:00–17:00` : "Tap a cell · sales by hour of day"}</p>
    </div>
  );
}
function SignalHome() {
  const app = useApp();
  const health = Math.round((PRODUCTS.filter((p) => stockOf(p) > p.reorder).length / PRODUCTS.length) * 100);
  return (
    <Scroll>
      <h1 className="k07-h">Operations</h1>
      <div className="k07-ticker" aria-hidden="true"><div>{["REV 648.5K ▲12%", "TX 42", "AVG 15.4K", "MARGIN 31%", "LOW 3", "EXP<30D 2", "PAYABLES 2.46M", "SYNC 1 PENDING"].map((t, i) => <span key={i}>{[t, t].join("   ")}</span>)}</div></div>
      <OfflineBanner />
      <div className="ax-pad">
        {app.booting ? <Skeleton lines={4} /> : (
          <>
            <div className="k07-grid">
              <div className="k07-card k07-wide"><TodaySales /></div>
              <div className="k07-card"><span className="k07-l">Stock health</span><Ring value={health} label="above reorder" /></div>
              <div className="k07-card"><span className="k07-l">Gross margin</span><Count value={31} className="k07-num" /><span className="k07-unit">%</span><Spark data={[24, 27, 29, 26, 30, 33, 31]} fill={false} /></div>
            </div>
            <Section title="Revenue · 7 days"><div className="k07-card"><Bars data={SALES_7D} labels={DAYS_7} /></div></Section>
            <Section title="Hour × day"><div className="k07-card"><Heat /></div></Section>
            <Section title="Exceptions"><AlertsPreview limit={4} /></Section>
          </>
        )}
      </div>
    </Scroll>
  );
}
const Signal = ({ still }: { still?: boolean }) => (
  <ConceptApp cls="k07" nav="drawer" still={still} items={NAV_ALL}
    cfg={{ variants: { inventory: "table", pos: "list", header: "compact", chips: "square" }, markBg: "#2dd4bf", markFg: "#071014" }} home={<SignalHome />} />
);

/* 08 — Clinic: contemporary healthcare */
function ClinicHome() {
  const app = useApp();
  const [done, setDone] = useState<Set<number>>(new Set([0]));
  const tasks = ["Check expiring batches", "Count controlled medicines", "Confirm prescriptions to verify", "Review low-stock reorders"];
  return (
    <Scroll>
      <div className="k08-hello"><span className="k08-av">GN</span><span><small>Hello,</small><b>Grace Namutebi</b></span><button type="button" className="k08-bell" onClick={() => app.go("alerts")} aria-label="Alerts"><Icon name="bell" />{app.unread > 0 && <em>{app.unread}</em>}</button></div>
      <OfflineBanner />
      <div className="ax-pad">
        <div className="k08-card k08-sales"><TodaySales /><span className="k08-pill-art" aria-hidden="true"><i /><i /></span></div>
        <div className="k08-card k08-tasks">
          <div className="k08-tasks-h"><b>Today&apos;s care checklist</b><span>{done.size}/{tasks.length}</span></div>
          <div className="k08-prog"><i style={{ width: `${(done.size / tasks.length) * 100}%` }} /></div>
          {tasks.map((t, i) => <button key={t} type="button" data-done={done.has(i) ? "1" : "0"} onClick={() => setDone((d) => { const n = new Set(d); if (n.has(i)) n.delete(i); else n.add(i); return n; })}><span className="k08-check"><Icon name="check" size={14} stroke={3} /></span>{t}</button>)}
        </div>
        <div className="k08-chipsrow">{([["Expiring", "calendar", "expiring"], ["Low stock", "box", "low"]] as const).map(([l, ic, f]) => <button key={l} type="button" onClick={() => { app.setStockFilter(f); app.go("inventory"); }}><Icon name={ic} size={18} />{l}</button>)}<button type="button" onClick={() => app.go("purchasing")}><Icon name="truck" size={18} />Orders</button><button type="button" onClick={() => app.go("reports")}><Icon name="chart" size={18} />Reports</button></div>
        <Section title="Recent sales"><RecentSales limit={3} /></Section>
      </div>
    </Scroll>
  );
}
const Clinic = ({ still }: { still?: boolean }) => (
  <ConceptApp cls="k08" nav="m3" still={still} items={[{ tab: "home", label: "Home", icon: "home" }, { tab: "pos", label: "Dispense", icon: "pill" }, { tab: "inventory", label: "Stock", icon: "box" }, { tab: "alerts", label: "Alerts", icon: "bell" }, { tab: "more", label: "Profile", icon: "user" }]}
    cfg={{ variants: { inventory: "cards", pos: "tiles", header: "large", chips: "pill" }, markBg: "#0e7c86", markFg: "#fff" }} home={<ClinicHome />} />
);

export const SET_B: ConceptMeta[] = [
  { id: "k05", num: 5, name: "Prism Glass", category: "Glass", desc: "A slow aurora behind frosted panels. Figures float on glass, the category donut is touchable, and navigation is a translucent floating pill.", palette: ["#2a1a5e", "#0f766e", "#db2777", "#ffffff"], type: { display: "Outfit", body: "Outfit" }, nav: "Floating glass pill", layout: "Glass cards, grid POS", motion: "Aurora drift, depth blur, gentle lifts", scanner: "Frosted frame, white beam", bg: "#2a1a5e", Component: Prism },
  { id: "k06", num: 6, name: "Broadsheet", category: "Editorial", desc: "The day as a newspaper: masthead, a huge takings numeral, numbered expiry watch and big-type section tabs across the top instead of a bottom bar.", palette: ["#f4f1ea", "#111111", "#e4572e", "#d9d3c4"], type: { display: "Bodoni Moda", body: "Inter" }, nav: "Big-type top tabs (swipe across)", layout: "Columns, numbered lists, table inventory", motion: "Type-led reveals, underline transitions", scanner: "Hairline frame, red rule", bg: "#f4f1ea", Component: Broadsheet },
  { id: "k07", num: 7, name: "Signal", category: "Data", desc: "Built for managers who read numbers: a live ticker, stock-health ring, interactive hour-by-day heatmap and dense exception list. Navigation drawer plus a scan button.", palette: ["#0b1117", "#121a23", "#2dd4bf", "#fbbf24"], type: { display: "IBM Plex Mono", body: "Inter" }, nav: "Navigation drawer + scan FAB", layout: "Dense dashboard grid, table inventory", motion: "Ticker scroll, chart growth", scanner: "Data overlay frame, amber beam", bg: "#0b1117", Component: Signal },
  { id: "k08", num: 8, name: "Clinic", category: "Healthcare", desc: "Clean, reassuring healthcare: a personal greeting, a tickable daily care checklist, soft teal and coral, rounded tiles and big friendly dispense targets.", palette: ["#f3f8fb", "#0e7c86", "#ff8a65", "#dff1f3"], type: { display: "Plus Jakarta Sans", body: "Plus Jakarta Sans" }, nav: "Pill navigation bar", layout: "Rounded cards, tile POS", motion: "Springy ticks, progress fill", scanner: "Soft rounded frame, teal beam", bg: "#f3f8fb", Component: Clinic },
];
