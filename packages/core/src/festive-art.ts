import type { HolidaySeason } from "./holiday";

/*
 * Festive illustrations as plain shape data, so the web (React DOM <svg>) and Android
 * (react-native-svg) draw exactly the same pictures. Coordinates are in each art's viewBox.
 */

export type ArtShape =
  | { k: "p"; d: string; f?: string; s?: string; w?: number; dash?: string; cap?: "round" | "butt"; o?: number; tf?: string }
  | { k: "c"; cx: number; cy: number; r: number; f?: string; s?: string; w?: number; o?: number; tf?: string }
  | { k: "r"; x: number; y: number; width: number; height: number; rx?: number; f?: string; s?: string; w?: number; o?: number; tf?: string }
  | { k: "t"; x: number; y: number; text: string; size: number; f: string; weight?: number; tf?: string };

export interface Art {
  w: number;
  h: number;
  shapes: ArtShape[];
}

const P = (d: string, o: Omit<Extract<ArtShape, { k: "p" }>, "k" | "d"> = {}): ArtShape => ({ k: "p", d, ...o });
const C = (cx: number, cy: number, r: number, o: Omit<Extract<ArtShape, { k: "c" }>, "k" | "cx" | "cy" | "r"> = {}): ArtShape => ({ k: "c", cx, cy, r, ...o });
const R = (x: number, y: number, width: number, height: number, o: Omit<Extract<ArtShape, { k: "r" }>, "k" | "x" | "y" | "width" | "height"> = {}): ArtShape => ({ k: "r", x, y, width, height, ...o });

/** Put a whole art at (x, y) scaled by s inside another art. */
function place(art: Art, x: number, y: number, s = 1): ArtShape[] {
  return art.shapes.map((sh) => ({ ...sh, tf: `translate(${x} ${y}) scale(${s})${sh.tf ? ` ${sh.tf}` : ""}` }));
}

function starPath(cx: number, cy: number, R1: number, r1: number) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 ? r1 : R1;
    return `${(cx + Math.cos(a) * rad).toFixed(2)} ${(cy + Math.sin(a) * rad).toFixed(2)}`;
  });
  return `M${pts.join("L")}Z`;
}

const SPARK = "M10 0C11 7 13 9 20 10C13 11 11 13 10 20C9 13 7 11 0 10C7 9 9 7 10 0Z";
const spark = (x: number, y: number, s: number, f: string): ArtShape => P(SPARK, { f, tf: `translate(${x} ${y}) scale(${s})` });

const holly: Art = {
  w: 48, h: 48,
  shapes: [
    P("M24 25C20 19 14 17 5 16c2 3 1 5 3 6-1 2 0 4 3 4 0 2 2 4 5 3 1 2 4 1 8-4z", { f: "#15803d" }),
    P("M24 25c4-6 10-8 19-9-2 3-1 5-3 6 1 2 0 4-3 4 0 2-2 4-5 3-1 2-4 1-8-4z", { f: "#166534" }),
    P("M24 25C18 21 12 19 7 17", { s: "#86efac", w: 1, o: 0.6 }),
    P("M24 25c6-4 12-6 17-8", { s: "#86efac", w: 1, o: 0.6 }),
    C(20, 28, 4.2, { f: "#dc2626" }), C(28, 28, 4.2, { f: "#b91c1c" }), C(24, 33, 4.2, { f: "#ef4444" }),
    C(18.8, 26.6, 1.2, { f: "#fff", o: 0.7 }), C(26.8, 26.6, 1.2, { f: "#fff", o: 0.6 }), C(22.8, 31.6, 1.2, { f: "#fff", o: 0.7 }),
  ],
};

const candyCane: Art = {
  w: 48, h: 48,
  shapes: [
    P("M29 44V17a7 7 0 0 0-14 0v3", { s: "#e7c3c3", w: 9 }),
    P("M29 44V17a7 7 0 0 0-14 0v3", { s: "#ffffff", w: 7 }),
    P("M29 44V17a7 7 0 0 0-14 0v3", { s: "#dc2626", w: 7, dash: "3.5 3.5", cap: "butt" }),
  ],
};

const bow: Art = {
  w: 48, h: 48,
  shapes: [
    P("M24 20C14 6 1 10 6 20c3 7 13 4 18 0z", { f: "#dc2626" }),
    P("M24 20c10-14 23-10 18 0-3 7-13 4-18 0z", { f: "#b91c1c" }),
    P("M22 20l-6 16 5-2 3 5 1-17z", { f: "#991b1b" }),
    P("M26 20l6 16-5-2-3 5-1-17z", { f: "#7f1d1d" }),
    C(24, 20, 4, { f: "#ef4444" }),
    P("M10 15c2-2 5-2 8 1", { s: "#fff", w: 1.4, o: 0.45 }),
  ],
};

