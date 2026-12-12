import type { CSSProperties } from "react";
import type { FestiveEffect } from "./samples";

/*
 * Decorative layers for the festive banner. Pure CSS/SVG, deterministic (no Math.random in
 * render, so server and client agree), pointer-events: none, clipped to the banner, and frozen
 * by `prefers-reduced-motion` (see globals.css, .fx-*).
 */

/** Deterministic pseudo-random sequence in [0, 1). */
function seq(n: number, seed: number) {
  let x = seed;
  return Array.from({ length: n }, () => {
    x = (x * 9301 + 49297) % 233280;
    return x / 233280;
  });
}

const layer: CSSProperties = { position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden" };

function Snow({ colors }: { colors: string[] }) {
  const r = seq(66, 7);
  return (
    <div style={layer} aria-hidden>
      {Array.from({ length: 22 }, (_, i) => {
        const size = 2 + r[i * 3]! * 3;
        return (
          <span
            key={i}
            className="fx-fall"
            style={{ position: "absolute", top: -8, left: `${r[i * 3 + 1]! * 100}%`, width: size, height: size, borderRadius: 9, background: colors[i % colors.length], opacity: 0.55 + r[i * 3 + 2]! * 0.35, animationDuration: `${7 + r[i * 3 + 2]! * 7}s`, animationDelay: `${-r[i * 3]! * 12}s`, ["--dx" as string]: `${(r[i * 3 + 1]! - 0.5) * 40}px` }}
          />
        );
      })}
    </div>
  );
}

function Flakes({ color }: { color: string }) {
  const r = seq(24, 3);
  return (
    <div style={layer} aria-hidden>
      {Array.from({ length: 8 }, (_, i) => (
        <svg key={i} viewBox="0 0 24 24" width={10 + r[i * 3]! * 14} height={10 + r[i * 3]! * 14} className="fx-fall fx-spin" style={{ position: "absolute", top: -20, left: `${8 + r[i * 3 + 1]! * 84}%`, opacity: 0.35, animationDuration: `${11 + r[i * 3 + 2]! * 8}s`, animationDelay: `${-r[i * 3 + 2]! * 14}s`, ["--dx" as string]: "14px" }}>
          <g stroke={color} strokeWidth="1.6" strokeLinecap="round" fill="none">
            <path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7" />
            <path d="M12 5l-2-2M12 5l2-2M12 19l-2 2M12 19l2 2" />
          </g>
        </svg>
      ))}
    </div>
  );
}

function Lights({ colors }: { colors: string[] }) {
  const n = 18;
  return (
    <div style={{ ...layer, height: 22, bottom: "auto" }} aria-hidden>
      <svg width="100%" height="22" preserveAspectRatio="none" viewBox="0 0 100 22" style={{ position: "absolute", inset: 0 }}>
        <path d="M0 3 Q 5.5 10 11 3 T 22 3 T 33 3 T 44 3 T 55 3 T 66 3 T 77 3 T 88 3 T 99 3 T 110 3" fill="none" stroke="rgba(60,50,30,.35)" strokeWidth=".5" vectorEffect="non-scaling-stroke" />
      </svg>
      {Array.from({ length: n }, (_, i) => {
        const x = (i + 0.5) * (100 / n);
        const dip = Math.abs(Math.sin(((x % 11) / 11) * Math.PI)) * 6;
        return (
          <span key={i} className="fx-twinkle" style={{ position: "absolute", left: `${x}%`, top: 3 + dip, width: 6, height: 8, marginLeft: -3, borderRadius: "50% 50% 50% 50% / 60% 60% 40% 40%", background: colors[i % colors.length], boxShadow: `0 0 8px 2px ${colors[i % colors.length]}88`, animationDelay: `${(i % 5) * 0.35}s`, animationDuration: `${1.8 + (i % 3) * 0.6}s` }} />
        );
      })}
    </div>
  );
}

function Sparkles({ colors }: { colors: string[] }) {
  const r = seq(36, 11);
  return (
    <div style={layer} className="max-sm:hidden" aria-hidden>
      {Array.from({ length: 9 }, (_, i) => {
        const s = 7 + r[i * 4]! * 9;
        return (
          <svg key={i} viewBox="0 0 20 20" width={s} height={s} className="fx-twinkle" style={{ position: "absolute", left: `${74 + r[i * 4 + 1]! * 23}%`, top: `${10 + r[i * 4 + 2]! * 72}%`, animationDelay: `${r[i * 4 + 3]! * 3}s`, animationDuration: `${2.4 + r[i * 4]! * 2}s` }}>
            <path d="M10 0 C11 7 13 9 20 10 C13 11 11 13 10 20 C9 13 7 11 0 10 C7 9 9 7 10 0Z" fill={colors[i % colors.length]} />
          </svg>
        );
      })}
    </div>
  );
}

function Stars({ colors }: { colors: string[] }) {
  const r = seq(90, 5);
  return (
    <div style={layer} aria-hidden>
      {Array.from({ length: 30 }, (_, i) => {
        const s = 1 + r[i * 3]! * 2.2;
        return <span key={i} className="fx-twinkle" style={{ position: "absolute", left: `${r[i * 3 + 1]! * 100}%`, top: `${r[i * 3 + 2]! * 100}%`, width: s, height: s, borderRadius: 4, background: colors[i % colors.length], boxShadow: `0 0 4px ${colors[i % colors.length]}`, animationDelay: `${r[i * 3]! * 4}s`, animationDuration: `${2 + r[i * 3 + 1]! * 3}s` }} />;
      })}
    </div>
  );
}

function Confetti({ colors }: { colors: string[] }) {
  const r = seq(72, 13);
  return (
    <div style={layer} aria-hidden>
      {Array.from({ length: 18 }, (_, i) => (
        <span
          key={i}
          className="fx-fall fx-spin"
          style={{ position: "absolute", top: -10, left: `${r[i * 4]! * 100}%`, width: 4 + r[i * 4 + 1]! * 4, height: 7 + r[i * 4 + 2]! * 5, borderRadius: 1.5, background: colors[i % colors.length], opacity: 0.8, animationDuration: `${6 + r[i * 4 + 3]! * 6}s`, animationDelay: `${-r[i * 4 + 2]! * 10}s`, ["--dx" as string]: `${(r[i * 4 + 1]! - 0.5) * 60}px` }}
        />
      ))}
    </div>
  );
}

function Shimmer() {
  return (
    <div style={layer} aria-hidden>
      <span className="fx-shimmer" style={{ position: "absolute", top: 0, bottom: 0, width: "35%", background: "linear-gradient(100deg,transparent 0%,rgba(232,207,143,.18) 45%,rgba(255,247,214,.32) 50%,rgba(232,207,143,.18) 55%,transparent 100%)" }} />
    </div>
  );
}

function Glow({ color }: { color: string }) {
  return (
    <div style={layer} aria-hidden>
      <span className="fx-pulse" style={{ position: "absolute", right: "-6%", top: "-60%", width: "45%", height: "220%", borderRadius: "50%", background: `radial-gradient(closest-side, ${color}40, transparent)` }} />
    </div>
  );
}

function Garland({ colors }: { colors: string[] }) {
  const n = 14;
  return (
    <div style={{ ...layer, height: 30, bottom: "auto" }} aria-hidden>
      <svg width="100%" height="14" preserveAspectRatio="none" viewBox="0 0 100 14" style={{ position: "absolute", inset: 0 }}>
        <path d="M0 2 Q 3.6 12 7.1 2 T 14.3 2 T 21.4 2 T 28.6 2 T 35.7 2 T 42.9 2 T 50 2 T 57.1 2 T 64.3 2 T 71.4 2 T 78.6 2 T 85.7 2 T 92.9 2 T 100 2" fill="none" stroke="#2f6b3f" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" opacity=".65" />
      </svg>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="fx-swing" style={{ position: "absolute", left: `${(i + 0.5) * (100 / n)}%`, top: 6, width: 1, height: 10 + (i % 3) * 4, background: "rgba(60,60,40,.35)", transformOrigin: "top center", animationDelay: `${(i % 4) * 0.4}s` }}>
          <span style={{ position: "absolute", bottom: -9, left: -4.5, width: 10, height: 10, borderRadius: 10, background: `radial-gradient(circle at 35% 30%, #ffffffcc 0 18%, ${colors[i % colors.length]} 45%)` }} />
        </span>
      ))}
    </div>
  );
}

