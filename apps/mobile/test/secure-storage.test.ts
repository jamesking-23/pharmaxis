import { describe, expect, it } from "vitest";
import { secureStorage } from "../src/lib/secure-storage";
// @ts-expect-error test-only mock export
import { __store } from "expo-secure-store";

describe("secure session storage", () => {
  it("round-trips large session payloads in keystore-sized chunks", async () => {
    const session = JSON.stringify({ access_token: "x".repeat(5000), refresh_token: "r".repeat(300), user: { id: "u" } });
    await secureStorage.setItem("sb-auth-token", session);
    expect(await secureStorage.getItem("sb-auth-token")).toBe(session);
    for (const v of (__store as Map<string, string>).values()) expect(v.length).toBeLessThanOrEqual(2048);
  });
  it("removes every chunk", async () => {
    await secureStorage.setItem("k", "y".repeat(4000));
    await secureStorage.removeItem("k");
    expect(await secureStorage.getItem("k")).toBeNull();
    expect([...(__store as Map<string, string>).keys()].filter((key) => key === "k" || key.startsWith("k."))).toEqual([]);
  });
});
