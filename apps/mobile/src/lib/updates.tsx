import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState, Linking, Platform } from "react-native";
import Constants from "expo-constants";
import * as Application from "expo-application";
import * as FileSystem from "expo-file-system/legacy";
import * as IntentLauncher from "expo-intent-launcher";
import { ApkDownload } from "../../modules/apk-download";
import { cacheDelete, cacheGet, cachePut } from "./cache";
import { latestUpdate, type AvailableUpdate, type GithubRelease } from "./update-feed";

/**
 * In-app updates for APKs distributed through GitHub Releases.
 * - Checks the release feed at start-up (at most every 6 hours) and on demand.
 * - Downloads the APK with Android's system download manager, which keeps going when the
 *   person leaves the screen or closes the app (progress shows in the notification shade);
 *   the app picks the download up again when it is reopened. Then opens Android's package
 *   installer, which upgrades in place and keeps all app data.
 * Android verifies the APK signature during installation; an APK signed with a
 * different key is refused by the system, so a tampered file cannot replace the app.
 */
type Extra = { buildNumber?: number; signing?: string; updateFeedUrl?: string; releasesPageUrl?: string };
const extra = (Constants.expoConfig?.extra ?? {}) as Extra;
export const currentBuild = Number(Application.nativeBuildVersion ?? extra.buildNumber ?? 0);
export const currentVersion = Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? "0.0.0";
const SIGNING = extra.signing ?? "debug-key";
const AUTO_CHECK_MS = 6 * 60 * 60 * 1000;
/** The system download in progress, remembered so the app can follow it after a restart. */
type SavedDownload = { id: string; update: AvailableUpdate };
const SAVED_KEY = "updates:system-download";
const apkPath = (build: number) => `${FileSystem.cacheDirectory}pharmaxis-${build}.apk`;

export type UpdateState =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "up-to-date"; checkedAt: string }
  | { kind: "available"; update: AvailableUpdate }
  | { kind: "downloading"; update: AvailableUpdate; progress: number; note?: string }
  | { kind: "ready"; update: AvailableUpdate; fileUri: string }
  | { kind: "error"; message: string; update?: AvailableUpdate };

interface Ctx {
  state: UpdateState;
  /** Set when an automatic check found an update the user hasn't dismissed. */
  prompt: AvailableUpdate | null;
  check: (opts?: { silent?: boolean }) => Promise<void>;
  download: () => Promise<void>;
  install: () => Promise<void>;
  dismiss: () => void;
  openReleasesPage: () => void;
}

const UpdateContext = createContext<Ctx | null>(null);

async function fetchLatest(): Promise<AvailableUpdate | null> {
  const res = await fetch(extra.updateFeedUrl!, { headers: { Accept: "application/vnd.github+json" } });
  if (!res.ok) throw new Error(res.status === 403 ? "Update service is busy. Try again in a few minutes." : `Update check failed (${res.status}).`);
  return latestUpdate((await res.json()) as GithubRelease[], currentBuild, SIGNING);
}

