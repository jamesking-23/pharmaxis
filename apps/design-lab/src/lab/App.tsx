import { useEffect, useMemo, useRef, useState } from "react";
import { CONCEPTS, CATEGORIES } from "../concepts";
import type { ConceptMeta } from "../concepts/types";
import { Mark } from "../kit";
import { DEVICES, Stage, type DeviceKey } from "./Stage";
import { useLabStore, type LabState } from "./store";

type View = "all" | "favourites" | "shortlist";
type Sort = "number" | "category" | "name";
const byId = new Map(CONCEPTS.map((c) => [c.id, c]));

/** Hash routes: "" gallery · "#c-07" preview · "#compare" comparison. */
function useRoute() {
  const read = () => location.hash.replace("#", "");
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  const go = (r: string) => { if (r) location.hash = r; else history.replaceState(null, "", location.pathname + location.search), setRoute(""); };
  return [route, go] as const;
}
const routeFor = (c: ConceptMeta) => `c-${String(c.num).padStart(2, "0")}`;
const conceptFromRoute = (r: string) => CONCEPTS.find((c) => routeFor(c) === r) ?? null;

/** Measures an element's content box. */
function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e!.contentRect.width, h: e!.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

export function App() {
  const store = useLabStore();
  const { state } = store;
  const [route, go] = useRoute();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("All");
  const [sort, setSort] = useState<Sort>("number");
  const [view, setView] = useState<View>("all");
  const [device, setDevice] = useState<DeviceKey>("desktop");

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let out = CONCEPTS.filter((c) => (cat === "All" || c.category === cat) && (!needle || `${c.num} ${c.name} ${c.category} ${c.desc} ${c.type.display} ${c.motion}`.toLowerCase().includes(needle)));
    if (view === "favourites") out = out.filter((c) => state.favourites.includes(c.id));
    if (view === "shortlist") out = out.filter((c) => state.shortlist.includes(c.id));
    return [...out].sort((a, b) => (sort === "number" ? a.num - b.num : sort === "name" ? a.name.localeCompare(b.name) : a.category.localeCompare(b.category) || a.num - b.num));
  }, [q, cat, sort, view, state.favourites, state.shortlist]);

  const previewing = conceptFromRoute(route);
  const selected = state.selected ? byId.get(state.selected) ?? null : null;

  return (
    <div className="lab">
      <header className="lab-top">
        <div className="lab-brand"><Mark size={30} /><div><b>PharmAxis</b><span>Design Laboratory</span></div></div>
        <div className="lab-search"><input id="lab-search" type="search" placeholder="Search concepts, styles, fonts…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search concepts" /></div>
        <nav className="lab-views" aria-label="Collections">
          {(["all", "favourites", "shortlist"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
              {v === "all" ? `All ${CONCEPTS.length}` : v === "favourites" ? `Favourites ${state.favourites.length}` : `Shortlist ${state.shortlist.length}`}
            </button>
          ))}
          <button type="button" className="lab-compare-btn" disabled={state.compare.length < 2} onClick={() => go("compare")}>Compare {state.compare.length}/4</button>
        </nav>
        <SyncBadge sync={store.sync} />
      </header>

      {selected && <SelectedBanner concept={selected} state={state} onOpen={() => go(routeFor(selected))} onClear={() => store.select(null)} />}

      <section className="lab-intro">
        <h1>{CONCEPTS.length} directions for the PharmAxis website</h1>
        <p>Every concept is a working website, not a picture. Open one to scroll it, try its demos and switch between desktop, tablet and mobile. Mark favourites, build a shortlist, compare up to four, then choose the preferred direction. Choices are saved automatically.</p>
      </section>

      <div className="lab-filters">
        <div className="lab-cats" role="group" aria-label="Filter by category">
          {["All", ...CATEGORIES].map((c) => (
            <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>
          ))}
        </div>
        <label className="lab-sort">Sort
          <select id="lab-sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="number">Concept number</option>
            <option value="category">Category</option>
            <option value="name">Name</option>
          </select>
        </label>
      </div>

      {list.length === 0 ? (
        <div className="lab-empty">
          <p>{view === "favourites" ? "No favourites yet. Tap the heart on any concept to add it." : view === "shortlist" ? "Your shortlist is empty. Add concepts with “Shortlist”." : "No concepts match this search."}</p>
          <button type="button" onClick={() => { setQ(""); setCat("All"); setView("all"); }}>Show all concepts</button>
        </div>
      ) : (
        <ul className="lab-grid">
          {list.map((c) => <Card key={c.id} c={c} state={state} store={store} onOpen={() => go(routeFor(c))} />)}
        </ul>
      )}

      <footer className="lab-foot">
        <p>Internal design-selection tool for PharmAxis. Not the public website. Sample data in product demos is illustrative.</p>
      </footer>

      {previewing && <Preview c={previewing} device={device} setDevice={setDevice} state={state} store={store} onClose={() => go("")} onNav={(d) => { const i = CONCEPTS.indexOf(previewing); go(routeFor(CONCEPTS[(i + d + CONCEPTS.length) % CONCEPTS.length]!)); }} />}
      {route === "compare" && <Compare ids={state.compare} device={device} setDevice={setDevice} state={state} store={store} onClose={() => go("")} onOpen={(c) => go(routeFor(c))} />}
    </div>
  );
}

