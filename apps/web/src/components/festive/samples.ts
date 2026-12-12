import type { HolidaySeason } from "@pharmaxis/core";

/** Decorative layers a banner can use. All are pointer-events: none and stay inside the banner. */
export type FestiveEffect = "snow" | "flakes" | "lights" | "sparkles" | "stars" | "confetti" | "shimmer" | "garland" | "hills" | "skyline" | "ribbon" | "glow" | "streamers";

export interface FestiveSample {
  id: number;
  name: string;
  idea: string;
  /** Banner surface. `dark` decides text colours. */
  background: string;
  dark: boolean;
  border: string;
  titleColor: string;
  textColor: string;
  iconBg: string;
  iconColor: string;
  /** Thin top edge on dashboard cards while the theme is on. */
  accent: string;
  /** Typeface for the greeting title. */
  titleFont: "display" | "sans";
  effects: Record<HolidaySeason, FestiveEffect[]>;
  palette: Record<HolidaySeason, string[]>;
  fireworks: string[];
}

export const FESTIVE_SAMPLES: FestiveSample[] = [
  {
    id: 1, name: "Evergreen", idea: "Brand forest green with gold lettering and soft snowfall.",
    background: "linear-gradient(100deg,#0b2e24 0%,#1a5240 100%)", dark: true, border: "rgba(232,207,143,.55)", titleColor: "#f5ebd1", textColor: "rgba(255,255,255,.82)", iconBg: "rgba(201,168,92,.22)", iconColor: "#e8cf8f", accent: "#c9a85c", titleFont: "display",
    effects: { christmas: ["snow"], prenewyear: ["sparkles", "snow"], newyear: ["sparkles", "glow"] },
    palette: { christmas: ["#ffffff"], prenewyear: ["#e8cf8f", "#ffffff"], newyear: ["#e8cf8f", "#ffffff"] },
    fireworks: ["#e8cf8f", "#ffffff", "#c9a85c", "#a7f3d0"],
  },
  {
    id: 2, name: "Candlelight", idea: "Warm ivory card with a twinkling string of fairy lights.",
    background: "linear-gradient(100deg,#fbf6e9 0%,#f5ebd1 100%)", dark: false, border: "#e8cf8f", titleColor: "#0b2e24", textColor: "#4b5b53", iconBg: "#ffffff", iconColor: "#8a6a2c", accent: "#c9a85c", titleFont: "display",
    effects: { christmas: ["lights"], prenewyear: ["lights", "sparkles"], newyear: ["confetti"] },
    palette: { christmas: ["#d97706", "#dc2626", "#16a34a", "#f59e0b"], prenewyear: ["#c9a85c", "#f59e0b", "#e8cf8f"], newyear: ["#c9a85c", "#1a5240", "#e8cf8f"] },
    fireworks: ["#f59e0b", "#c9a85c", "#dc2626", "#fde68a"],
  },
  {
    id: 3, name: "Nordic Frost", idea: "Icy blue and white, drifting snowflakes, calm and clean.",
    background: "linear-gradient(100deg,#e6f0f8 0%,#f8fbfe 100%)", dark: false, border: "#bcd6ea", titleColor: "#12324a", textColor: "#40607a", iconBg: "#ffffff", iconColor: "#2f6f9f", accent: "#7fb3d5", titleFont: "sans",
    effects: { christmas: ["flakes", "snow"], prenewyear: ["flakes", "sparkles"], newyear: ["stars", "sparkles"] },
    palette: { christmas: ["#7fb3d5", "#ffffff"], prenewyear: ["#7fb3d5", "#c9a85c"], newyear: ["#2f6f9f", "#7fb3d5"] },
    fireworks: ["#bfdbfe", "#ffffff", "#60a5fa", "#e0f2fe"],
  },
  {
    id: 4, name: "Gold Foil", idea: "Deep green-black with a slow metallic gold shimmer.",
    background: "linear-gradient(100deg,#04150f 0%,#0b2e24 100%)", dark: true, border: "#a8843f", titleColor: "#e8cf8f", textColor: "rgba(245,235,209,.8)", iconBg: "rgba(201,168,92,.18)", iconColor: "#e8cf8f", accent: "#a8843f", titleFont: "display",
    effects: { christmas: ["shimmer", "sparkles"], prenewyear: ["shimmer", "sparkles"], newyear: ["shimmer", "glow", "sparkles"] },
    palette: { christmas: ["#e8cf8f"], prenewyear: ["#e8cf8f"], newyear: ["#e8cf8f", "#ffffff"] },
    fireworks: ["#e8cf8f", "#c9a85c", "#fff7d6", "#a8843f"],
  },
  {
    id: 5, name: "Ribbon & Bow", idea: "A gift-wrap ribbon and bow across a crisp white card.",
    background: "linear-gradient(100deg,#ffffff 0%,#fdf4f4 100%)", dark: false, border: "#f1c4c4", titleColor: "#7f1d1d", textColor: "#5b4848", iconBg: "#fef2f2", iconColor: "#b91c1c", accent: "#b91c1c", titleFont: "display",
    effects: { christmas: ["ribbon", "snow"], prenewyear: ["ribbon", "sparkles"], newyear: ["ribbon", "confetti"] },
    palette: { christmas: ["#e5e7eb"], prenewyear: ["#c9a85c"], newyear: ["#b91c1c", "#c9a85c", "#1a5240"] },
    fireworks: ["#ef4444", "#fca5a5", "#c9a85c", "#ffffff"],
  },
  {
    id: 6, name: "Paper Cut", idea: "Layered paper-cut hills and pine trees, quiet and crafted.",
    background: "linear-gradient(180deg,#123f30 0%,#0b2e24 100%)", dark: true, border: "rgba(255,255,255,.15)", titleColor: "#ffffff", textColor: "rgba(255,255,255,.78)", iconBg: "rgba(255,255,255,.12)", iconColor: "#e8cf8f", accent: "#2a6552", titleFont: "display",
    effects: { christmas: ["hills", "snow"], prenewyear: ["hills", "stars"], newyear: ["skyline", "stars"] },
    palette: { christmas: ["#ffffff"], prenewyear: ["#e8cf8f"], newyear: ["#e8cf8f", "#ffffff"] },
    fireworks: ["#fde68a", "#ffffff", "#86efac", "#fca5a5"],
  },
  {
    id: 7, name: "Starlit Night", idea: "Midnight blue sky with twinkling stars.",
    background: "linear-gradient(100deg,#0f1b3d 0%,#1e2a5a 100%)", dark: true, border: "rgba(165,180,252,.35)", titleColor: "#ffffff", textColor: "rgba(224,231,255,.82)", iconBg: "rgba(165,180,252,.18)", iconColor: "#fde68a", accent: "#818cf8", titleFont: "display",
    effects: { christmas: ["stars", "snow"], prenewyear: ["stars", "sparkles"], newyear: ["stars", "glow"] },
    palette: { christmas: ["#ffffff", "#fde68a"], prenewyear: ["#fde68a", "#ffffff"], newyear: ["#fde68a", "#c4b5fd"] },
    fireworks: ["#fde68a", "#c4b5fd", "#93c5fd", "#f9a8d4", "#ffffff"],
  },
  {
    id: 8, name: "Minimal Line", idea: "Barely there: a white card, a thin gold rule and a few sparkles.",
    background: "#ffffff", dark: false, border: "#ebe5d6", titleColor: "#0b2e24", textColor: "#5f6b65", iconBg: "#fbf6e9", iconColor: "#a8843f", accent: "#e8cf8f", titleFont: "sans",
    effects: { christmas: ["sparkles"], prenewyear: ["sparkles"], newyear: ["sparkles"] },
    palette: { christmas: ["#c9a85c"], prenewyear: ["#c9a85c"], newyear: ["#c9a85c"] },
    fireworks: ["#c9a85c", "#e8cf8f", "#1a5240"],
  },
  {
    id: 9, name: "Garland", idea: "A swaying garland of baubles hanging along the top.",
    background: "linear-gradient(100deg,#f7faf6 0%,#eef5ef 100%)", dark: false, border: "#c8e2cf", titleColor: "#14532d", textColor: "#4d6555", iconBg: "#ffffff", iconColor: "#15803d", accent: "#15803d", titleFont: "display",
    effects: { christmas: ["garland"], prenewyear: ["garland", "sparkles"], newyear: ["streamers", "confetti"] },
    palette: { christmas: ["#dc2626", "#c9a85c", "#15803d", "#2563eb"], prenewyear: ["#c9a85c", "#e8cf8f", "#a8843f"], newyear: ["#dc2626", "#c9a85c", "#2563eb", "#16a34a"] },
    fireworks: ["#dc2626", "#16a34a", "#c9a85c", "#2563eb"],
  },
  {
    id: 10, name: "Confetti Pop", idea: "Playful, colourful confetti drifting on a bright card.",
    background: "linear-gradient(100deg,#ffffff 0%,#fff8ef 100%)", dark: false, border: "#f3dcc0", titleColor: "#1f2937", textColor: "#4b5563", iconBg: "#fff1e0", iconColor: "#ea580c", accent: "#f59e0b", titleFont: "sans",
    effects: { christmas: ["confetti", "snow"], prenewyear: ["confetti", "streamers"], newyear: ["confetti", "streamers"] },
    palette: { christmas: ["#dc2626", "#16a34a", "#f59e0b"], prenewyear: ["#f59e0b", "#ec4899", "#8b5cf6", "#06b6d4"], newyear: ["#f59e0b", "#ec4899", "#8b5cf6", "#06b6d4", "#22c55e"] },
    fireworks: ["#f59e0b", "#ec4899", "#8b5cf6", "#06b6d4", "#22c55e"],
  },
];

/**
 * The design used for each phase outside preview. Change these numbers to the winning
 * samples (1–10) once they are chosen.
 */
export const FESTIVE_CHOICE: Record<HolidaySeason, number> = { christmas: 10, prenewyear: 10, newyear: 3 };

export const sampleById = (id: number) => FESTIVE_SAMPLES.find((s) => s.id === id) ?? FESTIVE_SAMPLES[0]!;
