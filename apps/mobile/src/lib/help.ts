import { useEffect, useMemo, useState } from "react";
import { Platform } from "react-native";
import Constants from "expo-constants";
import {
  MANUAL_ARTICLES, buildHelpSearchIndex, mergeHelpArticles, redactText, rememberError, sanitizeRoute, helpModuleForRoute,
  type HelpArticle, type ManagedArticleRow, type SupportDiagnostics,
} from "@pharmaxis/core/help-center";
import { supabase } from "./supabase";
import { cacheGet, cachePut } from "./cache";
import { isOnline } from "./network";
import { currentBuild, currentVersion } from "./updates";
import type { IconName } from "@/components/icons";

const extra = (Constants.expoConfig?.extra ?? {}) as { helpSiteUrl?: string };

/** The PharmAxis web app, which serves the help screenshots and the manual PDF. */
export const HELP_SITE_URL = (process.env.EXPO_PUBLIC_HELP_SITE_URL ?? extra.helpSiteUrl ?? "https://pharmaxis-one.vercel.app").replace(/\/+$/, "");
export const figureUrl = (name: string) => `${HELP_SITE_URL}/help/img/${name}.webp`;
export const MANUAL_PDF_URL = `${HELP_SITE_URL}/help/PharmAxis-User-Manual.pdf`;

/** Support channels configured for this build. Only channels that are set are ever shown. */
export function supportChannels() {
  const email = process.env.EXPO_PUBLIC_SUPPORT_EMAIL?.trim() || null;
  const whatsapp = process.env.EXPO_PUBLIC_SUPPORT_WHATSAPP?.replace(/[^\d]/g, "") || null;
  const hours = process.env.EXPO_PUBLIC_SUPPORT_HOURS?.trim() || null;
  return { email, whatsapp, hours };
}

export const MODULE_ICONS: Record<string, IconName> = {
  compass: "home", dashboard: "grid", pos: "cart", products: "pill", inventory: "box", purchasing: "truck", customers: "users",
  finance: "cash", reports: "chart", compliance: "shield", staff: "user", settings: "settings", workflows: "clipboard",
  android: "phone", offline: "wifioff", security: "key", support: "help",
};

export function uuid() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === "x" ? r : (r & 3) | 8).toString(16); });
}

// ───────────────────────────────────────── official articles (manual + editors' changes)
const ARTICLES_KEY = "help:managed";
let memo: HelpArticle[] | null = null;
const MANAGED_COLUMNS = "slug, module, kind, title, summary, body, steps, keywords, status, outdated_note, updated_at";

/** The manual's articles with the help editors' published changes. Works offline from the last copy. */
export function useHelpArticles(): HelpArticle[] {
  const [articles, setArticles] = useState<HelpArticle[]>(memo ?? MANUAL_ARTICLES);
  useEffect(() => {
    let live = true;
    void (async () => {
      const cached = await cacheGet<ManagedArticleRow[]>(ARTICLES_KEY).catch(() => null);
      if (cached && live && !memo) setArticles(mergeHelpArticles(cached.value));
      if (!isOnline()) return;
      const { data, error } = await supabase.from("help_articles").select(MANAGED_COLUMNS).order("slug");
      if (error || !data) return;
      await cachePut(ARTICLES_KEY, data).catch(() => undefined);
      memo = mergeHelpArticles(data as ManagedArticleRow[]);
      if (live) setArticles(memo);
    })();
    return () => { live = false; };
  }, []);
  return articles;
}

export function useHelpIndex(articles: HelpArticle[]) {
  return useMemo(() => buildHelpSearchIndex(articles, "android"), [articles]);
}

// ───────────────────────────────────────── recently viewed
const RECENT_KEY = "help:recent";
export async function recentArticles(): Promise<string[]> {
  return (await cacheGet<string[]>(RECENT_KEY).catch(() => null))?.value ?? [];
}
export async function rememberArticle(slug: string) {
  const list = (await recentArticles()).filter((s) => s !== slug);
  await cachePut(RECENT_KEY, [slug, ...list].slice(0, 8)).catch(() => undefined);
}

// ───────────────────────────────────────── diagnostics (no personal or pharmacy data)
let recentErrors: string[] = [];
/** Remembers error messages shown on screen (redacted) so a problem report can include them. */
export function noteAppError(message: string) {
  recentErrors = rememberError(recentErrors, redactText(message));
}

export function buildDiagnostics(fromRoute: string | null | undefined): SupportDiagnostics {
  const route = sanitizeRoute(fromRoute || "/help");
  let timezone: string | undefined;
  let language: string | undefined;
  try { const o = Intl.DateTimeFormat().resolvedOptions(); timezone = o.timeZone; language = o.locale; } catch { /* not available */ }
  const pc = Platform.constants as { Manufacturer?: string; Model?: string; Release?: string };
  return {
    platform: "android",
    app_version: currentVersion,
    build: String(currentBuild || ""),
    route,
    module: helpModuleForRoute(route, "android")?.id,
    device: [pc.Manufacturer, pc.Model].filter(Boolean).join(" ").slice(0, 80) || undefined,
    os: `${Platform.OS === "android" ? "Android" : Platform.OS} ${pc.Release ?? String(Platform.Version)}`,
    language,
    timezone,
    online: isOnline(),
    client_time: new Date().toISOString(),
    recent_errors: [...recentErrors],
  };
}