function SyncBadge({ sync }: { sync: string }) {
  const label = sync === "synced" ? "Saved" : sync === "saving" ? "Saving…" : sync === "connecting" ? "Connecting…" : sync === "error" ? "Saved on this device only" : "Saved on this device";
  return <span className="lab-sync" data-s={sync} title="Favourites, shortlist and selection are saved automatically">{label}</span>;
}

function summary(c: ConceptMeta, state: LabState) {
  return `PharmAxis website — preferred direction: #${String(c.num).padStart(2, "0")} ${c.name} (${c.category}). ${c.desc} Type: ${c.type.display} / ${c.type.body}. Hero: ${c.hero}. Motion: ${c.motion}.${state.notes[c.id] ? ` Notes: ${state.notes[c.id]}` : ""} Shortlist: ${state.shortlist.map((id) => byId.get(id)?.name).filter(Boolean).join(", ") || "—"}.`;
}

function SelectedBanner({ concept: c, state, onOpen, onClear }: { concept: ConceptMeta; state: LabState; onOpen: () => void; onClear: () => void }) {
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(summary(c, state)); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { setCopied(false); }
  };
  return (
    <div className="lab-selected" role="status">
      <span className="lab-sel-swatch" style={{ background: `linear-gradient(135deg, ${c.palette.join(", ")})` }} />
      <div className="lab-sel-copy">
        <span>Preferred direction</span>
        <b>#{String(c.num).padStart(2, "0")} {c.name}</b>
        {state.selectedAt && <small>Chosen {new Date(state.selectedAt).toLocaleString()}</small>}
      </div>
      <div className="lab-sel-actions">
        <button type="button" onClick={onOpen}>Open</button>
        <button type="button" onClick={copy}>{copied ? "Copied" : "Copy summary"}</button>
        {confirm ? (
          <><button type="button" className="danger" onClick={() => { onClear(); setConfirm(false); }}>Clear selection</button><button type="button" onClick={() => setConfirm(false)}>Keep</button></>
        ) : <button type="button" onClick={() => setConfirm(true)}>Change…</button>}
      </div>
      <p className="lab-sel-text" aria-label="Selection summary">{summary(c, state)}</p>
    </div>
  );
}

