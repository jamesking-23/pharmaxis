import { describe, expect, it } from "vitest";
import { ScanGuard } from "../src/lib/scan-guard";

describe("ScanGuard", () => {
  it("requires two consecutive reads of a linear barcode", () => {
    const g = new ScanGuard();
    expect(g.offer("6009880000011", "ean13", 0)).toBeNull();
    expect(g.offer("6009880000011", "ean13", 100)).toBe("6009880000011");
  });

  it("rejects a misread that is not confirmed", () => {
    const g = new ScanGuard();
    expect(g.offer("6009880000011", "ean13", 0)).toBeNull();
    expect(g.offer("6009880000012", "ean13", 50)).toBeNull(); // different code → new candidate
    expect(g.offer("6009880000011", "ean13", 100)).toBeNull();
    expect(g.offer("6009880000011", "ean13", 2000)).toBeNull(); // confirmation window expired
  });

  it("accepts checksummed 2D codes on the first read", () => {
    expect(new ScanGuard().offer("ABC-1", "qr", 0)).toBe("ABC-1");
  });

  it("ignores the same code during the cooldown, but not a different one", () => {
    const g = new ScanGuard({ cooldownMs: 2500 });
    g.offer("111", "code128", 0);
    expect(g.offer("111", "code128", 50)).toBe("111");
    expect(g.offer("111", "code128", 500)).toBeNull();
    expect(g.offer("111", "code128", 600)).toBeNull();
    g.offer("222", "code128", 700);
    expect(g.offer("222", "code128", 750)).toBe("222");
    g.offer("111", "code128", 3200);
    expect(g.offer("111", "code128", 3300)).toBe("111");
  });

  it("ignores everything while paused and resets on demand", () => {
    const g = new ScanGuard();
    g.paused = true;
    expect(g.offer("X", "qr", 0)).toBeNull();
    g.reset();
    expect(g.offer("X", "qr", 10)).toBe("X");
    g.reset();
    expect(g.offer("X", "qr", 20)).toBe("X");
  });

  it("trims whitespace and ignores empty payloads", () => {
    const g = new ScanGuard();
    expect(g.offer("   ", "qr", 0)).toBeNull();
    expect(g.offer(" Q1 ", "qr", 0)).toBe("Q1");
  });
});
