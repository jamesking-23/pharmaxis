/**
 * Festive (Christmas / New Year) theme schedule, in the device's local time:
 *   1 Dec 00:00 – 25 Dec 23:59  "christmas"   Christmas / Holiday UI
 *  26 Dec 00:00 – 31 Dec 23:59  "prenewyear"  "Wish you a Happy New Year"
 *   1 Jan 00:00 –  2 Jan 23:59  "newyear"     "Welcome to the New Year…", fireworks on open
 *   3 Jan 00:00 onward          null          default UI; the toggle disappears too
 * Outside these windows nothing festive shows, whatever the user chose.
 */
export type HolidaySeason = "christmas" | "prenewyear" | "newyear";
export const HOLIDAY_PHASES: HolidaySeason[] = ["christmas", "prenewyear", "newyear"];

export const HOLIDAY_PREF_KEY = "px.holidayTheme";

export function holidaySeason(date: Date = new Date()): HolidaySeason | null {
  const m = date.getMonth(); // 0 = January
  const d = date.getDate();
  if (m === 11) return d <= 25 ? "christmas" : "prenewyear";
  if (m === 0 && d <= 2) return "newyear";
  return null;
}

/** On by default during the festive window; a saved "off" opts out, a saved "on" opts back in. */
export function holidayThemeEnabled(saved: string | null | undefined, date: Date = new Date()): boolean {
  if (!holidaySeason(date)) return false;
  return saved !== "off";
}

/** The year being welcomed: next year in December, this year in January. */
export function festiveYear(date: Date = new Date()): number {
  return date.getMonth() === 11 ? date.getFullYear() + 1 : date.getFullYear();
}

export function holidayGreeting(season: HolidaySeason, date: Date = new Date()): { title: string; message: string } {
  const year = festiveYear(date);
  if (season === "christmas") return { title: "Merry Christmas", message: "Season's greetings from PharmAxis — wishing you and your team a calm, healthy festive season." };
  if (season === "prenewyear") return { title: "Wish you a Happy New Year", message: `Thank you for a great year. Wishing you and your team a healthy, prosperous ${year}.` };
  return { title: `Welcome to the New Year ${year}`, message: "A fresh start — here's to a healthy, successful year ahead for you and your team." };
}

export function holidayPhaseLabel(season: HolidaySeason): string {
  return season === "christmas" ? "Christmas" : season === "prenewyear" ? "Pre-New Year" : "New Year";
}

/** A short extra line for empty lists while the theme is on. */
export function holidayEmptyNote(season: HolidaySeason): string {
  return season === "christmas" ? "All quiet for the holidays." : season === "prenewyear" ? "Wrapping up the year nicely." : "A fresh page for the new year.";
}