/** Live, frozen thumbnail of a concept, mounted only once the card is near the viewport. */
function Thumb({ c }: { c: ConceptMeta }) {
  const [ref, size] = useSize<HTMLDivElement>();
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e!.isIntersecting && (setNear(true), io.disconnect()), { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  const W = 1280, H = 800;
  const scale = size.w ? size.w / W : 0.25;
  return (
    <div ref={ref} className="lab-thumb" style={{ background: c.bg }}>
      {near && size.w > 0 ? <Stage concept={c} width={W} height={H} scale={scale} still /> : <div className="lab-thumb-ph" style={{ background: `linear-gradient(135deg, ${c.palette.slice(0, 3).join(", ")})` }} />}
    </div>
  );
}

function Card({ c, state, store, onOpen }: { c: ConceptMeta; state: LabState; store: ReturnType<typeof useLabStore>; onOpen: () => void }) {
  const fav = state.favourites.includes(c.id);
  const short = state.shortlist.includes(c.id);
  const cmp = state.compare.includes(c.id);
  const isSel = state.selected === c.id;
  return (
    <li className="lab-card" data-selected={isSel ? "1" : "0"}>
      <button type="button" className="lab-card-open" onClick={onOpen} aria-label={`Open concept ${c.num}, ${c.name}`}>
        <Thumb c={c} />
        <span className="lab-card-hover">Open live preview</span>
      </button>
      <div className="lab-card-body">
        <div className="lab-card-head">
          <span className="lab-num">#{String(c.num).padStart(2, "0")}</span>
          <h2>{c.name}</h2>
          {isSel && <span className="lab-badge">Selected</span>}
          <button type="button" className="lab-heart" aria-pressed={fav} onClick={() => store.toggle("favourites", c.id)} aria-label={fav ? `Remove ${c.name} from favourites` : `Add ${c.name} to favourites`}>{fav ? "♥" : "♡"}</button>
        </div>
        <p className="lab-cat">{c.category} · {c.type.display}</p>
        <p className="lab-desc">{c.desc}</p>
        <div className="lab-swatches" aria-hidden="true">{c.palette.map((p) => <i key={p} style={{ background: p }} />)}</div>
        <div className="lab-card-actions">
          <button type="button" aria-pressed={short} onClick={() => store.toggle("shortlist", c.id)}>{short ? "✓ Shortlisted" : "Shortlist"}</button>
          <button type="button" aria-pressed={cmp} onClick={() => store.toggleCompare(c.id)}>{cmp ? "✓ Comparing" : "Compare"}</button>
          <button type="button" className="primary" onClick={onOpen}>Preview</button>
        </div>
      </div>
    </li>
  );
}

function DeviceSwitch({ device, setDevice }: { device: DeviceKey; setDevice: (d: DeviceKey) => void }) {
  return (
    <div className="lab-devices" role="radiogroup" aria-label="Preview size">
      {(Object.keys(DEVICES) as DeviceKey[]).map((d) => (
        <button key={d} type="button" role="radio" aria-checked={device === d} onClick={() => setDevice(d)}>{DEVICES[d].label}<small>{DEVICES[d].w}</small></button>
      ))}
    </div>
  );
}

function Preview({ c, device, setDevice, state, store, onClose, onNav }: { c: ConceptMeta; device: DeviceKey; setDevice: (d: DeviceKey) => void; state: LabState; store: ReturnType<typeof useLabStore>; onClose: () => void; onNav: (d: number) => void }) {
  const [area, size] = useSize<HTMLDivElement>();
  const [info, setInfo] = useState(false);
  const d = DEVICES[device];
  const fit = size.w ? Math.min(1, (size.w - 24) / d.w, (size.h - 24) / d.h) : 0.5;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.(".stage-scroll, input, textarea, select")) return;
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") onNav(1);
      if (e.key === "ArrowLeft") onNav(-1);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [onClose, onNav]);
  const fav = state.favourites.includes(c.id), short = state.shortlist.includes(c.id), isSel = state.selected === c.id;
  return (
    <div className="lab-preview" role="dialog" aria-modal="true" aria-label={`Concept ${c.num}: ${c.name}`}>
      <div className="lab-pv-bar">
        <button type="button" onClick={onClose} className="lab-pv-back">← Gallery</button>
        <div className="lab-pv-nav">
          <button type="button" onClick={() => onNav(-1)} aria-label="Previous concept">‹</button>
          <div className="lab-pv-title"><span>#{String(c.num).padStart(2, "0")} · {c.category}</span><b>{c.name}</b></div>
          <button type="button" onClick={() => onNav(1)} aria-label="Next concept">›</button>
        </div>
        <DeviceSwitch device={device} setDevice={setDevice} />
        <div className="lab-pv-actions">
          <button type="button" aria-pressed={info} onClick={() => setInfo((x) => !x)}>Details</button>
          <button type="button" aria-pressed={fav} onClick={() => store.toggle("favourites", c.id)}>{fav ? "♥ Favourite" : "♡ Favourite"}</button>
          <button type="button" aria-pressed={short} onClick={() => store.toggle("shortlist", c.id)}>{short ? "✓ Shortlisted" : "Shortlist"}</button>
          <button type="button" className="primary" aria-pressed={isSel} onClick={() => store.select(isSel ? null : c.id)}>{isSel ? "★ Preferred direction" : "Choose this direction"}</button>
        </div>
      </div>
      <div className="lab-pv-main">
        <div className="lab-pv-area" ref={area}>
          {size.w > 0 && (
            <div className="lab-device" data-device={device}>
              <Stage key={`${c.id}-${device}`} concept={c} width={d.w} height={d.h} scale={fit} label={`${c.name} at ${d.w}×${d.h}`} />
              <span className="lab-device-cap">{d.label} · {d.w}×{d.h}{fit < 1 ? ` · shown at ${Math.round(fit * 100)}%` : ""}</span>
            </div>
          )}
        </div>
        {info && (
          <aside className="lab-pv-info">
            <p className="lab-desc">{c.desc}</p>
            <dl>
              <div><dt>Typography</dt><dd>{c.type.display} / {c.type.body}</dd></div>
              <div><dt>Hero</dt><dd>{c.hero}</dd></div>
              <div><dt>Navigation</dt><dd>{c.nav}</dd></div>
              <div><dt>Motion</dt><dd>{c.motion}</dd></div>
              <div><dt>Palette</dt><dd className="lab-swatches">{c.palette.map((p) => <i key={p} style={{ background: p }} title={p} />)}</dd></div>
            </dl>
            <label className="lab-note">Your notes
              <textarea id={`note-${c.id}`} rows={4} value={state.notes[c.id] ?? ""} onChange={(e) => store.setNote(c.id, e.target.value)} placeholder="What works, what to change…" />
            </label>
          </aside>
        )}
      </div>
    </div>
  );
}

