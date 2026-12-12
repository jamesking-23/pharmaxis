import { describe, expect, it } from "vitest";
import { FESTIVE_ART, FESTIVE_SET, artToCssUrl, artToSvg, festivePick } from "../src/festive-art";
import { HOLIDAY_PHASES } from "../src/holiday";

describe("festive art", () => {
  it("every phase names art that exists", () => {
    for (const ph of HOLIDAY_PHASES) {
      const set = FESTIVE_SET[ph];
      for (const n of [...set.cards, ...set.empty, ...set.sky, set.hat, set.garland, set.scene]) expect(FESTIVE_ART[n], `${ph}:${n}`).toBeDefined();
      expect(set.cards).toHaveLength(4);
      expect(set.empty).toHaveLength(4);
    }
  });
  it("serializes to valid-looking SVG and CSS urls", () => {
    for (const [name, art] of Object.entries(FESTIVE_ART)) {
      const svg = artToSvg(art);
      expect(svg.startsWith("<svg"), name).toBe(true);
      expect(svg).not.toContain("undefined");
      expect(svg).not.toContain("NaN");
      expect(artToCssUrl(art).startsWith('url("data:image/svg+xml,')).toBe(true);
    }
  });
  it("picks deterministically", () => {
    expect(festivePick([0, 1, 2, 3], "No sales yet")).toBe(festivePick([0, 1, 2, 3], "No sales yet"));
  });
});