const gift = (box: string, lid: string, ribbon: string): Art => ({
  w: 48, h: 48,
  shapes: [
    R(9, 22, 30, 21, { rx: 2, f: box }),
    R(7, 16, 34, 8, { rx: 2, f: lid }),
    R(21, 16, 6, 27, { f: ribbon }),
    P("M24 16c-3-7-11-8-11-3 0 3 5 4 11 3z", { f: ribbon }),
    P("M24 16c3-7 11-8 11-3 0 3-5 4-11 3z", { f: ribbon }),
    C(24, 16, 2.4, { f: ribbon, s: lid, w: 0.6 }),
    R(11, 25, 3, 16, { rx: 1.5, f: "#fff", o: 0.16 }),
  ],
});

const tree: Art = {
  w: 48, h: 48,
  shapes: [
    R(21, 38, 6, 7, { rx: 1, f: "#92400e" }),
    P("M24 20L42 39H6z", { f: "#166534" }),
    P("M24 13L39 31H9z", { f: "#15803d" }),
    P("M24 7L35 22H13z", { f: "#16a34a" }),
    P("M14 29Q24 33 34 28", { s: "#fde68a", w: 1 }),
    P("M17 20Q24 23 31 19", { s: "#fde68a", w: 1 }),
    C(18, 34, 2, { f: "#dc2626" }), C(30, 35, 2, { f: "#f5d77b" }), C(24, 27, 1.8, { f: "#ef4444" }),
    C(19.5, 25, 1.6, { f: "#fde68a" }), C(29, 27.5, 1.6, { f: "#60a5fa" }), C(26, 18, 1.5, { f: "#fde68a" }),
    P(starPath(24, 6, 5, 2.2), { f: "#f5c542", s: "#c9a85c", w: 0.6 }),
  ],
};

const snowGlobe: Art = {
  w: 48, h: 48,
  shapes: [
    P("M12 44l3-8h18l3 8z", { f: "#b45309" }),
    R(14, 34, 20, 3, { rx: 1.5, f: "#92400e" }),
    C(24, 20, 15, { f: "#e0f2fe", s: "#93c5fd", w: 1.5 }),
    P("M10.2 25Q24 30 37.8 25A15 15 0 0 1 10.2 25z", { f: "#ffffff" }),
    C(24, 25, 4.5, { f: "#fff", s: "#cbd5e1", w: 0.8 }),
    C(24, 18.5, 3.2, { f: "#fff", s: "#cbd5e1", w: 0.8 }),
    R(21.6, 13.4, 4.8, 2.8, { rx: 0.5, f: "#1f2937" }),
    P("M24 18.7l2.6.6-2.6.5z", { f: "#f97316" }),
    C(16, 13, 0.9, { f: "#fff", s: "#93c5fd", w: 0.4 }), C(31, 12, 0.9, { f: "#fff", s: "#93c5fd", w: 0.4 }), C(33, 19, 0.8, { f: "#fff", s: "#93c5fd", w: 0.4 }),
    C(15, 21, 0.8, { f: "#fff", s: "#93c5fd", w: 0.4 }), C(28, 9, 0.8, { f: "#fff", s: "#93c5fd", w: 0.4 }),
    P("M14 14a11 11 0 0 1 6-6", { s: "#fff", w: 2, o: 0.85 }),
  ],
};

const stocking: Art = {
  w: 48, h: 48,
  shapes: [
    P("M17 10h13v17c0 1 1 2 2 2h4c4 0 6 3 6 6s-3 7-7 7H25c-5 0-8-4-8-9z", { f: "#dc2626" }),
    P("M36 29c4 0 6 3 6 6s-3 7-7 7h-2c3-2 4-8 3-13z", { f: "#b91c1c" }),
    P("M17 33c0 5 3 9 8 9h2c-4-2-6-6-6-9z", { f: "#b91c1c" }),
    P("M17 18h13", { s: "#16a34a", w: 2.2, cap: "butt" }),
    P("M17 23h13", { s: "#fff", w: 2, cap: "butt" }),
    R(15, 5, 17, 7, { rx: 2, f: "#fff", s: "#e5e7eb", w: 0.8 }),
    P("M30 5c0-3 4-3 4 0", { s: "#b91c1c", w: 1.5 }),
  ],
};

