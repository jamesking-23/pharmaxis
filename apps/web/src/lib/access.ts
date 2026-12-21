import "server-only";
import type { OrgAccess } from "@pharmaxis/core";
import { getServerSupabase } from "./supabase/server";

/** The pharmacy's access (trial, paid, ended, on hold). Null if it could not be read (e.g. offline). */
export async function getOrgAccess(orgId: string): Promise<OrgAccess | null> {
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.rpc("my_org_access", { p_org: orgId });
  if (error || !data) return null;
  return data as unknown as OrgAccess;
}
