import { useEffect, useMemo, useRef, useState } from "react";
import { CATEGORIES, CONCEPTS } from "../concepts";
import type { ConceptMeta } from "../concepts/types";
import { Mark } from "../app/kit";
import { useLabStore, type LabState } from "./store";

type View = "all" | "favourites" | "shortlist";
type Sort = "number" | "category" | "name";
const byId = new Map(CONCEPTS.map((c) => [c.id, c]));
export const DEVICES = {
  compact: { label: "Compact", w: 360, h: 780, note: "360 × 780" },
  standard: { label: "Standard", w: 393, h: 852, note: "393 × 852" },
  large: { label: "Large", w: 430, h: 932, note: "430 × 932" },
} as const;
type DeviceKey = keyof typeof DEVICES;
const pad2 = (n: number) => String(n).padStart(2, "0");
const routeFor = (c: ConceptMeta) => `a-${pad2(c.num)}`;

function useRoute() {
  const read = () => location.hash.replace("#", "");
  const [route, setRoute] = useState(read);
  useEffect(() => { const on = () => setRoute(read()); addEventListener("hashchange", on); return () => removeEventListener("hashchange", on); }, []);
  const go = (r: string) => { if (r) location.hash = r; else { history.replaceState(null, "", location.pathname + location.search); setRoute(""); } };
  return [route, go] as const;
}
function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => { const el = ref.current; if (!el) return; const ro = new ResizeObserver(([e]) => setSize({ w: e!.contentRect.width, h: e!.contentRect.height })); ro.observe(el); return () => ro.disconnect(); }, []);
  return [ref, size] as const;
}

/** A phone at a real Android size (CSS px), scaled into place. */
export function Phone({ c, device = "standard", scale = 1, still = false }: { c: ConceptMeta; device?: DeviceKey; scale?: number; still?: boolean }) {
  const d = DEVICES[device];
  const C = c.Component;
  return (
    <div className="lab-phone-box" style={{ width: (d.w + 20) * scale, height: (d.h + 20) * scale }}>
      <div className="lab-phone" style={{ width: d.w + 20, height: d.h + 20, transform: `scale(${scale})` }} inert={still || undefined}>
        <div className="lab-screen" style={{ width: d.w, height: d.h }}><C still={still} /></div>
        <i className="lab-cam" />
      </div>
    </div>
  );
}