const glass = (tf: string): ArtShape[] =>
  [
    P("M-6 0h12l-1.5 12a4.5 4.5 0 0 1-9 0z", { f: "#fff7d6", s: "#a8843f", w: 1.2 }),
    P("M-5.4 4h10.8l-1 8a4.4 4.4 0 0 1-8.8 0z", { f: "#f5d77b" }),
    P("M0 16.5v10", { s: "#a8843f", w: 1.4 }),
    P("M-4.5 27h9", { s: "#a8843f", w: 1.6 }),
    C(-1.5, 8, 0.8, { f: "#fff" }), C(1.8, 10.5, 0.7, { f: "#fff" }), C(0.2, 6, 0.6, { f: "#fff" }),
  ].map((s) => ({ ...s, tf }));

const champagne: Art = {
  w: 48, h: 48,
  shapes: [...glass("translate(17 12) rotate(-16)"), ...glass("translate(31 12) rotate(16)"), spark(19, 1, 0.5, "#f5c542"), C(14, 6, 1, { f: "#ec4899" }), C(35, 5, 1, { f: "#06b6d4" })],
};

const clock: Art = {
  w: 48, h: 48,
  shapes: [
    P("M12 11l5 5M36 11l-5 5", { s: "#f59e0b", w: 3.4 }),
    C(24, 26, 17, { f: "#fff", s: "#f59e0b", w: 3 }),
    C(24, 26, 13.5, { s: "#fde68a", w: 1 }),
    P("M24 12.5v3M37.5 26h-3M24 39.5v-3M10.5 26h3", { s: "#1f2937", w: 1.8 }),
    P("M24 26l-1.6-8.5", { s: "#1f2937", w: 2.6 }),
    P("M24 26l-1-12", { s: "#1f2937", w: 1.6 }),
    C(24, 26, 1.8, { f: "#dc2626" }),
  ],
};

const partyPopper: Art = {
  w: 48, h: 48,
  shapes: [
    P("M8 42l8-20 12 12z", { f: "#8b5cf6" }),
    P("M11.2 34L16 38.8", { s: "#fde68a", w: 2.2, cap: "butt" }),
    P("M13.6 28L22 36.4", { s: "#ec4899", w: 2.2, cap: "butt" }),
    P("M30 8l3 1-1 3-3-1z", { f: "#f59e0b" }),
    C(38, 14, 2, { f: "#06b6d4" }),
    P("M36 25l4-2", { s: "#ec4899", w: 2 }),
    P("M23 13c2-2 4 0 6-2", { s: "#22c55e", w: 1.8 }),
    C(42, 31, 1.6, { f: "#f59e0b" }),
    P("M31 18l2 4", { s: "#8b5cf6", w: 2 }),
    C(21, 6, 1.5, { f: "#ec4899" }),
    P("M27 22c4-4 8-2 11-6", { s: "#f59e0b", w: 1.6 }),
  ],
};

const partyHat = (a: string, b: string, pom: string): Art => ({
  w: 48, h: 48,
  shapes: [
    P("M24 6L38 40H10z", { f: a }),
    C(22, 21, 2, { f: b }), C(28, 29, 2, { f: b }), C(19, 33, 2, { f: b }), C(25.5, 14, 1.6, { f: b }), C(31, 36, 1.6, { f: b }),
    P("M9 40h30", { s: b, w: 3.2 }),
    C(24, 6, 4.2, { f: pom }),
  ],
});

const santaHat: Art = {
  w: 48, h: 48,
  shapes: [
    P("M10 34C12 18 22 8 34 10c4 1 6 5 6 10l-4 2c0-4-2-6-5-6-7 0-11 8-12 18z", { f: "#dc2626" }),
    P("M18 33c1-8 5-14 10-17", { s: "#b91c1c", w: 3, o: 0.55 }),
    R(7, 31, 27, 8, { rx: 4, f: "#fff", s: "#e5e7eb", w: 0.8 }),
    C(38, 23, 4.5, { f: "#fff", s: "#e5e7eb", w: 0.8 }),
  ],
};

const star = (f: string, s: string): Art => ({
  w: 48, h: 48,
  shapes: [P(starPath(24, 25, 19, 8.2), { f, s, w: 1.4 }), P(starPath(22, 22, 7, 3), { f: "#fff", o: 0.35 }), spark(36, 3, 0.45, f)],
});