function Compare({ ids, device, setDevice, state, store, onClose, onOpen }: { ids: string[]; device: DeviceKey; setDevice: (d: DeviceKey) => void; state: LabState; store: ReturnType<typeof useLabStore>; onClose: () => void; onOpen: (c: ConceptMeta) => void }) {
  const items = ids.map((id) => byId.get(id)).filter(Boolean) as ConceptMeta[];
  const [area, size] = useSize<HTMLDivElement>();
  const d = DEVICES[device];
  const colW = items.length ? (size.w - 16 * (items.length - 1)) / items.length : 0;
  const scale = colW > 0 ? Math.min(1, colW / d.w, (size.h - 250) / d.h) : 0.3;
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && !(e.target as HTMLElement)?.closest?.(".stage-scroll") && onClose();
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div className="lab-preview lab-compare" role="dialog" aria-modal="true" aria-label="Compare concepts">
      <div className="lab-pv-bar">
        <button type="button" onClick={onClose} className="lab-pv-back">← Gallery</button>
        <div className="lab-pv-title"><span>Side by side</span><b>Comparing {items.length} concepts</b></div>
        <DeviceSwitch device={device} setDevice={setDevice} />
        <div className="lab-pv-actions"><button type="button" onClick={() => { store.clearCompare(); onClose(); }}>Clear comparison</button></div>
      </div>
      {items.length < 2 ? (
        <div className="lab-empty"><p>Choose at least two concepts with “Compare” in the gallery.</p><button type="button" onClick={onClose}>Back to gallery</button></div>
      ) : (
        <div className="lab-cmp-grid" ref={area} style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
          {size.w > 0 && items.map((c) => {
            const isSel = state.selected === c.id;
            return (
              <div key={c.id} className="lab-cmp-col">
                <div className="lab-cmp-head">
                  <div><span className="lab-num">#{String(c.num).padStart(2, "0")}</span> <b>{c.name}</b></div>
                  <div className="lab-cmp-actions">
                    <button type="button" onClick={() => onOpen(c)}>Open</button>
                    <button type="button" className="primary" aria-pressed={isSel} onClick={() => store.select(isSel ? null : c.id)}>{isSel ? "★ Preferred" : "Choose"}</button>
                    <button type="button" onClick={() => store.toggleCompare(c.id)} aria-label={`Remove ${c.name} from comparison`}>✕</button>
                  </div>
                </div>
                <Stage key={`${c.id}-${device}`} concept={c} width={d.w} height={d.h} scale={scale} label={`${c.name} at ${d.w}px`} />
                <dl className="lab-cmp-attrs">
                  <div><dt>Visual identity</dt><dd>{c.category}</dd></div>
                  <div><dt>Typography</dt><dd>{c.type.display} / {c.type.body}</dd></div>
                  <div><dt>Colour</dt><dd className="lab-swatches">{c.palette.map((p) => <i key={p} style={{ background: p }} title={p} />)}</dd></div>
                  <div><dt>Hero</dt><dd>{c.hero}</dd></div>
                  <div><dt>Navigation</dt><dd>{c.nav}</dd></div>
                  <div><dt>Motion</dt><dd>{c.motion}</dd></div>
                </dl>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
