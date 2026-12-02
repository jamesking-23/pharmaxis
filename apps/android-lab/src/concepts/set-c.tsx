import { useRef, useState } from "react";
import { PRODUCTS, SALES_HOURS, stockOf, ugx } from "../app/data";
import { Count, Icon, Mark, Scroll, Spark } from "../app/kit";
import { AlertsPreview, RecentSales, Section, OfflineBanner } from "../app/screens";
import { ConceptApp, NAV_ALL } from "../app/shell";
import { useApp } from "../app/state";
import type { ConceptMeta } from "./types";
import "./set-c.css";

/* 09 — Zero: next-generation minimalism */
function ZeroHome() {
  const app = useApp();
  const needs = app.alerts.filter((a) => a.kind === "expired" || a.kind === "low" || a.kind === "approval").slice(0, 2);
  return (
    <Scroll>
      <OfflineBanner />
      <div className="k09-wrap">
        <p className="k09-time">{new Date().toLocaleDateString("en-GB", { weekday: "long" })}</p>
        <p className="k09-sentence">You&apos;ve sold <button type="button" onClick={() => app.go("reports")}><Count value={648500} money /></button> across <button type="button" onClick={() => app.go("reports")}>42 sales</button>. <span>{needs.length} things need you.</span></p>
        <div className="k09-needs">
          {needs.map((a) => (
            <button key={a.id} type="button" onClick={() => { app.readAlert(a.id); if (a.productId) app.push({ name: "product", id: a.productId }); else app.go("purchasing"); }}>
              <span>{a.title}</span><small>{a.body}</small><Icon name="chevron" size={18} />
            </button>
          ))}
        </div>
        <div className="k09-line"><Spark data={SALES_HOURS} fill={false} /></div>
        <p className="k09-hint">Tap the bar below to go anywhere</p>
      </div>
    </Scroll>
  );
}
const Zero = ({ still }: { still?: boolean }) => (
  <ConceptApp cls="k09" nav="command" still={still} items={NAV_ALL}
    cfg={{ variants: { inventory: "list", pos: "list", header: "large", chips: "underline" }, markBg: "#0a0a0a", markFg: "#fafafa" }} home={<ZeroHome />} />
);

/* 10 — Orbit: experimental */
function TaskDeck() {
  const app = useApp();
  const cards = [
    { id: "t1", t: "Approve PO-KLA-000031", s: "Medisource · UGX 167,300", go: () => app.go("purchasing") },
    { id: "t2", t: "Sell Zinc 20mg first", s: "Batch ZNC-6 expires in 15 days", go: () => app.push({ name: "product", id: "10" }) },
    { id: "t3", t: "Reorder Amlodipine 5mg", s: "Out of stock · reorder at 100", go: () => app.push({ name: "newPo" }) },
    { id: "t4", t: "Verify prescription RX-000212", s: "2 items waiting at the counter", go: () => app.go("alerts") },
  ];
  const [gone, setGone] = useState<string[]>([]);
  const [dx, setDx] = useState(0);
  const start = useRef<number | null>(null);
  const left = cards.filter((c) => !gone.includes(c.id));
  const done = () => { const top = left[0]; if (top) { setGone((g) => [...g, top.id]); app.notify("Marked done", "success"); } setDx(0); };
  if (!left.length) return <div className="k10-deck-empty"><Icon name="check" size={26} /><b>All tasks cleared</b><button type="button" onClick={() => setGone([])}>Reset demo</button></div>;
  return (
    <div className="k10-deck">
      {left.slice(0, 3).reverse().map((c, i, arr) => { const top = i === arr.length - 1; return (
        <div key={c.id} className="k10-card" data-top={top ? "1" : "0"} style={top ? { transform: `translateX(${dx}px) rotate(${dx / 18}deg)` } : { transform: `translateY(${(arr.length - 1 - i) * 10}px) scale(${1 - (arr.length - 1 - i) * 0.05})` }}
          onPointerDown={top ? (e) => { start.current = e.clientX; } : undefined}
          onPointerMove={top ? (e) => e.buttons && start.current != null && setDx(e.clientX - start.current) : undefined}
          onPointerUp={top ? () => { if (Math.abs(dx) > 90) done(); else setDx(0); start.current = null; } : undefined}>
          <span className="k10-card-n">{cards.indexOf(c) + 1}/{cards.length}</span>
          <b>{c.t}</b><small>{c.s}</small>
          {top && <div className="k10-card-a"><button type="button" onClick={c.go}>Open</button><button type="button" onClick={done}>Done</button></div>}
        </div>
      ); })}
      <p className="k10-swipe">Swipe the card to mark it done</p>
    </div>
  );
}
function OrbitHome() {
  const app = useApp();
  const sats = [{ l: "Low", n: 3, to: () => { app.setStockFilter("low"); app.go("inventory"); } }, { l: "Expiring", n: 4, to: () => { app.setStockFilter("expiring"); app.go("inventory"); } }, { l: "Approve", n: 1, to: () => app.go("purchasing") }, { l: "Sync", n: 1, to: () => app.go("more") }];
  return (
    <Scroll>
      <div className="k10-top"><Mark size={28} bg="#c084fc" fg="#0d0618" x="#0d0618" /><b>PharmAxis</b><span>{app.branch.name}</span></div>
      <OfflineBanner />
      <div className="k10-pulse">
        <div className="k10-rings" aria-hidden="true"><i /><i /><i /></div>
        <div className="k10-core"><small>Today</small><Count value={648500} className="k10-v" /><small>UGX · 42 sales</small></div>
        {sats.map((s, i) => <button key={s.l} type="button" className="k10-sat" style={{ "--a": `${i * 90 + 45}deg` } as React.CSSProperties} onClick={s.to}><b>{s.n}</b><span>{s.l}</span></button>)}
      </div>
      <div className="ax-pad"><Section title="Your queue"><TaskDeck /></Section></div>
      <div className="ax-pad"><Section title="Latest"><RecentSales limit={2} /></Section></div>
    </Scroll>
  );
}
const Orbit = ({ still }: { still?: boolean }) => (
  <ConceptApp cls="k10" nav="radial" still={still} items={NAV_ALL}
    cfg={{ variants: { inventory: "tiles", pos: "grid", header: "large", chips: "pill" }, markBg: "#c084fc", markFg: "#0d0618" }} home={<OrbitHome />} />
);

