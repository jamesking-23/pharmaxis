import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { BRANCHES, CATEGORIES, CATEGORY_MIX, DAYS_7, MOVEMENTS, PAY_METHODS, PRODUCTS, SALES_7D, SALES_HOURS, SUPPLIERS, USER, compact, daysUntil, fmtDate, nextExpiry, stockOf, ugx, type PO, type Product } from "./data";
import { BottomSheet, Bars, Count, Donut, Empty, Icon, Mark, Ring, Scroll, Skeleton, Spark, StockBadge, SwipeRow, Switch } from "./kit";
import { productById, useApp, type Tab } from "./state";

/* ---------- Concept configuration ---------- */
export interface Variants {
  inventory: "list" | "cards" | "table" | "tiles";
  pos: "list" | "grid" | "tiles";
  header: "large" | "compact" | "editorial" | "none";
  chips: "pill" | "underline" | "square";
}
export interface ConceptCfg { variants: Variants; markBg?: string; markFg?: string; brand?: ReactNode }
export const ConceptCtx = createContext<ConceptCfg>({ variants: { inventory: "list", pos: "list", header: "compact", chips: "pill" } });
export const useConcept = () => useContext(ConceptCtx);

/* ---------- Building blocks ---------- */
export function Header({ title, sub, back, actions, eyebrow }: { title: ReactNode; sub?: ReactNode; back?: boolean; actions?: ReactNode; eyebrow?: ReactNode }) {
  const { variants } = useConcept();
  const app = useApp();
  return (
    <header className="ax-head" data-v={variants.header}>
      <div className="ax-head-row">
        {back && <button type="button" className="ax-icon-btn" onClick={app.back} aria-label="Back"><Icon name="back" /></button>}
        {variants.header === "compact" && <h1 className="ax-title">{title}</h1>}
        <div className="ax-head-actions">{actions}</div>
      </div>
      {variants.header !== "compact" && (
        <div className="ax-head-big">
          {eyebrow && <p className="ax-eyebrow">{eyebrow}</p>}
          <h1 className="ax-title">{title}</h1>
          {sub && <p className="ax-sub">{sub}</p>}
        </div>
      )}
      {variants.header === "compact" && sub && <p className="ax-sub ax-sub-c">{sub}</p>}
    </header>
  );
}
export function Chips<T extends string>({ items, value, onChange, label }: { items: { v: T; l: string; n?: number }[]; value: T; onChange: (v: T) => void; label: string }) {
  const { variants } = useConcept();
  return (
    <div className="ax-chips" data-v={variants.chips} role="tablist" aria-label={label}>
      {items.map((c) => <button key={c.v} type="button" role="tab" aria-selected={c.v === value} onClick={() => onChange(c.v)}>{c.l}{c.n != null && <em>{c.n}</em>}</button>)}
    </div>
  );
}
function SearchField({ placeholder, scan }: { placeholder: string; scan?: "pos" | "lookup" }) {
  const app = useApp();
  return (
    <div className="ax-search">
      <Icon name="search" size={19} />
      <input value={app.query} onChange={(e) => app.setQuery(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
      {app.query && <button type="button" className="ax-clear" onClick={() => app.setQuery("")} aria-label="Clear search"><Icon name="x" size={16} /></button>}
      {scan && <button type="button" className="ax-scanbtn" onClick={() => app.openScanner(scan)} aria-label="Scan barcode"><Icon name="scan" size={20} /></button>}
    </div>
  );
}
export function Section({ title, action, children, className = "" }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`ax-sec ${className}`}>{title && <div className="ax-sec-head"><h2>{title}</h2>{action}</div>}{children}</section>;
}
export function OfflineBanner() {
  const { offline, setOffline } = useApp();
  if (!offline) return null;
  return <div className="ax-offline" role="status"><Icon name="wifioff" size={16} /><span>Offline · sales are saved on this phone and sync later</span><button type="button" onClick={() => setOffline(false)}>Reconnect</button></div>;
}

/* ---------- Dashboard pieces (concepts compose these) ---------- */
export function TodaySales({ className = "" }: { className?: string }) {
  const app = useApp();
  const total = app.sales.reduce((s, x) => s + x.total, 0) + 581300;
  return (
    <div className={`ax-metric ax-today ${className}`}>
      <span className="ax-metric-l">Sales today</span>
      <Count value={total} money className="ax-metric-v" />
      <span className="ax-metric-d"><Icon name="up" size={14} /> 12% vs last week · sample</span>
      <Spark data={SALES_HOURS} />
    </div>
  );
}
export function Kpis({ className = "" }: { className?: string }) {
  const app = useApp();
  const low = PRODUCTS.filter((p) => stockOf(p) <= p.reorder).length;
  const exp = PRODUCTS.filter((p) => p.batches.some((b) => b.qty > 0 && daysUntil(b.expiry) < 90)).length;
  const items: [string, number, string, Tab | "exp" | "low"][] = [["Transactions", app.sales.length + 37, "receipt", "reports"], ["Low stock", low, "box", "low"], ["Expiring", exp, "calendar", "exp"], ["To approve", app.pos.filter((p) => p.status === "pending_approval").length + 1, "clock", "purchasing"]];
  return (
    <div className={`ax-kpis ${className}`}>
      {items.map(([l, v, ic, to]) => (
        <button key={l} type="button" className="ax-kpi" onClick={() => { if (to === "low" || to === "exp") { app.setStockFilter(to === "low" ? "low" : "expiring"); app.go("inventory"); } else app.go(to); }}>
          <span className="ax-kpi-ic"><Icon name={ic} size={18} /></span><Count value={v} className="ax-kpi-v" /><span className="ax-kpi-l">{l}</span>
        </button>
      ))}
    </div>
  );
}
export function QuickActions({ className = "" }: { className?: string }) {
  const app = useApp();
  const acts: [string, string, () => void][] = [["New sale", "cart", () => app.go("pos")], ["Scan", "scan", () => app.openScanner("lookup")], ["Receive", "truck", () => app.go("purchasing")], ["Stock", "box", () => app.go("inventory")]];
  return <div className={`ax-quick ${className}`}>{acts.map(([l, ic, fn]) => <button key={l} type="button" onClick={fn}><span><Icon name={ic} /></span>{l}</button>)}</div>;
}
export function AlertsPreview({ limit = 3, className = "" }: { limit?: number; className?: string }) {
  const app = useApp();
  const list = app.alerts.filter((a) => a.kind === "expired" || a.kind === "expiring" || a.kind === "low").slice(0, limit);
  return (
    <ul className={`ax-alist ${className}`}>
      {list.map((a) => (
        <li key={a.id}><button type="button" onClick={() => { app.readAlert(a.id); if (a.productId) app.push({ name: "product", id: a.productId }); }} data-k={a.kind}>
          <span className="ax-adot" /><span className="ax-atext"><b>{a.title}</b><small>{a.body}</small></span><Icon name="chevron" size={16} />
        </button></li>
      ))}
    </ul>
  );
}
export function RecentSales({ limit = 4, className = "" }: { limit?: number; className?: string }) {
  const app = useApp();
  return (
    <ul className={`ax-tx ${className}`}>
      {app.sales.slice(0, limit).map((s) => (
        <li key={s.id}><span className="ax-tx-ic"><Icon name={s.method === "Cash" ? "cash" : "phone"} size={17} /></span><span className="ax-tx-main"><b>{s.number}</b><small>{s.time} · {s.items} item{s.items > 1 ? "s" : ""} · {s.method}</small></span><span className="ax-tx-amt">{ugx(s.total)}{s.status === "pending_sync" && <em>Pending sync</em>}</span></li>
      ))}
    </ul>
  );
}
export function WeekChart({ className = "" }: { className?: string }) {
  return <Bars data={SALES_7D} labels={DAYS_7} className={className} />;
}

/* ---------- Inventory ---------- */
function ProductRow({ p }: { p: Product }) {
  const app = useApp();
  const ne = nextExpiry(p);
  const d = ne ? daysUntil(ne) : null;
  return (
    <button type="button" className="ax-prow" onClick={() => app.push({ name: "product", id: p.id })}>
      <span className="ax-pav">{p.name.slice(0, 2)}</span>
      <span className="ax-pmain"><b>{p.name}{p.rx && <em className="ax-rx">Rx</em>}</b><small>{p.generic} · <code>{p.sku}</code></small></span>
      <span className="ax-pside"><StockBadge p={p} />{d != null && <small data-warn={d < 90 ? "1" : "0"}>{d < 0 ? "Expired batch" : `Exp. ${fmtDate(ne!)}`}</small>}</span>
    </button>
  );
}
export function InventoryScreen() {
  const app = useApp();
  const { variants } = useConcept();
  const list = app.visibleProducts;
  const loading = app.booting || app.refreshing;
  return (
    <Scroll>
      <Header title="Inventory" sub={`${PRODUCTS.length} products · ${app.branch.name}`} eyebrow="Stock" actions={<button type="button" className="ax-icon-btn" onClick={() => app.openSheet({ kind: "filter" })} aria-label="Filters"><Icon name="filter" />{app.category && <i className="ax-dot" />}</button>} />
      <div className="ax-pad"><SearchField placeholder="Search name, generic, SKU or barcode" scan="lookup" /></div>
      <Chips label="Stock filter" value={app.stockFilter} onChange={app.setStockFilter} items={[{ v: "all", l: "All" }, { v: "low", l: "Low stock", n: PRODUCTS.filter((p) => stockOf(p) <= p.reorder).length }, { v: "expiring", l: "Expiring" }]} />
      {loading ? <Skeleton lines={7} /> : list.length === 0 ? (
        <Empty icon="search" title="No products match" body="Try another name, or clear the filters." action={<button type="button" className="ax-btn ax-btn-2" onClick={() => { app.setQuery(""); app.setCategory(null); app.setStockFilter("all"); }}>Clear filters</button>} />
      ) : variants.inventory === "table" ? (
        <div className="ax-table" role="table">
          <div className="ax-tr ax-th" role="row"><span>Product</span><span>Stock</span><span>Expiry</span></div>
          {list.map((p) => { const ne = nextExpiry(p); return (
            <button key={p.id} type="button" className="ax-tr" role="row" onClick={() => app.push({ name: "product", id: p.id })}><span><b>{p.name}</b><code>{p.sku}</code></span><span><StockBadge p={p} /></span><span data-warn={ne && daysUntil(ne) < 90 ? "1" : "0"}>{ne ? fmtDate(ne) : "—"}</span></button>
          ); })}
        </div>
      ) : variants.inventory === "tiles" || variants.inventory === "cards" ? (
        <div className={`ax-pgrid ax-pgrid-${variants.inventory}`}>
          {list.map((p) => { const ne = nextExpiry(p); const on = stockOf(p); return (
            <button key={p.id} type="button" className="ax-pcard" onClick={() => app.push({ name: "product", id: p.id })}>
              <span className="ax-pcard-top"><span className="ax-pav">{p.name.slice(0, 2)}</span>{p.rx && <em className="ax-rx">Rx</em>}</span>
              <b>{p.name}</b><small>{p.strength} · {p.form}</small>
              <span className="ax-meter"><i style={{ width: `${Math.min(100, (on / Math.max(p.reorder * 3, 1)) * 100)}%` }} data-s={on === 0 ? "out" : on <= p.reorder ? "low" : "ok"} /></span>
              <span className="ax-pcard-foot"><StockBadge p={p} />{ne && <small>{fmtDate(ne)}</small>}</span>
            </button>
          ); })}
        </div>
      ) : (
        <div className="ax-plist">{list.map((p) => <ProductRow key={p.id} p={p} />)}</div>
      )}
      <p className="ax-foot">Sample data · pull down to refresh</p>
    </Scroll>
  );
}

export function ProductScreen({ id }: { id: string }) {
  const app = useApp();
  const p = productById(id);
  const [tab, setTab] = useState<"batches" | "moves" | "details">("batches");
  const ne = nextExpiry(p);
  return (
    <Scroll>
      <Header back title={p.name} eyebrow={p.category} sub={<>{p.generic} · <code>{p.barcode}</code></>} actions={<button type="button" className="ax-icon-btn" onClick={() => app.notify("Label sent to printer (demo)")} aria-label="Print label"><Icon name="doc" /></button>} />
      <div className="ax-pad ax-phero">
        <div className="ax-pstat"><span>Sellable</span><b>{stockOf(p).toLocaleString()}</b><small>{p.unit}s</small></div>
        <div className="ax-pstat"><span>Next expiry</span><b>{ne ? `${daysUntil(ne)}d` : "—"}</b><small>{ne ? fmtDate(ne) : "No stock"}</small></div>
        <div className="ax-pstat"><span>Price</span><b>{compact(p.price)}</b><small>{ugx(p.price)}</small></div>
      </div>
      {p.rx && <div className="ax-pad"><div className="ax-note"><Icon name="shield" size={16} /> Prescription-only: a verified prescription is required at the counter.</div></div>}
      <Chips label="Product sections" value={tab} onChange={setTab} items={[{ v: "batches", l: "Batches", n: p.batches.length }, { v: "moves", l: "Movements" }, { v: "details", l: "Details" }]} />
      <div className="ax-pad ax-enter" key={tab}>
        {tab === "batches" && (
          <ul className="ax-batches">
            {[...p.batches].sort((a, b) => a.expiry.getTime() - b.expiry.getTime()).map((b, i) => { const d = daysUntil(b.expiry); return (
              <li key={b.id}><button type="button" onClick={() => app.openSheet({ kind: "batch", productId: p.id, batchId: b.id })} data-s={b.status === "quarantined" || d < 0 ? "bad" : d < 90 ? "warn" : "ok"}>
                <span className="ax-b-num"><code>{b.number}</code>{i === 0 && b.qty > 0 && d >= 0 && <em>Sells first</em>}</span>
                <span className="ax-b-exp">{d < 0 ? `Expired ${-d}d ago` : `Expires ${fmtDate(b.expiry)}`}</span>
                <span className="ax-b-qty">{b.qty} {p.unit}s</span>
                {b.status === "quarantined" && <span className="ax-b-tag">Quarantined</span>}
              </button></li>
            ); })}
          </ul>
        )}
        {tab === "moves" && <ul className="ax-moves">{MOVEMENTS(p).map((m) => <li key={m.id}><span data-in={m.qty > 0 ? "1" : "0"}>{m.qty > 0 ? `+${m.qty}` : m.qty}</span><div><b>{m.kind}</b><small>{m.when} · batch {m.batch} · {m.by}</small></div></li>)}</ul>}
        {tab === "details" && <dl className="ax-dl">{([["SKU", p.sku], ["Barcode", p.barcode], ["Strength", p.strength], ["Form", p.form], ["Base unit", p.unit], ["Reorder level", String(p.reorder)], ["Classification", p.rx ? "Prescription only" : "Over the counter"]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
      </div>
      <div className="ax-pad ax-actions">
        <button type="button" className="ax-btn ax-btn-2" onClick={() => app.push({ name: "newPo" })}><Icon name="truck" size={18} />Reorder</button>
        <button type="button" className="ax-btn ax-btn-1" onClick={() => { app.add(p.id); app.go("pos"); }} disabled={stockOf(p) === 0}><Icon name="cart" size={18} />{stockOf(p) === 0 ? "Out of stock" : "Sell"}</button>
      </div>
    </Scroll>
  );
}

/* ---------- POS ---------- */
export function PosScreen() {
  const app = useApp();
  const { variants } = useConcept();
  const list = app.visibleProducts.slice(0, 9);
  return (
    <div className="ax-pos">
      <Scroll className="ax-pos-scroll">
        <Header title="Sell" sub={`${app.branch.name} · cash session open`} eyebrow="Point of sale" actions={<button type="button" className="ax-icon-btn" onClick={() => app.cart.length && app.openSheet({ kind: "confirm", title: "Clear this sale?", body: "All items in the cart will be removed.", action: "clear-cart" })} aria-label="Clear sale" disabled={!app.cart.length}><Icon name="trash" /></button>} />
        <OfflineBanner />
        <div className="ax-pad"><SearchField placeholder="Search or scan a product" scan="pos" /></div>
        {list.length === 0 ? <Empty icon="search" title="Nothing found" body="Scan the barcode or try the generic name." /> : (
          <div className={`ax-pospick ax-pospick-${variants.pos}`}>
            {list.map((p) => { const on = stockOf(p); const inCart = app.cart.find((l) => l.productId === p.id)?.qty; return (
              <button key={p.id} type="button" className="ax-pp" onClick={() => app.add(p.id)} disabled={on === 0} data-in={inCart ? "1" : "0"}>
                <span className="ax-pp-name"><b>{p.name}</b><small>{on === 0 ? "Out of stock" : `${on} in stock`}{p.rx ? " · Rx" : ""}</small></span>
                <span className="ax-pp-price">{ugx(p.price)}</span>
                {inCart ? <span className="ax-pp-badge">{inCart}</span> : <span className="ax-pp-add"><Icon name="plus" size={18} /></span>}
              </button>
            ); })}
          </div>
        )}
        <Section title={`Cart${app.cartCount ? ` · ${app.cartCount}` : ""}`} className="ax-cartsec">
          {app.cart.length === 0 ? <Empty icon="cart" title="No items yet" body="Tap a product or scan a barcode to start a sale." /> : (
            <ul className="ax-cart">
              {app.cart.map((l) => { const p = productById(l.productId); return (
                <li key={l.productId} className="ax-enter">
                  <SwipeRow onSwipe={() => app.remove(l.productId)} actionLabel="Remove">
                    <div className="ax-cl"><span className="ax-cl-main"><b>{p.name}</b><small>{ugx(p.price)} / {p.unit}</small></span>
                      <span className="ax-qty"><button type="button" onClick={() => app.setQty(l.productId, l.qty - 1)} aria-label={`Decrease ${p.name}`}><Icon name="minus" size={16} /></button><b>{l.qty}</b><button type="button" onClick={() => app.add(l.productId)} aria-label={`Increase ${p.name}`}><Icon name="plus" size={16} /></button></span>
                      <span className="ax-cl-tot">{ugx(p.price * l.qty)}</span></div>
                  </SwipeRow>
                </li>
              ); })}
            </ul>
          )}
        </Section>
      </Scroll>
      <div className="ax-charge" data-empty={app.cart.length ? "0" : "1"}>
        <span className="ax-charge-t"><small>{app.cartCount} item{app.cartCount === 1 ? "" : "s"}</small><b>{ugx(app.cartTotal)}</b></span>
        <button type="button" className="ax-btn ax-btn-pay" disabled={!app.cart.length} onClick={() => app.openSheet({ kind: "pay" })}>Charge</button>
      </div>
    </div>
  );
}
function PaySheet() {
  const app = useApp();
  const t = Number(app.tendered || 0);
  const change = app.payMethod === "Cash" && t > app.cartTotal ? t - app.cartTotal : 0;
  const short = app.payMethod === "Cash" && app.tendered !== "" && t < app.cartTotal;
  const quick = [app.cartTotal, Math.ceil(app.cartTotal / 5000) * 5000, Math.ceil(app.cartTotal / 10000) * 10000 + 10000].filter((v, i, a) => a.indexOf(v) === i);
  return (
    <div className="ax-pay">
      <div className="ax-pay-due"><span>Amount due</span><b>{ugx(app.cartTotal)}</b></div>
      <div className="ax-methods" role="radiogroup" aria-label="Payment method">
        {PAY_METHODS.map((m) => <button key={m} type="button" role="radio" aria-checked={app.payMethod === m} onClick={() => app.setPayMethod(m)}><Icon name={m === "Cash" ? "cash" : "phone"} size={20} />{m}</button>)}
      </div>
      {app.payMethod === "Cash" ? (
        <label className="ax-field" data-err={short ? "1" : "0"}><span>Cash received</span>
          <input inputMode="numeric" value={app.tendered} onChange={(e) => app.setTendered(e.target.value.replace(/\D/g, ""))} placeholder={String(app.cartTotal)} />
          <small>{short ? "Less than the amount due" : change ? `Change ${ugx(change)}` : "Leave empty for exact amount"}</small>
        </label>
      ) : (
        <label className="ax-field"><span>Transaction reference</span><input placeholder="e.g. MP2412011234" /><small>Recorded manually · not verified with the provider</small></label>
      )}
      {app.payMethod === "Cash" && <div className="ax-quickamt">{quick.map((q) => <button key={q} type="button" onClick={() => app.setTendered(String(q))}>{compact(q)}</button>)}</div>}
      {app.offline && <div className="ax-note"><Icon name="wifioff" size={16} /> Offline: this sale is saved on the phone with a unique ID and syncs once, without duplicates.</div>}
      <button type="button" className="ax-btn ax-btn-pay ax-wide" onClick={app.pay} disabled={app.checkout === "processing" || short}>
        {app.checkout === "processing" ? <><span className="ax-spin" /> Completing sale…</> : `Complete ${ugx(app.cartTotal)}`}
      </button>
    </div>
  );
}
export function ReceiptScreen() {
  const app = useApp();
  const r = app.receipt;
  if (!r) return <Empty title="No receipt" />;
  return (
    <Scroll>
      <div className="ax-success"><span className="ax-success-ic"><Icon name="check" size={38} stroke={2.6} /></span><h1 className="ax-title">{r.offline ? "Saved offline" : "Sale complete"}</h1><p className="ax-sub">{r.offline ? "It will sync automatically when the connection returns." : `${r.method} · ${r.at}`}</p></div>
      <div className="ax-pad"><div className="ax-receipt">
        <p className="ax-rc-h"><b>PharmAxis · {app.branch.name}</b><span>Receipt {r.number}</span></p>
        {r.lines.map((l, i) => <p key={i}><span>{l.qty} × {l.name}</span><span>{ugx(l.total)}</span></p>)}
        <p className="ax-rc-t"><span>Total</span><span>{ugx(r.total)}</span></p>
        <p><span>Paid by</span><span>{r.method}</span></p>
        {r.offline && <p className="ax-rc-off">Recorded offline · pending sync</p>}
      </div></div>
      <div className="ax-pad ax-actions">
        <button type="button" className="ax-btn ax-btn-2" onClick={() => app.notify("Receipt shared (demo)")}><Icon name="receipt" size={18} />Share</button>
        <button type="button" className="ax-btn ax-btn-1" onClick={app.newSale}><Icon name="plus" size={18} />New sale</button>
      </div>
    </Scroll>
  );
}

/* ---------- Purchasing ---------- */
const PO_LABEL: Record<PO["status"], string> = { draft: "Draft", pending_approval: "Awaiting approval", approved: "Approved", partially_received: "Part received", received: "Received" };
const poTotal = (o: PO) => o.lines.reduce((s, l) => s + l.qty * l.cost, 0);
export function PurchasingScreen() {
  const app = useApp();
  const [seg, setSeg] = useState<"orders" | "suppliers">("orders");
  const [st, setSt] = useState<"all" | "open" | "received">("all");
  const list = app.pos.filter((o) => (st === "all" ? true : st === "received" ? o.status === "received" : o.status !== "received"));
  return (
    <div className="ax-pos">
      <Scroll>
        <Header title="Purchasing" sub="Orders, receiving and suppliers" eyebrow="Supply" />
        <Chips label="Purchasing sections" value={seg} onChange={setSeg} items={[{ v: "orders", l: "Orders", n: app.pos.length }, { v: "suppliers", l: "Suppliers", n: SUPPLIERS.length }]} />
        <div className="ax-pad ax-enter" key={seg}>
          {seg === "orders" ? (
            <>
              <div className="ax-mini-seg">{(["all", "open", "received"] as const).map((s) => <button key={s} type="button" aria-pressed={st === s} onClick={() => setSt(s)}>{s === "all" ? "All" : s === "open" ? "Open" : "Received"}</button>)}</div>
              {list.length === 0 ? <Empty icon="truck" title="No orders here" /> : (
                <ul className="ax-polist">{list.map((o) => (
                  <li key={o.id}><button type="button" onClick={() => app.push({ name: "po", id: o.id })}>
                    <span className="ax-po-top"><code>{o.number}</code><span className="ax-status" data-s={o.status}>{PO_LABEL[o.status]}</span></span>
                    <b>{SUPPLIERS.find((s) => s.id === o.supplier)?.name}</b>
                    <small>{o.lines.length} line{o.lines.length > 1 ? "s" : ""} · {ugx(poTotal(o))} · expected {fmtDate(o.expected)}</small>
                  </button></li>
                ))}</ul>
              )}
            </>
          ) : (
            <ul className="ax-sup">{SUPPLIERS.map((s) => <li key={s.id}><span className="ax-pav">{s.name.slice(0, 2)}</span><span><b>{s.name}</b><small>{s.contact} · {s.phone} · {s.terms} days</small></span><span className="ax-sup-bal" data-due={s.balance ? "1" : "0"}>{s.balance ? ugx(s.balance) : "Settled"}</span></li>)}</ul>
          )}
        </div>
      </Scroll>
      <button type="button" className="ax-fab" onClick={() => app.push({ name: "newPo" })}><Icon name="plus" /> <span>New order</span></button>
    </div>
  );
}
export function PoScreen({ id }: { id: string }) {
  const app = useApp();
  const o = app.pos.find((x) => x.id === id)!;
  const steps: PO["status"][] = ["pending_approval", "approved", "received"];
  const at = steps.indexOf(o.status === "partially_received" ? "approved" : o.status);
  return (
    <Scroll>
      <Header back title={o.number} eyebrow="Purchase order" sub={SUPPLIERS.find((s) => s.id === o.supplier)?.name} />
      <div className="ax-pad">
        <ol className="ax-steps">{["Submitted", "Approved", "Received"].map((s, i) => <li key={s} data-done={i <= at ? "1" : "0"}><i />{s}</li>)}</ol>
        <ul className="ax-lines">{o.lines.map((l) => { const p = productById(l.productId); return <li key={l.productId}><span><b>{p.name}</b><small>{l.received}/{l.qty} received · {ugx(l.cost)} each</small></span><span>{ugx(l.qty * l.cost)}</span></li>; })}</ul>
        <p className="ax-total"><span>Estimated total</span><b>{ugx(poTotal(o))}</b></p>
      </div>
      <div className="ax-pad ax-actions">
        {o.status === "pending_approval" && <button type="button" className="ax-btn ax-btn-1 ax-wide" onClick={() => app.approvePo(o.id)}><Icon name="check" size={18} />Approve order</button>}
        {o.status === "approved" && <button type="button" className="ax-btn ax-btn-1 ax-wide" onClick={() => app.openSheet({ kind: "confirm", title: "Receive all items?", body: "Batches, expiry dates and costs are recorded, and stock increases for each line.", action: "receive-po", id: o.id })}><Icon name="truck" size={18} />Receive goods</button>}
        {o.status === "received" && <div className="ax-note ax-ok"><Icon name="check" size={16} /> Fully received. Stock and supplier balance updated.</div>}
      </div>
    </Scroll>
  );
}
export function NewPoScreen() {
  const app = useApp();
  const [supplier, setSupplier] = useState("");
  const [lines, setLines] = useState<{ productId: string; qty: string }[]>([{ productId: "9", qty: "200" }]);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const bad = lines.map((l) => !(Number(l.qty) > 0));
  const valid = supplier && lines.length && !bad.some(Boolean);
  const submit = () => {
    setTried(true);
    if (!valid) { app.notify("Check the highlighted fields", "error"); return; }
    setBusy(true);
    setTimeout(() => { const id = app.createPo(supplier, lines.map((l) => ({ productId: l.productId, qty: Number(l.qty) }))); app.back(); app.push({ name: "po", id }); }, 900);
  };
  return (
    <Scroll>
      <Header back title="New purchase order" eyebrow="Purchasing" sub="Submitted orders need approval before receiving" />
      <div className="ax-pad ax-form">
        <fieldset className="ax-field" data-err={tried && !supplier ? "1" : "0"}><span>Supplier</span>
          <div className="ax-radios">{SUPPLIERS.map((s) => <button key={s.id} type="button" role="radio" aria-checked={supplier === s.id} onClick={() => setSupplier(s.id)}>{s.name}<small>{s.terms} days</small></button>)}</div>
          {tried && !supplier && <small>Choose a supplier</small>}
        </fieldset>
        {lines.map((l, i) => { const p = productById(l.productId); return (
          <div key={i} className="ax-poline">
            <label className="ax-field"><span>Product</span><select value={l.productId} onChange={(e) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, productId: e.target.value } : x)))}>{PRODUCTS.map((pp) => <option key={pp.id} value={pp.id}>{pp.name}</option>)}</select></label>
            <label className="ax-field" data-err={tried && bad[i] ? "1" : "0"}><span>Quantity ({p.unit}s)</span><input inputMode="numeric" value={l.qty} onChange={(e) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, qty: e.target.value.replace(/\D/g, "") } : x)))} />{tried && bad[i] && <small>Enter a quantity above 0</small>}</label>
            {lines.length > 1 && <button type="button" className="ax-icon-btn" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} aria-label="Remove line"><Icon name="trash" size={18} /></button>}
          </div>
        ); })}
        <button type="button" className="ax-btn ax-btn-2" onClick={() => setLines((ls) => [...ls, { productId: "6", qty: "" }])}><Icon name="plus" size={18} />Add product</button>
        <button type="button" className="ax-btn ax-btn-1 ax-wide" onClick={submit} disabled={busy}>{busy ? <><span className="ax-spin" /> Submitting…</> : "Submit for approval"}</button>
      </div>
    </Scroll>
  );
}