export function App() {
  const store = useLabStore();
  const { state } = store;
  const [route, go] = useRoute();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const [sort, setSort] = useState<Sort>("number");
  const [view, setView] = useState<View>("all");
  const [device, setDevice] = useState<DeviceKey>("standard");
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    let out = CONCEPTS.filter((c) => (cat === "All" || c.category === cat) && (!n || `${c.num} ${c.name} ${c.category} ${c.desc} ${c.nav} ${c.type.display}`.toLowerCase().includes(n)));
    if (view === "favourites") out = out.filter((c) => state.favourites.includes(c.id));
    if (view === "shortlist") out = out.filter((c) => state.shortlist.includes(c.id));
    return [...out].sort((a, b) => (sort === "number" ? a.num - b.num : sort === "name" ? a.name.localeCompare(b.name) : a.category.localeCompare(b.category) || a.num - b.num));
  }, [q, cat, sort, view, state.favourites, state.shortlist]);
  const previewing = CONCEPTS.find((c) => routeFor(c) === route) ?? null;
  const selected = state.selected ? byId.get(state.selected) ?? null : null;

  return (
    <div className="lab">
      <header className="lab-top">
        <div className="lab-brand"><Mark size={30} /><div><b>PharmAxis</b><span>Android Design Laboratory</span></div></div>
        <div className="lab-search"><input id="lab-search" type="search" placeholder="Search concepts, navigation, fonts…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search concepts" /></div>
        <nav className="lab-views" aria-label="Collections">
          {(["all", "favourites", "shortlist"] as const).map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>{v === "all" ? `All ${CONCEPTS.length}` : v === "favourites" ? `Favourites ${state.favourites.length}` : `Shortlist ${state.shortlist.length}`}</button>)}
          <button type="button" className="lab-compare-btn" disabled={state.compare.length < 2} onClick={() => go("compare")}>Compare {state.compare.length}/4</button>
        </nav>
        <span className="lab-sync" data-s={store.sync}>{store.sync === "synced" ? "Saved" : store.sync === "saving" ? "Saving…" : store.sync === "connecting" ? "Connecting…" : "Saved on this device"}</span>
      </header>

      {selected && <SelectedBanner c={selected} state={state} onOpen={() => go(routeFor(selected))} onClear={() => store.select(null)} />}

      <section className="lab-intro">
        <h1>{CONCEPTS.length} directions for the PharmAxis Android app</h1>
        <p>Each phone is a working app, not a picture. Tap through the dashboard, sell with the POS and scanner, open products and batches, raise and receive purchase orders, swipe notifications, switch branch and sign out. Each concept has its own navigation system. Figures are sample data; the production app uses the real PharmAxis backend, camera and offline storage.</p>
      </section>

      <div className="lab-filters">
        <div className="lab-cats" role="group" aria-label="Filter by category">{["All", ...CATEGORIES].map((c) => <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>)}</div>
        <label className="lab-sort">Sort<select id="lab-sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)}><option value="number">Concept number</option><option value="category">Category</option><option value="name">Name</option></select></label>
      </div>

      {list.length === 0 ? (
        <div className="lab-empty"><p>{view === "favourites" ? "No favourites yet. Tap the heart on a concept." : view === "shortlist" ? "Your shortlist is empty." : "No concepts match this search."}</p><button type="button" onClick={() => { setQ(""); setCat("All"); setView("all"); }}>Show all concepts</button></div>
      ) : (
        <ul className="lab-grid">{list.map((c) => <Card key={c.id} c={c} state={state} store={store} onOpen={() => go(routeFor(c))} />)}</ul>
      )}
      <footer className="lab-foot"><p>Internal design-selection tool for the PharmAxis Android app. Not distributed to customers. All figures in the previews are sample data.</p></footer>

      {previewing && <Preview c={previewing} device={device} setDevice={setDevice} state={state} store={store} onClose={() => go("")} onNav={(d) => { const i = CONCEPTS.indexOf(previewing); go(routeFor(CONCEPTS[(i + d + CONCEPTS.length) % CONCEPTS.length]!)); }} />}
      {route === "compare" && <Compare ids={state.compare} device={device} setDevice={setDevice} state={state} store={store} onClose={() => go("")} onOpen={(c) => go(routeFor(c))} />}
    </div>
  );
}

function summary(c: ConceptMeta, state: LabState) {
  return `PharmAxis Android — preferred direction: #${pad2(c.num)} ${c.name} (${c.category}). ${c.desc} Navigation: ${c.nav}. Type: ${c.type.display} / ${c.type.body}. Motion: ${c.motion}. Scanner: ${c.scanner}.${state.notes[c.id] ? ` Notes: ${state.notes[c.id]}` : ""}`;
}
function SelectedBanner({ c, state, onOpen, onClear }: { c: ConceptMeta; state: LabState; onOpen: () => void; onClear: () => void }) {
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="lab-selected" role="status">
      <span className="lab-sel-swatch" style={{ background: `linear-gradient(135deg, ${c.palette.join(", ")})` }} />
      <div className="lab-sel-copy"><span>Preferred direction</span><b>#{pad2(c.num)} {c.name}</b>{state.selectedAt && <small>Chosen {new Date(state.selectedAt).toLocaleString()}</small>}</div>
      <div className="lab-sel-actions">
        <button type="button" onClick={onOpen}>Open</button>
        <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(summary(c, state)); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); } }}>{copied ? "Copied" : "Copy summary"}</button>
        {confirm ? <><button type="button" className="danger" onClick={() => { onClear(); setConfirm(false); }}>Clear selection</button><button type="button" onClick={() => setConfirm(false)}>Keep</button></> : <button type="button" onClick={() => setConfirm(true)}>Change…</button>}
      </div>
      <p className="lab-sel-text">{summary(c, state)}</p>
    </div>
  );
}

