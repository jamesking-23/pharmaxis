import { describe, expect, it } from "vitest";
import { formatBytes, latestUpdate, type GithubRelease } from "../src/lib/update-feed";

const rel = (build: number, signing = "debug-key", extra: Partial<GithubRelease> = {}): GithubRelease => ({
  tag_name: `android-v0.1.0-build${build}`,
  body: `Build ${build}`,
  published_at: "2026-11-30T10:00:00Z",
  assets: [
    { name: `pharmaxis-android-0.1.0-build${build}-${signing}.apk`, browser_download_url: `https://example/${build}.apk`, size: 1000 * build },
    { name: `pharmaxis-android-0.1.0-build${build}-${signing}.aab`, browser_download_url: `https://example/${build}.aab`, size: 1 },
  ],
  ...extra,
});

describe("latestUpdate", () => {
  it("offers the newest build above the installed one", () => {
    const u = latestUpdate([rel(3), rel(5), rel(4)], 3, "debug-key");
    expect(u).toMatchObject({ build: 5, version: "0.1.0", apkUrl: "https://example/5.apk", apkSize: 5000, notes: "Build 5" });
  });
  it("returns null when up to date", () => {
    expect(latestUpdate([rel(2), rel(1)], 2, "debug-key")).toBeNull();
  });
  it("only offers releases signed with the installed app's key", () => {
    expect(latestUpdate([rel(9, "upload-key"), rel(6)], 2, "debug-key")!.build).toBe(6);
    expect(latestUpdate([rel(9, "upload-key"), rel(6)], 2, "upload-key")!.build).toBe(9);
  });
  it("ignores drafts, other tags and releases without an APK", () => {
    const noApk = { ...rel(8), assets: [] };
    expect(latestUpdate([rel(7, "debug-key", { draft: true }), noApk, { tag_name: "v1.0", assets: [] }, rel(4)], 1, "debug-key")!.build).toBe(4);
  });
  it("formats sizes", () => {
    expect(formatBytes(124222167)).toBe("118.5 MB");
    expect(formatBytes(2048)).toBe("2 KB");
  });
});