/* ---------- Reports ---------- */
export function ReportsScreen() {
  const app = useApp();
  const [period, setPeriod] = useState<"today" | "7d" | "30d">("7d");
  const [loading, setLoading] = useState(false);
  useEffect(() => { if (app.still) return; setLoading(true); const t = setTimeout(() => setLoading(false), 450); return () => clearTimeout(t); }, [period, app.still]);
  const mult = period === "today" ? 0.15 : period === "7d" ? 1 : 4.2;
  const revenue = SALES_7D.reduce((a, b) => a + b, 0) * mult;
  const stockValue = PRODUCTS.reduce((s, p) => s + p.batches.reduce((a, b) => a + b.qty * b.cost, 0), 0);
  const top = [...PRODUCTS].sort((a, b) => b.price * 7 - a.price * 7).slice(0, 4).map((p, i) => ({ p, v: [38, 27, 19, 12][i]! }));
  return (
    <Scroll>
      <Header title="Reports" sub={`${app.branch.name} · sample data`} eyebrow="Insight" />
      <Chips label="Period" value={period} onChange={setPeriod} items={[{ v: "today", l: "Today" }, { v: "7d", l: "7 days" }, { v: "30d", l: "30 days" }]} />
      {loading ? <Skeleton lines={6} /> : (
        <div className="ax-pad ax-enter" key={period}>
          <div className="ax-rgrid">
            <div className="ax-metric"><span className="ax-metric-l">Revenue</span><Count value={revenue} money className="ax-metric-v" /></div>
            <div className="ax-metric"><span className="ax-metric-l">Gross profit</span><Count value={revenue * 0.31} money className="ax-metric-v" /><span className="ax-metric-d">31% margin</span></div>
          </div>
          <Section title="Sales by day"><WeekChart /></Section>
          <Section title="Sales by category"><Donut data={CATEGORY_MIX} /></Section>
          <Section title="Top products">
            <ul className="ax-rank">{top.map(({ p, v }) => <li key={p.id}><span>{p.name}</span><i style={{ width: `${v * 2.4}%` }} /><b>{v}%</b></li>)}</ul>
          </Section>
          <Section title="Inventory">
            <div className="ax-rgrid">
              <div className="ax-metric"><span className="ax-metric-l">Stock value (cost)</span><Count value={stockValue} money className="ax-metric-v" /></div>
              <Ring value={82} label="in stock" />
            </div>
          </Section>
        </div>
      )}
    </Scroll>
  );
}

