import { describe, expect, it } from "vitest";
import { clearAlerts, parseSeenAlerts, unclearedAlerts } from "../src/alerts-seen";

const a = (expired: number, low: number) => [{ key: "expired", count: expired }, { key: "low", count: low }];

describe("clear notifications", () => {
  it("hides cleared alerts until they grow, and shows new ones", () => {
    const seen = clearAlerts(a(2, 45));
    expect(unclearedAlerts(a(2, 45), seen)).toEqual([]);
    expect(unclearedAlerts(a(2, 44), seen)).toEqual([]);
    expect(unclearedAlerts(a(3, 45), seen).map((x) => x.key)).toEqual(["expired"]);
    expect(unclearedAlerts([...a(2, 45), { key: "recalls", count: 1 }], seen).map((x) => x.key)).toEqual(["recalls"]);
  });
  it("without a saved clear, every non-zero alert counts", () => {
    expect(unclearedAlerts(a(0, 5), null).map((x) => x.key)).toEqual(["low"]);
  });
  it("ignores a damaged saved value", () => {
    expect(parseSeenAlerts("{bad")).toEqual({});
    expect(parseSeenAlerts('{"low":4,"x":"y"}')).toEqual({ low: 4 });
  });
});
