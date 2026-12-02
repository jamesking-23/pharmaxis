import { describe, expect, it } from "vitest";
import { buildPackLadder, packBreakdown, toBaseQty } from "../src";

describe("pack units", () => {
  const units = [{ name: "Strip", factor: 10 }, { name: "Box", factor: 100 }];
  it("breaks stock into boxes, strips and tablets", () => {
    expect(packBreakdown(346, units, "tablet")).toBe("3 Boxes · 4 Strips · 6 tablets");
    expect(packBreakdown(100, units, "tablet")).toBe("1 Box");
    expect(packBreakdown(7, units, "tablet")).toBe("7 tablets");
    expect(packBreakdown(0, units, "tablet")).toBe("0 tablets");
    expect(packBreakdown(1, [], "bottle")).toBe("1 bottle");
  });
  it("builds the ladder from tablets per strip and strips per box", () => {
    expect(buildPackLadder({ perStrip: 10, stripsPerBox: 10 })).toEqual(units);
    expect(buildPackLadder({ perBox: 30 })).toEqual([{ name: "Box", factor: 30 }]);
    expect(buildPackLadder({})).toEqual([]);
    expect(toBaseQty(3, 100)).toBe(300);
  });
});
