import "server-only";
import { getServerSupabase } from "./supabase/server";

/** Signs avatar paths (private bucket) for one hour. Missing or unreadable paths map to null. */
export async function signAvatars(paths: (string | null | undefined)[]): Promise<Map<string, string>> {
  const unique = [...new Set(paths.filter((p): p is string => !!p))];
  const out = new Map<string, string>();
  if (unique.length === 0) return out;
  const { data } = await (await getServerSupabase()).storage.from("avatars").createSignedUrls(unique, 3600);
  for (const r of data ?? []) if (r.signedUrl && r.path) out.set(r.path, r.signedUrl);
  return out;
}
