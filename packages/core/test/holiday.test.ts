import { describe, expect, it } from "vitest";
import { festiveYear, holidayEmptyNote, holidayGreeting, holidaySeason, holidayThemeEnabled } from "../src/holiday";

const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min);

describe("festive schedule (local time)", () => {
  it("Christmas runs through 25 December 23:59", () => {
    expect(holidaySeason(at(2026, 11, 30, 23, 59))).toBeNull();
    expect(holidaySeason(at(2026, 12, 1, 0, 0))).toBe("christmas");
    expect(holidaySeason(at(2026, 12, 25, 23, 59))).toBe("christmas");
  });
  it("pre-New Year from 26 December 00:00 to 31 December", () => {
    expect(holidaySeason(at(2026, 12, 26, 0, 0))).toBe("prenewyear");
    expect(holidaySeason(at(2026, 12, 31, 23, 0))).toBe("prenewyear");
    expect(holidaySeason(at(2026, 12, 31, 23, 59))).toBe("prenewyear");
  });
  it("New Year on 1–2 January, then back to default from 3 January 00:00", () => {
    expect(holidaySeason(at(2027, 1, 1, 0, 0))).toBe("newyear");
    expect(holidaySeason(at(2027, 1, 2, 23, 59))).toBe("newyear");
    expect(holidaySeason(at(2027, 1, 3, 0, 0))).toBeNull();
  });
  it("on by default in the window, respects opt-out and opt-in, never on outside it", () => {
    expect(holidayThemeEnabled(null, at(2026, 12, 12))).toBe(true);
    expect(holidayThemeEnabled("off", at(2026, 12, 12))).toBe(false);
    expect(holidayThemeEnabled("on", at(2027, 1, 1))).toBe(true);
    expect(holidayThemeEnabled("on", at(2027, 1, 3))).toBe(false);
  });
  it("greets the coming year", () => {
    expect(festiveYear(at(2026, 12, 28))).toBe(2027);
    expect(holidayGreeting("prenewyear", at(2026, 12, 28)).title).toBe("Wish you a Happy New Year");
    expect(holidayGreeting("newyear", at(2027, 1, 1)).title).toBe("Welcome to the New Year 2027");
    expect(holidayEmptyNote("christmas")).toMatch(/holidays/);
  });
});