const firework = (colors: string[]): Art => ({
  w: 48, h: 48,
  shapes: [
    P("M24 47V31", { s: colors[0]!, w: 1.5, dash: "2 3", o: 0.6 }),
    ...Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      const c = colors[i % colors.length]!;
      const x1 = 24 + Math.cos(a) * 5, y1 = 21 + Math.sin(a) * 5, x2 = 24 + Math.cos(a) * 15, y2 = 21 + Math.sin(a) * 15;
      return P(`M${x1.toFixed(2)} ${y1.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}`, { s: c, w: 2.2 });
    }),
    ...Array.from({ length: 12 }, (_, i) => {
      const a = ((i + 0.5) / 12) * Math.PI * 2;
      return C(24 + Math.cos(a) * 19, 21 + Math.sin(a) * 19, 1.4, { f: colors[(i + 1) % colors.length]! });
    }),
    C(24, 21, 2.2, { f: "#fff", s: colors[0]!, w: 1 }),
  ],
});

const balloon = (f: string, dark: string): Art => ({
  w: 48, h: 48,
  shapes: [
    P("M24 37c-3 3 3 5 0 10", { s: "#94a3b8", w: 1 }),
    P("M24 3c8 0 13 6 13 13 0 9-7 15-13 18-6-3-13-9-13-18C11 9 16 3 24 3z", { f }),
    P("M21.6 34h4.8L24 37z", { f: dark }),
    P("M17 11c1-3 3-4 5-5", { s: "#fff", w: 2.2, o: 0.6 }),
  ],
});

const snowflake = (f: string): Art => ({
  w: 48, h: 48,
  shapes: [
    ...[0, 60, 120].flatMap((deg) => [
      P("M24 4v40", { s: f, w: 2.6, tf: `rotate(${deg} 24 24)` }),
      P("M24 10l-4.5-4.5M24 10l4.5-4.5M24 38l-4.5 4.5M24 38l4.5 4.5", { s: f, w: 2, tf: `rotate(${deg} 24 24)` }),
    ]),
    C(24, 24, 2.6, { f }),
  ],
});

const calendar: Art = {
  w: 48, h: 48,
  shapes: [
    R(7, 10, 34, 33, { rx: 4, f: "#fff", s: "#bcd6ea", w: 1.5 }),
    P("M7 14a4 4 0 0 1 4-4h26a4 4 0 0 1 4 4v7H7z", { f: "#2f6f9f" }),
    R(14.5, 6, 3.2, 8, { rx: 1.6, f: "#12324a" }), R(30.3, 6, 3.2, 8, { rx: 1.6, f: "#12324a" }),
    { k: "t", x: 24, y: 19, text: "JAN", size: 6.4, f: "#ffffff", weight: 700 },
    { k: "t", x: 24, y: 38.5, text: "1", size: 16, f: "#12324a", weight: 800 },
    spark(36, 30, 0.42, "#60a5fa"),
  ],
};

/* Garland tiles: drawn edge to edge, so tiling them gives one continuous strip. */
const bowAt = (x: number, y: number): ArtShape[] => [
  P(`M${x} ${y}c-3-6-10-6-10-2 0 3 5 3 10 2z`, { f: "#dc2626" }),
  P(`M${x} ${y}c3-6 10-6 10-2 0 3-5 3-10 2z`, { f: "#b91c1c" }),
  P(`M${x - 1} ${y}l-4 9 3-1 2 3z`, { f: "#991b1b" }),
  P(`M${x + 1} ${y}l4 9-3-1-2 3z`, { f: "#7f1d1d" }),
  C(x, y, 2.2, { f: "#ef4444" }),
];
const bauble = (x: number, f: string): ArtShape[] => [P(`M${x} 17v5`, { s: "#7c6f50", w: 0.8 }), R(x - 2, 21, 4, 2.5, { rx: 0.5, f: "#c9a85c" }), C(x, 27.5, 5, { f }), C(x - 1.7, 26, 1.4, { f: "#fff", o: 0.7 })];

const garlandXmas: Art = {
  w: 240, h: 40,
  shapes: [
    ...["M0 5Q60 30 120 5", "M120 5Q180 30 240 5"].flatMap((d) => [P(d, { s: "#2f6b3f", w: 8 }), P(d, { s: "#3f8f52", w: 3, dash: "1.5 3" }), P(d, { s: "#1f4d2c", w: 1, dash: "1 5", o: 0.8 })]),
    ...bauble(60, "#dc2626"), ...bauble(180, "#c9a85c"),
    C(30, 17, 2.3, { f: "#fde047" }), C(90, 17, 2.3, { f: "#ef4444" }), C(150, 17, 2.3, { f: "#22c55e" }), C(210, 17, 2.3, { f: "#3b82f6" }),
    ...bowAt(120, 6), ...bowAt(0, 6), ...bowAt(240, 6),
  ],
};

