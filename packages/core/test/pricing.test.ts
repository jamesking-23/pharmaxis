import { describe, expect, it } from "vitest";
import { adjustPrice, isValidPriceChange, markupFromPrice, priceFromMarkup } from "../src/pricing";

describe("profit % pricing", () => {
  it("adds the profit on top of the purchase price", () => {
    expect(priceFromMarkup(1000, 25, "UGX")).toBe(1250);
    expect(priceFromMarkup(333, 10, "UGX")).toBe(366); // 366.3 → whole shillings
    expect(priceFromMarkup(3.33, 10, "KES")).toBe(3.66);
  });
  it("needs a purchase price and a non-negative %", () => {
    expect(priceFromMarkup(0, 20, "UGX")).toBeNull();
    expect(priceFromMarkup(100, -5, "UGX")).toBeNull();
  });
  it("works back from a price", () => {
    expect(markupFromPrice(1000, 1250)).toBe(25);
    expect(markupFromPrice(0, 10)).toBeNull();
  });
});

describe("bulk price change", () => {
  it("raises and lowers with currency rounding", () => {
    expect(adjustPrice(1000, 10, "UGX")).toBe(1100);
    expect(adjustPrice(1000, -15, "UGX")).toBe(850);
    expect(adjustPrice(155, 10, "UGX")).toBe(171); // 170.5 rounds half up, like PostgreSQL
    expect(adjustPrice(9.99, 5, "KES")).toBe(10.49);
  });
  it("accepts only -99..+1000 %, never 0", () => {
    expect(isValidPriceChange(0)).toBe(false);
    expect(isValidPriceChange(-100)).toBe(false);
    expect(isValidPriceChange(-99)).toBe(true);
    expect(isValidPriceChange(1000)).toBe(true);
    expect(isValidPriceChange(1000.5)).toBe(false);
  });
});
