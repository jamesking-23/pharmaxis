import { DEMO_PRODUCTS } from "../content";
import { Mark } from "../kit";
import { usePointer } from "../runtime";
import "./holo.css";

const ugx = (n: number) => `UGX ${n.toLocaleString("en-US")}`;

/** Holographic product record that tilts toward the pointer (sample data). */
export function HoloCard({ mark = { bg: "#1b1640", fg: "#fff", accent: "#c4b5fd" } }: { mark?: { bg: string; fg: string; accent: string } }) {
  const [ref, pt] = usePointer<HTMLDivElement>();
  const p = DEMO_PRODUCTS[0]!;
  return (
    <div ref={ref} className="c10-stage">
      <div className="c10-card" style={{ transform: `rotateY(${pt.x * 16}deg) rotateX(${-pt.y * 12}deg)`, "--hx": `${50 + pt.x * 40}%`, "--hy": `${50 + pt.y * 40}%` } as React.CSSProperties}>
        <div className="c10-foil" />
        <div className="c10-card-in">
          <div className="c10-card-top"><Mark size={30} {...mark} /><span>Product record</span></div>
          <div className="c10-pill" aria-hidden="true"><i /></div>
          <h3>{p.name}</h3>
          <dl>
            <div><dt>Batch</dt><dd>{p.batch}</dd></div>
            <div><dt>Expiry</dt><dd>{p.expiry}</dd></div>
            <div><dt>On hand</dt><dd>{p.stock.toLocaleString()} {p.unit}s</dd></div>
            <div><dt>Price</dt><dd>{ugx(p.price)}</dd></div>
          </dl>
          <p className="c10-sample">Sample record</p>
        </div>
      </div>
    </div>
  );
}