function Card({ c, state, store, onOpen }: { c: ConceptMeta; state: LabState; store: ReturnType<typeof useLabStore>; onOpen: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => { const el = ref.current; if (!el) return; const io = new IntersectionObserver(([e]) => e!.isIntersecting && (setNear(true), io.disconnect()), { rootMargin: "500px" }); io.observe(el); return () => io.disconnect(); }, []);
  const fav = state.favourites.includes(c.id), short = state.shortlist.includes(c.id), cmp = state.compare.includes(c.id), isSel = state.selected === c.id;
  return (
    <li className="lab-card" data-selected={isSel ? "1" : "0"}>
      <button ref={ref} type="button" className="lab-card-open" onClick={onOpen} aria-label={`Open concept ${c.num}, ${c.name}`} style={{ background: `radial-gradient(120% 80% at 50% 0%, ${c.palette[2] ?? c.bg}33, transparent 70%)` }}>
        {near ? <Phone c={c} scale={0.46} still /> : <div className="lab-thumb-ph" style={{ background: c.bg }} />}
        <span className="lab-card-hover">Open live preview</span>
      </button>
      <div className="lab-card-body">
        <div className="lab-card-head"><span className="lab-num">#{pad2(c.num)}</span><h2>{c.name}</h2>{isSel && <span className="lab-badge">Selected</span>}
          <button type="button" className="lab-heart" aria-pressed={fav} onClick={() => store.toggle("favourites", c.id)} aria-label={fav ? `Remove ${c.name} from favourites` : `Add ${c.name} to favourites`}>{fav ? "♥" : "♡"}</button></div>
        <p className="lab-cat">{c.category} · {c.nav}</p>
        <p className="lab-desc">{c.desc}</p>
        <div className="lab-swatches" aria-hidden="true">{c.palette.map((p) => <i key={p} style={{ background: p }} />)}</div>
        <div className="lab-card-actions">
          <button type="button" aria-pressed={short} onClick={() => store.toggle("shortlist", c.id)}>{short ? "✓ Shortlisted" : "Shortlist"}</button>
          <button type="button" aria-pressed={cmp} onClick={() => store.toggleCompare(c.id)}>{cmp ? "✓ Comparing" : "Compare"}</button>
          <button type="button" className="primary" onClick={onOpen}>Try it</button>
        </div>
      </div>
    </li>
  );
}

function DeviceSwitch({ device, setDevice }: { device: DeviceKey; setDevice: (d: DeviceKey) => void }) {
  return <div className="lab-devices" role="radiogroup" aria-label="Phone size">{(Object.keys(DEVICES) as DeviceKey[]).map((d) => <button key={d} type="button" role="radio" aria-checked={device === d} onClick={() => setDevice(d)}>{DEVICES[d].label}<small>{DEVICES[d].note}</small></button>)}</div>;
}

function Attrs({ c }: { c: ConceptMeta }) {
  return (
    <dl className="lab-attrs">
      <div><dt>Navigation</dt><dd>{c.nav}</dd></div>
      <div><dt>Layout</dt><dd>{c.layout}</dd></div>
      <div><dt>Typography</dt><dd>{c.type.display} / {c.type.body}</dd></div>
      <div><dt>Colour</dt><dd className="lab-swatches">{c.palette.map((p) => <i key={p} style={{ background: p }} title={p} />)}</dd></div>
      <div><dt>Motion</dt><dd>{c.motion}</dd></div>
      <div><dt>Scanner</dt><dd>{c.scanner}</dd></div>
    </dl>
  );
}