export function UpdateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<UpdateState>({ kind: "idle" });
  const [prompt, setPrompt] = useState<AvailableUpdate | null>(null);
  const task = useRef<FileSystem.DownloadResumable | null>(null);
  const polling = useRef<ReturnType<typeof setInterval> | null>(null);
  const supported = Platform.OS === "android" && !!extra.updateFeedUrl;

  const check = useCallback(async ({ silent = false }: { silent?: boolean } = {}) => {
    if (!supported) return;
    if (!silent) setState({ kind: "checking" });
    try {
      const update = await fetchLatest();
      const checkedAt = new Date().toISOString();
      await cachePut("updates:last-check", checkedAt);
      if (!update) {
        setState({ kind: "up-to-date", checkedAt });
        return;
      }
      // A system download for this build is still running: keep following it.
      const running = ApkDownload ? await cacheGet<SavedDownload>(SAVED_KEY) : null;
      if (running?.value && running.value.update.build === update.build) return;
      // Keep a finished download if it is for the same build.
      const fileUri = apkPath(update.build);
      const info = await FileSystem.getInfoAsync(fileUri);
      setState(info.exists && info.size === update.apkSize ? { kind: "ready", update, fileUri } : { kind: "available", update });
      const dismissed = await cacheGet<number>("updates:dismissed-build");
      if (silent && dismissed?.value !== update.build) setPrompt(update);
    } catch (e) {
      if (!silent) setState({ kind: "error", message: e instanceof Error && e.message !== "Network request failed" ? e.message : "No internet connection. Connect and try again." });
    }
  }, [supported]);

  /** Follow a system download: progress while running; when done, verify and keep the installer. */
  const follow = useCallback(async (saved: SavedDownload) => {
    if (!ApkDownload) return;
    const { id, update } = saved;
    const st = ApkDownload.status(id);
    if (st.status === "running" || st.status === "pending" || st.status === "paused") {
      const total = st.total > 0 ? st.total : update.apkSize;
      setState({ kind: "downloading", update, progress: total ? st.downloaded / total : 0,
        note: st.status === "paused" ? "Waiting for a connection. The download continues on its own." : undefined });
      return;
    }
    await cacheDelete(SAVED_KEY);
    if (polling.current) { clearInterval(polling.current); polling.current = null; }
    if (st.status !== "successful" || !st.localUri) {
      if (st.status !== "missing") ApkDownload.cancel(id);
      setState({ kind: "error", update, message: st.status === "missing" ? "The download was cancelled. Tap Download to try again." : "The download did not complete. Tap Download to try again." });
      return;
    }
    const fileUri = apkPath(update.build);
    try {
      await FileSystem.deleteAsync(fileUri, { idempotent: true });
      await FileSystem.copyAsync({ from: st.localUri, to: fileUri });
      ApkDownload.cancel(id); // removes the system copy and its notification
      const info = await FileSystem.getInfoAsync(fileUri);
      if (!info.exists || info.size !== update.apkSize) throw new Error("The downloaded file is incomplete. Please try again.");
      setState({ kind: "ready", update, fileUri });
    } catch (e) {
      await FileSystem.deleteAsync(fileUri, { idempotent: true });
      setState({ kind: "error", update, message: e instanceof Error ? e.message : "Download failed." });
    }
  }, []);

  const startPolling = useCallback((saved: SavedDownload) => {
    if (polling.current) clearInterval(polling.current);
    void follow(saved);
    polling.current = setInterval(() => void follow(saved), 1000);
  }, [follow]);

  const download = useCallback(async () => {
    const update = state.kind === "available" || state.kind === "error" ? state.update : undefined;
    if (!update) return;
    setPrompt(null);
    const fileUri = apkPath(update.build);
    setState({ kind: "downloading", update, progress: 0 });
    try {
      // Remove older downloaded installers.
      const files = await FileSystem.readDirectoryAsync(FileSystem.cacheDirectory!);
      await Promise.all(files.filter((f) => /^pharmaxis-\d+\.apk$/.test(f)).map((f) => FileSystem.deleteAsync(FileSystem.cacheDirectory + f, { idempotent: true })));
      if (ApkDownload) {
        const previous = await cacheGet<SavedDownload>(SAVED_KEY);
        if (previous?.value) ApkDownload.cancel(previous.value.id);
        const id = ApkDownload.start(update.apkUrl, `pharmaxis-${update.build}.apk`, `PharmAxis update ${update.version}`, "Downloading the new version of PharmAxis");
        const saved = { id, update };
        await cachePut(SAVED_KEY, saved);
        startPolling(saved);
        return;
      }
      // Fallback (builds without the system downloader): download inside the app.
      task.current = FileSystem.createDownloadResumable(update.apkUrl, fileUri, {}, (p) => {
        const total = p.totalBytesExpectedToWrite > 0 ? p.totalBytesExpectedToWrite : update.apkSize;
        setState({ kind: "downloading", update, progress: total ? p.totalBytesWritten / total : 0 });
      });
      const result = await task.current.downloadAsync();
      task.current = null;
      if (!result || result.status !== 200) throw new Error("The download did not complete.");
      const info = await FileSystem.getInfoAsync(fileUri);
      if (!info.exists || info.size !== update.apkSize) throw new Error("The downloaded file is incomplete. Please try again.");
      setState({ kind: "ready", update, fileUri });
    } catch (e) {
      task.current = null;
      await FileSystem.deleteAsync(fileUri, { idempotent: true });
      setState({ kind: "error", update, message: e instanceof Error ? e.message : "Download failed." });
    }
  }, [state, startPolling]);

  // A download started earlier (even before the app was closed): follow it again.
  useEffect(() => {
    if (!supported || !ApkDownload) return;
    const resume = async () => {
      const saved = await cacheGet<SavedDownload>(SAVED_KEY);
      if (saved?.value) startPolling(saved.value);
    };
    void resume();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void resume();
      else if (polling.current) { clearInterval(polling.current); polling.current = null; } // the system keeps downloading
    });
    return () => { sub.remove(); if (polling.current) clearInterval(polling.current); };
  }, [supported, startPolling]);

  const install = useCallback(async () => {
    if (state.kind !== "ready") return;
    try {
      const contentUri = await FileSystem.getContentUriAsync(state.fileUri);
      await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
        data: contentUri,
        type: "application/vnd.android.package-archive",
        flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
      });
    } catch {
      setState({
        kind: "error",
        update: state.update,
        message: "Android blocked the installer. Allow PharmAxis to install apps (Settings → Apps → PharmAxis → Install unknown apps), then tap Install again.",
      });
    }
  }, [state]);

  const dismiss = useCallback(() => {
    if (prompt) void cachePut("updates:dismissed-build", prompt.build);
    setPrompt(null);
  }, [prompt]);

  // Automatic check at start-up and when the app returns to the foreground.
  useEffect(() => {
    if (!supported) return;
    const maybeCheck = async () => {
      const last = await cacheGet<string>("updates:last-check");
      if (!last || Date.now() - new Date(last.value).getTime() > AUTO_CHECK_MS) void check({ silent: true });
    };
    void maybeCheck();
    const sub = AppState.addEventListener("change", (s) => s === "active" && void maybeCheck());
    return () => sub.remove();
  }, [supported, check]);

  const value = useMemo<Ctx>(
    () => ({ state, prompt, check, download, install, dismiss, openReleasesPage: () => void Linking.openURL(extra.releasesPageUrl ?? "https://github.com") }),
    [state, prompt, check, download, install, dismiss],
  );
  return <UpdateContext.Provider value={value}>{children}</UpdateContext.Provider>;
}

export function useUpdates() {
  const ctx = useContext(UpdateContext);
  if (!ctx) throw new Error("useUpdates must be used inside UpdateProvider");
  return ctx;
}
