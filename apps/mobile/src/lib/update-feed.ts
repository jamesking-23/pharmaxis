/**
 * Parses the GitHub Releases feed published by .github/workflows/android-release.yml.
 * Tags look like `android-v0.1.0-build12`; assets like
 * `pharmaxis-android-0.1.0-build12-<signing>.apk` where signing is `upload-key` or `debug-key`.
 * Android only installs an update signed with the same key as the installed app, so only
 * releases from the same signing channel are offered.
 */
export interface ReleaseAsset { name: string; browser_download_url: string; size: number }
export interface GithubRelease { tag_name: string; name?: string | null; body?: string | null; published_at?: string | null; draft?: boolean; assets: ReleaseAsset[] }

export interface AvailableUpdate {
  build: number;
  version: string;
  tag: string;
  apkUrl: string;
  apkSize: number;
  notes: string;
  publishedAt: string | null;
}

const TAG = /^android-v(\d+\.\d+\.\d+)-build(\d+)$/;

export function latestUpdate(releases: GithubRelease[], currentBuild: number, signing: string): AvailableUpdate | null {
  let best: AvailableUpdate | null = null;
  for (const r of releases) {
    if (r.draft) continue;
    const m = TAG.exec(r.tag_name);
    if (!m) continue;
    const build = Number(m[2]);
    if (build <= currentBuild || (best && build <= best.build)) continue;
    const apk = r.assets.find((a) => a.name.endsWith(`-${signing}.apk`));
    if (!apk) continue;
    best = {
      build,
      version: m[1]!,
      tag: r.tag_name,
      apkUrl: apk.browser_download_url,
      apkSize: apk.size,
      notes: (r.body ?? "").trim(),
      publishedAt: r.published_at ?? null,
    };
  }
  return best;
}

export function formatBytes(n: number): string {
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}