function Preview({ c, device, setDevice, state, store, onClose, onNav }: { c: ConceptMeta; device: DeviceKey; setDevice: (d: DeviceKey) => void; state: LabState; store: ReturnType<typeof useLabStore>; onClose: () => void; onNav: (d: number) => void }) {
  const [area, size] = useSize<HTMLDivElement>();
  const d = DEVICES[device];
  const fit = size.h ? Math.min(1.15, (size.h - 30) / (d.h + 20), (size.w - 20) / (d.w + 20)) : 0.7;
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.target as HTMLElement)?.closest?.(".lab-phone, input, textarea, select")) return; if (e.key === "Escape") onClose(); if (e.key === "ArrowRight") onNav(1); if (e.key === "ArrowLeft") onNav(-1); };
    addEventListener("keydown", key); return () => removeEventListener("keydown", key);
  }, [onClose, onNav]);
  const fav = state.favourites.includes(c.id), short = state.shortlist.includes(c.id), isSel = state.selected === c.id;
  return (
    <div className="lab-preview" role="dialog" aria-modal="true" aria-label={`Concept ${c.num}: ${c.name}`}>
      <div className="lab-pv-bar">
        <button type="button" onClick={onClose} className="lab-pv-back">← Gallery</button>
        <div className="lab-pv-nav"><button type="button" onClick={() => onNav(-1)} aria-label="Previous concept">‹</button><div className="lab-pv-title"><span>#{pad2(c.num)} · {c.category}</span><b>{c.name}</b></div><button type="button" onClick={() => onNav(1)} aria-label="Next concept">›</button></div>
        <DeviceSwitch device={device} setDevice={setDevice} />
        <div className="lab-pv-actions">
          <button type="button" aria-pressed={fav} onClick={() => store.toggle("favourites", c.id)}>{fav ? "♥ Favourite" : "♡ Favourite"}</button>
          <button type="button" aria-pressed={short} onClick={() => store.toggle("shortlist", c.id)}>{short ? "✓ Shortlisted" : "Shortlist"}</button>
          <button type="button" className="primary" aria-pressed={isSel} onClick={() => store.select(isSel ? null : c.id)}>{isSel ? "★ Preferred direction" : "Choose this direction"}</button>
        </div>
      </div>
      <div className="lab-pv-main">
        <div className="lab-pv-area" ref={area}>{size.w > 0 && <Phone key={`${c.id}-${device}`} c={c} device={device} scale={fit} />}</div>
        <aside className="lab-pv-info">
          <p className="lab-desc">{c.desc}</p>
          <Attrs c={c} />
          <div className="lab-try"><b>Try this</b><ul><li>Tap a metric or alert on the home screen</li><li>Sell: add items, change quantities, Charge, pay</li><li>Scan: watch it focus and detect; try Unknown code and No permission</li><li>Open a product, then a batch</li><li>Orders: approve, receive, create a new order (try submitting it empty)</li><li>Swipe a notification left</li><li>More: switch branch, go offline, sign out</li></ul></div>
          <label className="lab-note">Your notes<textarea id={`note-${c.id}`} rows={4} value={state.notes[c.id] ?? ""} onChange={(e) => store.setNote(c.id, e.target.value)} placeholder="What works, what to change…" /></label>
        </aside>
      </div>
    </div>
  );
}

function Compare({ ids, device, setDevice, state, store, onClose, onOpen }: { ids: string[]; device: DeviceKey; setDevice: (d: DeviceKey) => void; state: LabState; store: ReturnType<typeof useLabStore>; onClose: () => void; onOpen: (c: ConceptMeta) => void }) {
  const items = ids.map((id) => byId.get(id)).filter(Boolean) as ConceptMeta[];
  const [area, size] = useSize<HTMLDivElement>();
  const d = DEVICES[device];
  const colW = items.length ? (size.w - 20 * (items.length - 1)) / items.length : 0;
  const scale = colW > 0 ? Math.min(0.95, (colW - 10) / (d.w + 20), (size.h - 320) / (d.h + 20)) : 0.5;
  useEffect(() => { const key = (e: KeyboardEvent) => e.key === "Escape" && !(e.target as HTMLElement)?.closest?.(".lab-phone") && onClose(); addEventListener("keydown", key); return () => removeEventListener("keydown", key); }, [onClose]);
  return (
    <div className="lab-preview" role="dialog" aria-modal="true" aria-label="Compare concepts">
      <div className="lab-pv-bar">
        <button type="button" onClick={onClose} className="lab-pv-back">← Gallery</button>
        <div className="lab-pv-title"><span>Side by side</span><b>Comparing {items.length} concepts</b></div>
        <DeviceSwitch device={device} setDevice={setDevice} />
        <div className="lab-pv-actions"><button type="button" onClick={() => { store.clearCompare(); onClose(); }}>Clear comparison</button></div>
      </div>
      {items.length < 2 ? <div className="lab-empty"><p>Choose at least two concepts with “Compare”.</p><button type="button" onClick={onClose}>Back to gallery</button></div> : (
        <div className="lab-cmp" ref={area} style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
          {size.w > 0 && items.map((c) => { const isSel = state.selected === c.id; return (
            <div key={c.id} className="lab-cmp-col">
              <div className="lab-cmp-head"><div><span className="lab-num">#{pad2(c.num)}</span> <b>{c.name}</b></div><div className="lab-cmp-actions"><button type="button" onClick={() => onOpen(c)}>Open</button><button type="button" className="primary" aria-pressed={isSel} onClick={() => store.select(isSel ? null : c.id)}>{isSel ? "★ Preferred" : "Choose"}</button><button type="button" onClick={() => store.toggleCompare(c.id)} aria-label={`Remove ${c.name}`}>✕</button></div></div>
              <Phone key={`${c.id}-${device}`} c={c} device={device} scale={scale} />
              <Attrs c={c} />
            </div>
          ); })}
        </div>
      )}
    </div>
  );
}