function Streamers({ colors }: { colors: string[] }) {
  return (
    <div style={layer} aria-hidden>
      <svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 40" style={{ position: "absolute", inset: 0, opacity: 0.55 }}>
        {colors.slice(0, 4).map((c, i) => (
          <path key={i} className="fx-wave" style={{ animationDelay: `${i * 0.5}s` }} d={`M${55 + i * 11} -2 C ${50 + i * 11} 10, ${64 + i * 11} 20, ${56 + i * 11} 42`} fill="none" stroke={c} strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
    </div>
  );
}

function Ribbon() {
  return (
    <div style={layer} aria-hidden>
      <span style={{ position: "absolute", top: 0, bottom: 0, right: "16%", width: 14, background: "linear-gradient(90deg,#991b1b,#dc2626 50%,#991b1b)" }} />
      <svg viewBox="0 0 60 40" width="58" height="38" style={{ position: "absolute", top: -4, right: "calc(16% - 22px)" }}>
        <path d="M30 18 C 18 2, 2 6, 8 18 C 12 26, 24 22, 30 18Z" fill="#dc2626" />
        <path d="M30 18 C 42 2, 58 6, 52 18 C 48 26, 36 22, 30 18Z" fill="#b91c1c" />
        <path d="M27 18 L 20 36 L 26 33 L 29 38 L 30 20Z" fill="#991b1b" />
        <path d="M33 18 L 40 36 L 34 33 L 31 38 L 30 20Z" fill="#7f1d1d" />
        <circle cx="30" cy="18" r="4.5" fill="#ef4444" />
      </svg>
    </div>
  );
}

function Hills({ trees }: { trees: boolean }) {
  return (
    <div style={layer} aria-hidden>
      <svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 400 100" style={{ position: "absolute", inset: 0 }}>
        <path d="M0 78 C 60 58, 120 70, 190 62 S 320 48, 400 66 L400 100 L0 100Z" fill="rgba(255,255,255,.06)" />
        <path d="M0 88 C 80 74, 150 86, 230 78 S 340 70, 400 82 L400 100 L0 100Z" fill="rgba(255,255,255,.1)" />
        {trees &&
          [250, 268, 290, 318, 342, 365].map((x, i) => (
            <path key={x} d={`M${x} ${84 - (i % 2) * 6} l 8 -${18 + (i % 3) * 5} l 8 ${18 + (i % 3) * 5}Z`} fill="rgba(255,255,255,.13)" />
          ))}
      </svg>
    </div>
  );
}

function Skyline() {
  const blocks = [[230, 30], [246, 46], [262, 24], [276, 54], [294, 34], [310, 42], [326, 28], [342, 50], [360, 32], [376, 40]];
  return (
    <div style={layer} aria-hidden>
      <svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 400 100" style={{ position: "absolute", inset: 0 }}>
        {blocks.map(([x, h]) => <rect key={x} x={x} y={100 - h!} width="14" height={h} fill="rgba(255,255,255,.1)" />)}
      </svg>
    </div>
  );
}

export function FestiveEffects({ effects, colors }: { effects: FestiveEffect[]; colors: string[] }) {
  return (
    <>
      {effects.map((e) => {
        switch (e) {
          case "snow": return <Snow key={e} colors={colors} />;
          case "flakes": return <Flakes key={e} color={colors[0]!} />;
          case "lights": return <Lights key={e} colors={colors} />;
          case "sparkles": return <Sparkles key={e} colors={colors} />;
          case "stars": return <Stars key={e} colors={colors} />;
          case "confetti": return <Confetti key={e} colors={colors} />;
          case "shimmer": return <Shimmer key={e} />;
          case "glow": return <Glow key={e} color={colors[0]!} />;
          case "garland": return <Garland key={e} colors={colors} />;
          case "streamers": return <Streamers key={e} colors={colors} />;
          case "ribbon": return <Ribbon key={e} />;
          case "hills": return <Hills key={e} trees />;
          case "skyline": return <Skyline key={e} />;
        }
      })}
    </>
  );
}
