import { useEffect, useState, type ReactNode } from "react";
import { Icon, Scanner, Snackbar } from "./kit";
import { Body, ConceptCtx, Sheets, type ConceptCfg } from "./screens";
import { AppProvider, useApp, type Tab } from "./state";

/**
 * Navigation systems. Each concept picks one; they are genuinely different interaction models,
 * not restyles of one bar.
 */
export type NavKind = "bar" | "bar-fab" | "m3" | "dock" | "glass" | "toptabs" | "drawer" | "command" | "radial" | "launcher";
export interface NavItem { tab: Tab; label: string; icon: string }
export const NAV_DEFAULT: NavItem[] = [
  { tab: "home", label: "Home", icon: "home" }, { tab: "pos", label: "Sell", icon: "cart" }, { tab: "inventory", label: "Stock", icon: "box" },
  { tab: "alerts", label: "Alerts", icon: "bell" }, { tab: "more", label: "More", icon: "more" },
];
export const NAV_ALL: NavItem[] = [
  { tab: "home", label: "Home", icon: "home" }, { tab: "pos", label: "Sell", icon: "cart" }, { tab: "inventory", label: "Inventory", icon: "box" },
  { tab: "purchasing", label: "Purchasing", icon: "truck" }, { tab: "reports", label: "Reports", icon: "chart" }, { tab: "alerts", label: "Alerts", icon: "bell" }, { tab: "more", label: "More", icon: "settings" },
];

function Badge({ tab }: { tab: Tab }) {
  const app = useApp();
  const n = tab === "alerts" ? app.unread : tab === "pos" ? app.cartCount : 0;
  return n ? <em className="ax-nbadge">{n > 9 ? "9+" : n}</em> : null;
}

