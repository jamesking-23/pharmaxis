/**
 * "Material Pharmacy" (Android design concept 4): Material Design 3, light, PharmAxis green.
 * Older token names (navy, teal, cloud, ink…) are kept as aliases so every screen follows the theme.
 */
export const colors = {
  bg: "#F7FAF6",
  bgRaised: "#FFFFFF",
  card: "#FFFFFF",
  cardSolid: "#EEF3EF",
  surface2: "#E7EFE9",
  fg: "#191C1A",
  muted: "#5D6560",
  line: "#DFE5E0",
  outline: "#C1C9C3",
  accent: "#1B6B4F",
  onAccent: "#FFFFFF",
  accentSoft: "#C8ECD9",
  onAccentSoft: "#0C3F2D",
  navBg: "#FFFFFF",
  navActive: "#178A5E",
  success: "#1E8E5A",
  warning: "#A15C00",
  danger: "#BA1A1A",
  white: "#FFFFFF",
  // Compatibility aliases used by existing screens.
  navy: "#1B6B4F",
  teal: "#1B6B4F",
  tealSoft: "#C8ECD9",
  cloud: "#F7FAF6",
  ink: "#191C1A",
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, screen: 16 } as const;
export const radius = { sm: 12, md: 16, card: 20, sheet: 28, pill: 999 } as const;

/** Dates are shown DD/MM/YYYY everywhere. Accepts YYYY-MM-DD (calendar date, no time zone shift) or a timestamp. */
export function fmtDate(v: string | Date | null | undefined): string {
  if (!v) return "";
  if (typeof v === "string") {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  }
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

/** DD/MM/YYYY HH:MM */
export function fmtDateTime(v: string | Date | null | undefined): string {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  return `${fmtDate(d)} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