/* ---------- Notifications ---------- */
const ALERT_ICON: Record<string, string> = { expired: "alert", expiring: "calendar", low: "box", approval: "clock", sync: "sync", rx: "doc" };
export function AlertsScreen() {
  const app = useApp();
  const [f, setF] = useState<"all" | "unread">("all");
  const list = app.alerts.filter((a) => (f === "unread" ? !app.read.has(a.id) : true));
  return (
    <Scroll>
      <Header title="Notifications" sub={`${app.unread} unread`} eyebrow="Alerts" actions={<button type="button" className="ax-textbtn" onClick={app.readAll} disabled={!app.unread}>Mark all read</button>} />
      <Chips label="Filter" value={f} onChange={setF} items={[{ v: "all", l: "All", n: app.alerts.length }, { v: "unread", l: "Unread", n: app.unread }]} />
      {list.length === 0 ? <Empty icon="bell" title="You're all caught up" body="New expiry, stock and approval alerts will appear here." /> : (
        <ul className="ax-notes">
          {list.map((a) => (
            <li key={a.id} className="ax-enter">
              <SwipeRow onSwipe={() => app.dismissAlert(a.id)}>
                <button type="button" className="ax-nrow" data-k={a.kind} data-unread={app.read.has(a.id) ? "0" : "1"} onClick={() => { app.readAlert(a.id); if (a.productId) app.push({ name: "product", id: a.productId }); else if (a.kind === "approval") app.go("purchasing"); }}>
                  <span className="ax-n-ic"><Icon name={ALERT_ICON[a.kind]!} size={18} /></span>
                  <span className="ax-n-main"><b>{a.title}</b><small>{a.body}</small></span>
                  <span className="ax-n-time">{a.time}</span>
                </button>
              </SwipeRow>
            </li>
          ))}
        </ul>
      )}
      <p className="ax-foot">Swipe left to dismiss</p>
    </Scroll>
  );
}

