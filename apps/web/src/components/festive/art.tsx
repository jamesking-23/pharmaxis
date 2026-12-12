import type { CSSProperties } from "react";
import { FESTIVE_ART, type ArtShape, type FestiveArtName } from "@pharmaxis/core";

/** Inline SVG for a shared festive art (same drawings as the Android app). */
export function ArtSvg({ name, className, style }: { name: FestiveArtName; className?: string; style?: CSSProperties }) {
  const art = FESTIVE_ART[name];
  return (
    <svg viewBox={`0 0 ${art.w} ${art.h}`} className={className} style={style} aria-hidden focusable="false">
      {art.shapes.map((sh, i) => shape(sh, i))}
    </svg>
  );
}

function shape(sh: ArtShape, key: number) {
  const paint = sh.k === "t" ? {} : { fill: sh.f ?? "none", stroke: sh.s, strokeWidth: sh.s ? (sh.w ?? 1) : undefined, opacity: sh.o, transform: sh.tf };
  if (sh.k === "p") return <path key={key} d={sh.d} {...paint} strokeLinecap={sh.cap ?? "round"} strokeLinejoin="round" strokeDasharray={sh.dash} />;
  if (sh.k === "c") return <circle key={key} cx={sh.cx} cy={sh.cy} r={sh.r} {...paint} />;
  if (sh.k === "r") return <rect key={key} x={sh.x} y={sh.y} width={sh.width} height={sh.height} rx={sh.rx} {...paint} />;
  return (
    <text key={key} x={sh.x} y={sh.y} fontSize={sh.size} fill={sh.f} fontWeight={sh.weight} textAnchor="middle" transform={sh.tf}>
      {sh.text}
    </text>
  );
}