const flags = (off: number, cols: string[]): ArtShape[] =>
  [[24, 7.8], [48, 10.2], [72, 10.2], [96, 7.8]].map(([x, y], i) => P(`M${off + x! - 6} ${y}h12l-6 12z`, { f: cols[i]! }));
const garlandPre: Art = {
  w: 240, h: 34,
  shapes: [
    ...flags(0, ["#f59e0b", "#ec4899", "#8b5cf6", "#06b6d4"]),
    ...flags(120, ["#22c55e", "#f59e0b", "#ec4899", "#8b5cf6"]),
    ...["M0 3Q60 18 120 3", "M120 3Q180 18 240 3"].flatMap((d) => [P(d, { s: "#c9a85c", w: 2 }), P(d, { s: "#fde68a", w: 1, dash: "1 2.5" })]),
    C(120, 3, 2.4, { f: "#f5c542" }), C(0, 3, 2.4, { f: "#f5c542" }), C(240, 3, 2.4, { f: "#f5c542" }),
  ],
};

const garlandFrost: Art = {
  w: 96, h: 30,
  shapes: [
    ...[[10, 13], [30, 8], [52, 17], [70, 10], [86, 7]].map(([x, l]) => P(`M${x! - 3} 5L${x} ${5 + l!}L${x! + 3} 5z`, { f: "#dbeafe", s: "#93c5fd", w: 0.8 })),
    P("M0 0H96V5Q84 10 72 6Q60 2 48 7Q36 11 24 6Q12 2 0 6Z", { f: "#f0f7fd", s: "#bcd6ea", w: 1 }),
    spark(38, 14, 0.36, "#60a5fa"), spark(76, 18, 0.28, "#93c5fd"),
  ],
};

/* Banner scenes (right side of the greeting). */
const sceneXmas: Art = {
  w: 120, h: 64,
  shapes: [...place(tree, 40, 0, 1.33), ...place(gift("#dc2626", "#b91c1c", "#f5d77b"), 8, 30, 0.7), ...place(gift("#c9a85c", "#a8843f", "#ffffff"), 28, 40, 0.5), ...place(gift("#16a34a", "#15803d", "#dc2626"), 90, 33, 0.62), spark(100, 6, 0.5, "#c9a85c"), spark(14, 12, 0.4, "#c9a85c")],
};
const scenePre: Art = {
  w: 120, h: 64,
  shapes: [...place(clock, 0, 14, 0.95), ...place(champagne, 40, 2, 1.25), ...place(partyPopper, 86, 20, 0.85), spark(104, 4, 0.45, "#ec4899")],
};
const sceneNew: Art = {
  w: 120, h: 64,
  shapes: [...place(firework(["#60a5fa", "#c9a85c", "#93c5fd", "#2f6f9f"]), 58, 0, 1.25), ...place(balloon("#60a5fa", "#2f6f9f"), 4, 6, 1.1), ...place(balloon("#7fb3d5", "#2f6f9f"), 26, 14, 0.95), spark(110, 50, 0.4, "#60a5fa")],
};