/* 11 — Market Counter: built for counter speed */
function CounterHome() {
  const app = useApp();
  const low = PRODUCTS.filter((p) => stockOf(p) <= p.reorder).length;
  const tiles: [string, string, string, () => void, string?][] = [
    ["Sell", "cart", app.cartCount ? `${app.cartCount} in cart` : "Start a sale", () => app.go("pos"), "big"],
    ["Scan", "scan", "Look up by barcode", () => app.openScanner("lookup")],
    ["Stock", "box", `${low} low`, () => app.go("inventory")],
    ["Orders", "truck", `${app.pos.filter((p) => p.status !== "received").length} open`, () => app.go("purchasing")],
    ["Reports", "chart", "Today & week", () => app.go("reports")],
    ["Alerts", "bell", `${app.unread} new`, () => app.go("alerts")],
    ["Settings", "settings", app.branch.name, () => app.go("more")],
  ];
  return (
    <Scroll>
      <div className="k11-top"><span><small>{app.branch.name}</small><b>Today <Count value={648500} money /></b></span><span className="k11-av">GN</span></div>
      <OfflineBanner />
      <div className="k11-tiles">
        {tiles.map(([l, ic, sub, fn, size]) => <button key={l} type="button" className="k11-tile" data-size={size ?? "n"} onClick={fn}><Icon name={ic} size={size ? 36 : 28} /><b>{l}</b><small>{sub}</small></button>)}
      </div>
      <div className="ax-pad"><Section title="Needs attention"><AlertsPreview limit={2} /></Section></div>
    </Scroll>
  );
}
const Counter = ({ still }: { still?: boolean }) => (
  <ConceptApp cls="k11" nav="launcher" still={still} items={NAV_ALL}
    cfg={{ variants: { inventory: "list", pos: "tiles", header: "compact", chips: "square" }, markBg: "#1f4d3a", markFg: "#fbf3e6" }} home={<CounterHome />} />
);

export const SET_C: ConceptMeta[] = [
  { id: "k09", num: 9, name: "Zero", category: "Minimal", desc: "Almost nothing on screen: one plain-language sentence about the day, the two things that need you, and a command bar that takes you anywhere.", palette: ["#fafafa", "#0a0a0a", "#8a8a8a", "#e5e5e5"], type: { display: "Inter", body: "Inter" }, nav: "Command bar + palette", layout: "Sentence dashboard, plain lists", motion: "Near-still; palette slides up", scanner: "Monochrome frame, white line", bg: "#fafafa", Component: Zero },
  { id: "k10", num: 10, name: "Orbit", category: "Experimental", desc: "Today's sales as a pulsing core with alert satellites, a swipeable deck of tasks to clear, and a radial menu that fans out from a single orb.", palette: ["#0d0618", "#1a0b2e", "#c084fc", "#22d3ee"], type: { display: "Unbounded", body: "Sora" }, nav: "Radial orb menu", layout: "Orbital hero, swipe card stack", motion: "Pulsing rings, card physics, fan-out", scanner: "Circular reticle, violet sweep", bg: "#0d0618", Component: Orbit },
  { id: "k11", num: 11, name: "Market Counter", category: "Brand-native", desc: "Designed for a busy counter: the home screen is a launcher of big tiles, Sell is the largest target, and every other screen keeps a two-button bar for speed.", palette: ["#fbf3e6", "#1f4d3a", "#e8a33d", "#c4512d"], type: { display: "Bricolage Grotesque", body: "Bricolage Grotesque" }, nav: "Tile launcher + two-button bar", layout: "Big tiles, large-type lists", motion: "Chunky press feedback", scanner: "Thick amber frame, big result card", bg: "#fbf3e6", Component: Counter },
];
