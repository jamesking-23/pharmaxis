/**
 * Holiday / Christmas / New Year seasonal theme.
 * The season runs 1 December – 6 January: Christmas until 26 December, New Year after that.
 * Outside the season the theme never shows, whatever the user chose.
 */
export type HolidaySeason = "christmas" | "newyear";

export const HOLIDAY_PREF_KEY = "px.holidayTheme";

/** Which part of the holiday season a date falls in, using the device's local date. */
export function holidaySeason(date: Date = new Date()): HolidaySeason | null {
  const m = date.getMonth(); // 0 = January
  const d = date.getDate();
  if (m === 11) return d <= 26 ? "christmas" : "newyear";
  if (m === 0 && d <= 6) return "newyear";
  return null;
}

/** On by default during the season; a saved "off" opts out, a saved "on" opts back in. */
export function holidayThemeEnabled(saved: string | null | undefined, date: Date = new Date()): boolean {
  if (!holidaySeason(date)) return false;
  return saved !== "off";
}

export function holidayGreeting(season: HolidaySeason, date: Date = new Date()): { title: string; message: string } {
  if (season === "christmas") {
    return { title: "Season's greetings", message: "Merry Christmas from PharmAxis — wishing you and your team a calm, healthy festive season." };
  }
  const year = date.getMonth() === 11 ? date.getFullYear() + 1 : date.getFullYear();
  return { title: "Happy New Year", message: `Wishing you and your team a healthy, prosperous ${year}.` };
}

/** A short extra line for empty lists while the theme is on. */
export function holidayEmptyNote(season: HolidaySeason): string {
  return season === "christmas" ? "All quiet for the holidays." : "A fresh page for the new year.";
}
