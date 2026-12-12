import { describe, expect, it } from "vitest";
import { holidayEmptyNote, holidayGreeting, holidaySeason, holidayThemeEnabled } from "../src/holiday";

const on = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);

describe("holiday season", () => {
  it("runs from 1 December to 6 January", () => {
    expect(holidaySeason(on(2026, 11, 30))).toBeNull();
    expect(holidaySeason(on(2026, 12, 1))).toBe("christmas");
    expect(holidaySeason(on(2026, 12, 26))).toBe("christmas");
    expect(holidaySeason(on(2026, 12, 27))).toBe("newyear");
    expect(holidaySeason(on(2027, 1, 6))).toBe("newyear");
    expect(holidaySeason(on(2027, 1, 7))).toBeNull();
  });
  it("is on by default in season, respects opt-out and opt-in, and is never on out of season", () => {
    const dec = on(2026, 12, 12);
    expect(holidayThemeEnabled(null, dec)).toBe(true);
    expect(holidayThemeEnabled("off", dec)).toBe(false);
    expect(holidayThemeEnabled("on", dec)).toBe(true);
    expect(holidayThemeEnabled("on", on(2026, 7, 1))).toBe(false);
  });
  it("greets for the coming year", () => {
    expect(holidayGreeting("newyear", on(2026, 12, 30)).message).toContain("2027");
    expect(holidayGreeting("newyear", on(2027, 1, 2)).message).toContain("2027");
    expect(holidayGreeting("christmas").title).toBe("Season's greetings");
    expect(holidayEmptyNote("christmas")).toMatch(/holidays/);
  });
});