function Nav({ kind, items }: { kind: NavKind; items: NavItem[] }) {
  const app = useApp();
  const [open, setOpen] = useState(false);
  const [cmd, setCmd] = useState("");
  useEffect(() => setOpen(false), [app.tab]);
  if (app.signedOut) return null;
  const active = (t: Tab) => app.tab === t && !app.route;
  const go = (t: Tab) => { app.go(t); setOpen(false); };

  if (kind === "toptabs") return null; // rendered at the top by TopTabs
  if (kind === "drawer") return (
    <>
      <button type="button" className="ax-drawer-btn" onClick={() => setOpen(true)} aria-label="Open navigation"><Icon name="menu" /></button>
      {open && (
        <div className="ax-drawer-wrap">
          <button type="button" className="ax-scrim" aria-label="Close navigation" onClick={() => setOpen(false)} />
          <nav className="ax-drawer" aria-label="Main">
            <p className="ax-drawer-h">PharmAxis<small>{app.branch.name}</small></p>
            {items.map((i) => <button key={i.tab} type="button" aria-current={active(i.tab) ? "page" : undefined} onClick={() => go(i.tab)}><Icon name={i.icon} size={20} />{i.label}<Badge tab={i.tab} /></button>)}
          </nav>
        </div>
      )}
      <button type="button" className="ax-fab-scan" onClick={() => app.openScanner(app.tab === "pos" ? "pos" : "lookup")} aria-label="Scan"><Icon name="scan" /></button>
    </>
  );
  if (kind === "command") {
    const dests = items.filter((i) => i.label.toLowerCase().includes(cmd.toLowerCase()));
    return (
      <>
        <div className="ax-cmdbar">
          <button type="button" className="ax-cmd-home" onClick={() => go("home")} aria-label="Home" aria-current={active("home") ? "page" : undefined}><Icon name="home" size={20} /></button>
          <button type="button" className="ax-cmd-open" onClick={() => setOpen(true)}><Icon name="search" size={18} /><span>Go to, search, act…</span><kbd>/</kbd></button>
          <button type="button" className="ax-cmd-scan" onClick={() => app.openScanner(app.tab === "pos" ? "pos" : "lookup")} aria-label="Scan"><Icon name="scan" size={20} /></button>
        </div>
        {open && (
          <div className="ax-cmd-wrap">
            <button type="button" className="ax-scrim" aria-label="Close" onClick={() => setOpen(false)} />
            <div className="ax-cmd">
              <input autoFocus value={cmd} onChange={(e) => setCmd(e.target.value)} placeholder="Type a place or action" aria-label="Command" />
              <p className="ax-cmd-g">Go to</p>
              {dests.map((i) => <button key={i.tab} type="button" onClick={() => { go(i.tab); setCmd(""); }}><Icon name={i.icon} size={18} />{i.label}<Badge tab={i.tab} /><kbd>↵</kbd></button>)}
              <p className="ax-cmd-g">Actions</p>
              <button type="button" onClick={() => { setOpen(false); app.openScanner("lookup"); }}><Icon name="scan" size={18} />Scan a barcode</button>
              <button type="button" onClick={() => { go("purchasing"); app.push({ name: "newPo" }); }}><Icon name="truck" size={18} />New purchase order</button>
            </div>
          </div>
        )}
      </>
    );
  }
  if (kind === "radial") return (
    <>
      {open && <button type="button" className="ax-scrim ax-radial-scrim" aria-label="Close menu" onClick={() => setOpen(false)} />}
      <nav className="ax-radial" data-open={open ? "1" : "0"} aria-label="Main">
        {items.map((i, k) => (
          <button key={i.tab} type="button" className="ax-orbit" style={{ "--a": `${-180 + (180 / (items.length - 1)) * k}deg` } as React.CSSProperties} aria-current={active(i.tab) ? "page" : undefined} onClick={() => go(i.tab)} tabIndex={open ? 0 : -1}>
            <Icon name={i.icon} size={20} /><span>{i.label}</span><Badge tab={i.tab} />
          </button>
        ))}
        <button type="button" className="ax-orb" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Navigation"><Icon name={open ? "x" : "grid"} size={24} /></button>
      </nav>
      <span className="ax-radial-label">{items.find((i) => i.tab === app.tab)?.label}</span>
    </>
  );
  if (kind === "launcher") {
    if (app.tab === "home" && !app.route) return null;
    return <nav className="ax-launch-bar" aria-label="Main"><button type="button" onClick={() => go("home")}><Icon name="grid" size={20} />All tools</button><button type="button" className="ax-launch-sell" onClick={() => go("pos")}><Icon name="cart" size={20} />Sell<Badge tab="pos" /></button></nav>;
  }
  if (kind === "bar-fab") {
    const left = items.slice(0, 2), right = items.slice(2, 4);
    return (
      <nav className="ax-nav ax-nav-barfab" aria-label="Main">
        {left.map((i) => <NavBtn key={i.tab} i={i} on={active(i.tab)} go={go} />)}
        <button type="button" className="ax-center-fab" onClick={() => go("pos")} aria-label="Sell" aria-current={active("pos") ? "page" : undefined}><Icon name="cart" size={24} /><Badge tab="pos" /></button>
        {right.map((i) => <NavBtn key={i.tab} i={i} on={active(i.tab)} go={go} />)}
      </nav>
    );
  }
  return (
    <nav className={`ax-nav ax-nav-${kind}`} aria-label="Main">
      {items.map((i) => <NavBtn key={i.tab} i={i} on={active(i.tab)} go={go} />)}
    </nav>
  );
}
function NavBtn({ i, on, go }: { i: NavItem; on: boolean; go: (t: Tab) => void }) {
  return <button type="button" aria-current={on ? "page" : undefined} onClick={() => go(i.tab)}><span className="ax-ni"><Icon name={i.icon} size={22} /><Badge tab={i.tab} /></span><span className="ax-nl">{i.label}</span></button>;
}
function TopTabs({ items }: { items: NavItem[] }) {
  const app = useApp();
  if (app.signedOut || app.route) return null;
  return <nav className="ax-toptabs" aria-label="Main">{items.map((i) => <button key={i.tab} type="button" aria-current={app.tab === i.tab ? "page" : undefined} onClick={() => app.go(i.tab)}>{i.label}<Badge tab={i.tab} /></button>)}</nav>;
}

function StatusBar() {
  const app = useApp();
  return <div className="ax-status" aria-hidden="true"><span>9:41</span><span className="ax-status-r">{app.offline ? <Icon name="wifioff" size={13} /> : <Icon name="wifi" size={13} />}<i className="ax-batt" /></span></div>;
}

/** A complete concept app: status bar, screen, navigation, sheets, scanner and snackbar. */
export function ConceptApp({ cls, nav, items = NAV_DEFAULT, cfg, home, still, initialTab, extra }: { cls: string; nav: NavKind; items?: NavItem[]; cfg: ConceptCfg; home: ReactNode; still?: boolean; initialTab?: Tab; extra?: ReactNode }) {
  return (
    <AppProvider still={still} initialTab={initialTab}>
      <ConceptCtx.Provider value={cfg}>
        <Phone cls={cls} nav={nav} items={items} home={home} extra={extra} />
      </ConceptCtx.Provider>
    </AppProvider>
  );
}
function Phone({ cls, nav, items, home, extra }: { cls: string; nav: NavKind; items: NavItem[]; home: ReactNode; extra?: ReactNode }) {
  const app = useApp();
  return (
    <div className={`ax ${cls}`} data-nav={nav} data-still={app.still ? "1" : "0"} data-route={app.route ? "1" : "0"}>
      {extra}
      <StatusBar />
      {nav === "toptabs" && <TopTabs items={items} />}
      <main className="ax-main"><Body home={home} /></main>
      <Nav kind={nav} items={items} />
      <Sheets />
      <Scanner />
      <Snackbar />
      <div className="ax-gesture" aria-hidden="true" />
    </div>
  );
}
