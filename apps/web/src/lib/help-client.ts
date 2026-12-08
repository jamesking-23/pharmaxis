"use client";
import { rememberError } from "@pharmaxis/core/help-center/support";

/**
 * Client-side helpers for the Help Centre: recently viewed articles and the last few error messages shown
 * (redacted), so a problem report can include them. Both live only in this browser.
 */
const RECENT = "px.help.recent";
const ERRORS = "px.help.errors";

function read<T>(storage: Storage | undefined, key: string, fallback: T): T {
  try { const v = storage?.getItem(key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
}
function write(storage: Storage | undefined, key: string, value: unknown) {
  try { storage?.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked: not essential */ }
}
const local = () => (typeof window === "undefined" ? undefined : window.localStorage);
const session = () => (typeof window === "undefined" ? undefined : window.sessionStorage);

export function recentArticles(): string[] { return read<string[]>(local(), RECENT, []); }
export function recordArticleView(slug: string) {
  write(local(), RECENT, [slug, ...recentArticles().filter((s) => s !== slug)].slice(0, 8));
}

export function recentErrors(): string[] { return read<string[]>(session(), ERRORS, []); }
export function recordClientError(message: string) {
  if (!message) return;
  write(session(), ERRORS, rememberError(recentErrors(), message));
}

export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "dev";
export const APP_BUILD = process.env.NEXT_PUBLIC_APP_BUILD ?? "local";
