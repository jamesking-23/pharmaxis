import "server-only";
import { cache } from "react";
import { mergeHelpArticles, type HelpArticle, type ManagedArticleRow } from "@pharmaxis/core/help-center";
import { getServerSupabase } from "./supabase/server";

/** The caller's PharmAxis platform role (support team), if any. */
export const getPlatformRole = cache(async (): Promise<"support" | "editor" | "admin" | null> => {
  const supabase = await getServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("platform_staff").select("role").eq("user_id", user.id).maybeSingle();
  return (data?.role as "support" | "editor" | "admin" | undefined) ?? null;
});

export const canEditHelp = (r: string | null) => r === "editor" || r === "admin";
export const canSupport = (r: string | null) => r === "support" || r === "admin";

/** Editor-managed help rows visible to the caller (drafts only for editors, by RLS). */
export const getManagedRows = cache(async (): Promise<ManagedArticleRow[]> => {
  const supabase = await getServerSupabase();
  const { data } = await supabase.from("help_articles")
    .select("slug, module, kind, title, summary, body, steps, keywords, status, outdated_note, updated_at")
    .order("slug");
  return (data ?? []) as ManagedArticleRow[];
});

/** Official help: the manual's articles with the editors' changes applied. */
export const getHelpArticles = cache(async (includeDrafts = false): Promise<HelpArticle[]> => mergeHelpArticles(await getManagedRows(), includeDrafts));

/** Support channels configured for this installation. Only channels that are set are ever shown. */
export function supportChannels() {
  const email = process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || null;
  const whatsapp = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP?.replace(/[^\d]/g, "") || null;
  const hours = process.env.NEXT_PUBLIC_SUPPORT_HOURS?.trim() || null;
  return { email, whatsapp, hours };
}

export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "dev";
export const APP_BUILD = process.env.NEXT_PUBLIC_APP_BUILD ?? "local";