/* ---------- More / settings ---------- */
export function MoreScreen() {
  const app = useApp();
  const row = (icon: string, label: string, value: ReactNode, onClick?: () => void) => (
    <li><button type="button" onClick={onClick} disabled={!onClick}><span className="ax-m-ic"><Icon name={icon} size={19} /></span><span className="ax-m-l">{label}</span><span className="ax-m-v">{value}</span>{onClick && <Icon name="chevron" size={16} />}</button></li>
  );
  const tog = (icon: string, label: string, k: keyof typeof app.prefs) => (
    <li><div className="ax-m-tog"><span className="ax-m-ic"><Icon name={icon} size={19} /></span><span className="ax-m-l">{label}</span><Switch on={app.prefs[k]} onChange={(v) => app.setPref(k, v)} label={label} /></div></li>
  );
  return (
    <Scroll>
      <Header title="More" eyebrow="Account" />
      <div className="ax-pad">
        <div className="ax-profile"><span className="ax-avatar">GN</span><span><b>{USER.name}</b><small>{USER.role} · {USER.email}</small></span></div>
      </div>
      <Section title="Pharmacy"><ul className="ax-menu">
        {row("store", "Branch", app.branch.name, () => app.openSheet({ kind: "branch" }))}
        {row("building", "Pharmacy", "Demo Pharmacy", () => app.notify("Switching pharmacy is available on the Pharmacies screen (demo)"))}
        {row("users", "Staff & access", "Managed on the web", () => app.notify("Staff roles are managed by the owner on the web app"))}
        {row("sync", "Sync", app.offline ? "Offline · 1 pending" : "Up to date", app.refresh)}
      </ul></Section>
      <Section title="This phone"><ul className="ax-menu">
        <li><div className="ax-m-tog"><span className="ax-m-ic"><Icon name="wifioff" size={19} /></span><span className="ax-m-l">Simulate offline</span><Switch on={app.offline} onChange={app.setOffline} label="Simulate offline" /></div></li>
        {tog("bell", "Notifications", "notifications")}
        {tog("fingerprint", "Unlock with fingerprint", "biometrics")}
        {tog("sparkle", "Haptic feedback", "haptics")}
        {tog("cash", "Allow offline sales", "offlineSales")}
      </ul></Section>
      <Section title="App"><ul className="ax-menu">
        {row("refresh", "Check for updates", "Version 1.4.0", () => app.notify("You have the latest version"))}
        {row("logout", "Sign out", "", app.signOut)}
      </ul></Section>
    </Scroll>
  );
}
export function SignInScreen() {
  const app = useApp();
  const { markBg, markFg } = useConcept();
  const [email, setEmail] = useState(USER.email);
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = () => {
    if (pw.length < 8) { setErr("Enter your password (at least 8 characters)"); return; }
    setBusy(true); setErr("");
    setTimeout(() => { if (pw === "wrongpass") { setBusy(false); setErr("Incorrect email or password"); } else app.signIn(); }, 900);
  };
  return (
    <div className="ax-signin">
      <Mark size={56} bg={markBg} fg={markFg} x={markFg} />
      <h1 className="ax-title">Sign in to PharmAxis</h1>
      <p className="ax-sub">Use the account your pharmacy invited you with.</p>
      <label className="ax-field"><span>Email</span><input value={email} onChange={(e) => setEmail(e.target.value)} inputMode="email" /></label>
      <label className="ax-field" data-err={err ? "1" : "0"}><span>Password</span><input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Type any 8+ characters" />{err && <small>{err}</small>}</label>
      <button type="button" className="ax-btn ax-btn-1 ax-wide" onClick={submit} disabled={busy}>{busy ? <><span className="ax-spin" /> Signing in…</> : "Sign in"}</button>
      <p className="ax-foot">Demo: “wrongpass” shows the error state</p>
    </div>
  );
}