export const FESTIVE_ART = {
  holly, candyCane, bow, tree, snowGlobe, stocking, champagne, clock, partyPopper, santaHat, calendar,
  giftRed: gift("#dc2626", "#b91c1c", "#f5d77b"),
  giftGreen: gift("#16a34a", "#15803d", "#dc2626"),
  giftGold: gift("#c9a85c", "#a8843f", "#ffffff"),
  partyHat: partyHat("#ec4899", "#fde68a", "#f59e0b"),
  partyHatBlue: partyHat("#60a5fa", "#ffffff", "#c9a85c"),
  starGold: star("#f5c542", "#c9a85c"),
  starBlue: star("#93c5fd", "#2f6f9f"),
  firework: firework(["#60a5fa", "#c9a85c", "#93c5fd", "#2f6f9f"]),
  balloon: balloon("#60a5fa", "#2f6f9f"),
  balloons: { w: 48, h: 48, shapes: [...place(balloon("#7fb3d5", "#2f6f9f"), 14, 4, 0.8), ...place(balloon("#60a5fa", "#2f6f9f"), 2, 0, 0.85)] } as Art,
  snowflakeBlue: snowflake("#7fb3d5"),
  snowflakeSoft: snowflake("#a3bccf"),
  sparkGold: { w: 20, h: 20, shapes: [P(SPARK, { f: "#d8b65e" })] } as Art,
  sparkPink: { w: 20, h: 20, shapes: [P(SPARK, { f: "#f0a6c8" })] } as Art,
  sparkBlue: { w: 20, h: 20, shapes: [P(SPARK, { f: "#9cc3e4" })] } as Art,
  snowCap: { w: 80, h: 12, shapes: [P("M0 0H80V4C76 9 70 6 66 8 60 11 54 6 48 8 40 11 34 6 26 8 18 10 12 5 6 8 3 9 1 7 0 6Z", { f: "#ffffff", s: "#d6e1ea", w: 1 })] } as Art,
  garlandXmas, garlandPre, garlandFrost, sceneXmas, scenePre, sceneNew,
} satisfies Record<string, Art>;

export type FestiveArtName = keyof typeof FESTIVE_ART;

/** Which pictures each phase uses, wherever they appear. */
export const FESTIVE_SET: Record<HolidaySeason, { cards: FestiveArtName[]; empty: FestiveArtName[]; hat: FestiveArtName; garland: FestiveArtName; scene: FestiveArtName; sky: FestiveArtName[]; eyebrow: string }> = {
  christmas: { cards: ["holly", "candyCane", "bow", "giftRed"], empty: ["giftRed", "snowGlobe", "tree", "stocking"], hat: "santaHat", garland: "garlandXmas", scene: "sceneXmas", sky: ["snowflakeSoft", "sparkGold"], eyebrow: "Merry Christmas!" },
  prenewyear: { cards: ["starGold", "partyPopper", "champagne", "clock"], empty: ["champagne", "clock", "partyPopper", "giftGold"], hat: "partyHat", garland: "garlandPre", scene: "scenePre", sky: ["sparkGold", "sparkPink"], eyebrow: "Happy New Year!" },
  newyear: { cards: ["snowflakeBlue", "firework", "balloon", "starBlue"], empty: ["firework", "balloons", "calendar", "snowflakeBlue"], hat: "partyHatBlue", garland: "garlandFrost", scene: "sceneNew", sky: ["snowflakeSoft", "sparkBlue"], eyebrow: "Happy New Year!" },
};

/** Stable pick from a list for a given label (so a card keeps its ornament between renders). */
export function festivePick<T>(list: readonly T[], seed: string): T {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return list[h % list.length]!;
}

const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

/** Standalone SVG markup for an art (used as a CSS background on the web). */
export function artToSvg(art: Art): string {
  const paint = (sh: { f?: string; s?: string; w?: number; o?: number; tf?: string }) =>
    `fill="${sh.f ?? "none"}"${sh.s ? ` stroke="${sh.s}" stroke-width="${sh.w ?? 1}"` : ""}${sh.o != null ? ` opacity="${sh.o}"` : ""}${sh.tf ? ` transform="${sh.tf}"` : ""}`;
  const body = art.shapes
    .map((sh) => {
      if (sh.k === "p") return `<path d="${sh.d}" ${paint(sh)} stroke-linecap="${sh.cap ?? "round"}" stroke-linejoin="round"${sh.dash ? ` stroke-dasharray="${sh.dash}"` : ""}/>`;
      if (sh.k === "c") return `<circle cx="${sh.cx}" cy="${sh.cy}" r="${sh.r}" ${paint(sh)}/>`;
      if (sh.k === "r") return `<rect x="${sh.x}" y="${sh.y}" width="${sh.width}" height="${sh.height}"${sh.rx ? ` rx="${sh.rx}"` : ""} ${paint(sh)}/>`;
      return `<text x="${sh.x}" y="${sh.y}" font-size="${sh.size}" fill="${sh.f}" font-weight="${sh.weight ?? 400}" text-anchor="middle" font-family="Manrope,Arial,sans-serif"${sh.tf ? ` transform="${sh.tf}"` : ""}>${esc(sh.text)}</text>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${art.w} ${art.h}" width="${art.w}" height="${art.h}">${body}</svg>`;
}

/** The art as a CSS url() value. */
export function artToCssUrl(art: Art): string {
  return `url("data:image/svg+xml,${encodeURIComponent(artToSvg(art))}")`;
}