/* ---------- Sheets ---------- */
export function Sheets() {
  const app = useApp();
  const s = app.sheet;
  return (
    <>
      <BottomSheet open={s?.kind === "pay"} onClose={app.closeSheet} title="Payment"><PaySheet /></BottomSheet>
      <BottomSheet open={s?.kind === "branch"} onClose={app.closeSheet} title="Choose branch">
        <ul className="ax-pick">{BRANCHES.map((b) => <li key={b.id}><button type="button" role="radio" aria-checked={app.branch.id === b.id} onClick={() => app.setBranch(b.id)}><b>{b.name}</b><code>{b.code}</code>{app.branch.id === b.id && <Icon name="check" size={18} />}</button></li>)}</ul>
      </BottomSheet>
      <BottomSheet open={s?.kind === "filter"} onClose={app.closeSheet} title="Filter by category">
        <ul className="ax-pick">{[null, ...CATEGORIES].map((c) => <li key={c ?? "all"}><button type="button" role="radio" aria-checked={app.category === c} onClick={() => { app.setCategory(c); app.closeSheet(); }}><b>{c ?? "All categories"}</b>{app.category === c && <Icon name="check" size={18} />}</button></li>)}</ul>
      </BottomSheet>
      <BottomSheet open={s?.kind === "batch"} onClose={app.closeSheet} title="Batch">
        {s?.kind === "batch" && (() => { const p = productById(s.productId); const b = p.batches.find((x) => x.id === s.batchId)!; const d = daysUntil(b.expiry); return (
          <div className="ax-batchsheet">
            <dl className="ax-dl"><div><dt>Batch</dt><dd><code>{b.number}</code></dd></div><div><dt>Expiry</dt><dd>{fmtDate(b.expiry)} ({d < 0 ? `${-d}d ago` : `${d}d`})</dd></div><div><dt>On hand</dt><dd>{b.qty} {p.unit}s</dd></div><div><dt>Unit cost</dt><dd>{ugx(b.cost)}</dd></div><div><dt>Status</dt><dd>{b.status === "quarantined" ? "Quarantined" : "Available"}</dd></div></dl>
            <div className="ax-actions"><button type="button" className="ax-btn ax-btn-2" onClick={() => { app.closeSheet(); app.notify("Adjustment request sent for approval", "success"); }}>Request adjustment</button><button type="button" className="ax-btn ax-btn-1" onClick={() => { app.closeSheet(); app.notify(b.status === "quarantined" ? "Batch released (demo)" : "Batch quarantined (demo)", "success"); }}>{b.status === "quarantined" ? "Release" : "Quarantine"}</button></div>
          </div>
        ); })()}
      </BottomSheet>
      <BottomSheet open={s?.kind === "quick"} onClose={app.closeSheet} title="Quick actions">
        <div className="ax-quickgrid">{([["New sale", "cart", () => app.go("pos")], ["Scan product", "scan", () => { app.closeSheet(); app.openScanner("lookup"); }], ["New order", "truck", () => { app.go("purchasing"); app.push({ name: "newPo" }); }], ["Stock check", "box", () => app.go("inventory")], ["Reports", "chart", () => app.go("reports")], ["Alerts", "bell", () => app.go("alerts")]] as [string, string, () => void][]).map(([l, ic, fn]) => <button key={l} type="button" onClick={fn}><Icon name={ic} />{l}</button>)}</div>
      </BottomSheet>
      <BottomSheet open={s?.kind === "confirm"} onClose={app.closeSheet} title={s?.kind === "confirm" ? s.title : ""}>
        {s?.kind === "confirm" && <div className="ax-confirm"><p>{s.body}</p><div className="ax-actions"><button type="button" className="ax-btn ax-btn-2" onClick={app.closeSheet}>Cancel</button><button type="button" className="ax-btn ax-btn-1" onClick={() => (s.action === "clear-cart" ? app.clearCart() : app.receivePo(s.id!))}>{s.action === "clear-cart" ? "Clear sale" : "Receive"}</button></div></div>}
      </BottomSheet>
    </>
  );
}

/** Renders the current route or tab screen. `home` is supplied by the concept. */
export function Body({ home }: { home: ReactNode }) {
  const app = useApp();
  if (app.signedOut) return <SignInScreen />;
  const r = app.route;
  const key = r ? `${r.name}-${"id" in r ? r.id : ""}-${app.stack.length}` : app.tab;
  const content = r
    ? r.name === "product" ? <ProductScreen id={r.id} /> : r.name === "po" ? <PoScreen id={r.id} /> : r.name === "newPo" ? <NewPoScreen /> : r.name === "receipt" ? <ReceiptScreen /> : <PurchasingScreen />
    : app.tab === "home" ? home : app.tab === "pos" ? <PosScreen /> : app.tab === "inventory" ? <InventoryScreen /> : app.tab === "purchasing" ? <PurchasingScreen /> : app.tab === "reports" ? <ReportsScreen /> : app.tab === "alerts" ? <AlertsScreen /> : <MoreScreen />;
  return <div className="ax-screen" key={key} data-dir={r ? "push" : "tab"}>{content}</div>;
}
