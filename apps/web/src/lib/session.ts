import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { hasPermission, hasPermissionAnywhere, type Permission, type PermissionGrant } from "@pharmaxis/core";
import { getServerSupabase } from "@/lib/supabase/server";

export const ORG_COOKIE = "px_org";
export const BRANCH_COOKIE = "px_branch";

export interface OrgSummary {
  id: string;
  name: string;
  currency_code: string;
  timezone: string;
  onboarding_completed_at: string | null;
  is_owner: boolean;
}

export interface BranchSummary {
  id: string;
  name: string;
  code: string;
  status: string;
}

export interface AppContext {
  user: { id: string; email: string; fullName: string; avatarUrl: string | null };
  orgs: OrgSummary[];
  org: OrgSummary;
  branches: BranchSummary[];
  /** Selected branch, or null when viewing all branches (organisation-wide). */
  branch: BranchSummary | null;
  /** The branch used for branch-only operations (POS, receiving): selected or first. */
  workingBranch: BranchSummary | null;
  grants: PermissionGrant[];
  isOwner: boolean;
  can: (permission: Permission, branchId?: string | null) => boolean;
  canAnywhere: (permission: Permission) => boolean;
}

/** Resolves the signed-in user, active organisation, accessible branches and permissions. */
export const getContext = cache(async (): Promise<AppContext | null> => {
  const supabase = await getServerSupabase();
  // getClaims verifies the session JWT locally when the project uses asymmetric signing keys
  // (one network round trip fewer than getUser on every page). Data access is still enforced by RLS.
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims as { sub?: string; email?: string } | undefined;
  if (!claims?.sub) return null;
  const auth = { user: { id: claims.sub, email: claims.email } };

  const [{ data: profile }, { data: memberships }] = await Promise.all([
    supabase.from("profiles").select("full_name, email, default_org_id, avatar_path").eq("id", auth.user.id).maybeSingle(),
    supabase
      .from("memberships")
      .select("org_id, is_owner, status, organisations(id, name, currency_code, timezone, onboarding_completed_at)")
      .eq("user_id", auth.user.id)
      .eq("status", "active"),
  ]);

  const orgs: OrgSummary[] = (memberships ?? [])
    .filter((m) => m.organisations)
    .map((m) => {
      const o = m.organisations as unknown as Omit<OrgSummary, "is_owner">;
      return { ...o, is_owner: m.is_owner };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const user = { id: auth.user.id, email: auth.user.email ?? profile?.email ?? "", fullName: profile?.full_name || auth.user.email || "", avatarUrl: null as string | null };
  if (orgs.length === 0) {
    if (profile?.avatar_path) {
      const { data: signed } = await supabase.storage.from("avatars").createSignedUrl(profile.avatar_path, 3600);
      user.avatarUrl = signed?.signedUrl ?? null;
    }
    return { user, orgs, org: null as unknown as OrgSummary, branches: [], branch: null, workingBranch: null, grants: [], isOwner: false, can: () => false, canAnywhere: () => false };
  }

  const cookieStore = await cookies();
  const wantedOrg = cookieStore.get(ORG_COOKIE)?.value ?? profile?.default_org_id;
  const org = orgs.find((o) => o.id === wantedOrg) ?? orgs[0]!;

  const [permissionResult, branchResult, avatarResult] = await Promise.all([
    supabase.rpc("my_permissions", { p_org: org.id }),
    supabase.from("branches").select("id, name, code, status").eq("org_id", org.id).order("name"),
    profile?.avatar_path
      ? supabase.storage.from("avatars").createSignedUrl(profile.avatar_path, 3600)
      : Promise.resolve({ data: null }),
  ]);
  const grantRows = permissionResult.data;
  const branchRows = branchResult.data;
  user.avatarUrl = avatarResult.data?.signedUrl ?? null;
  const grants: PermissionGrant[] = (grantRows ?? []).map((g) => ({ permission_code: g.permission_code, branch_id: g.branch_id }));
  const orgWide = org.is_owner || grants.some((g) => g.branch_id === null);
  const grantedBranches = new Set(grants.map((g) => g.branch_id).filter(Boolean) as string[]);
  const branches = (branchRows ?? []).filter((b) => b.status === "active" && (orgWide || grantedBranches.has(b.id)));

  const wantedBranch = cookieStore.get(BRANCH_COOKIE)?.value;
  let branch: BranchSummary | null = branches.find((b) => b.id === wantedBranch) ?? null;
  // Users without organisation-wide access always work in a specific branch.
  if (!branch && (!orgWide || branches.length === 1)) branch = branches[0] ?? null;
  const workingBranch = branch ?? branches[0] ?? null;

  return {
    user,
    orgs,
    org,
    branches,
    branch,
    workingBranch,
    grants,
    isOwner: org.is_owner,
    can: (p, b) => hasPermission(grants, p, b === undefined ? (branch?.id ?? null) : b),
    canAnywhere: (p) => hasPermissionAnywhere(grants, p),
  };
});

/** For pages inside the app shell: ensures sign-in and an organisation. */
export async function requireContext(): Promise<AppContext> {
  const ctx = await getContext();
  if (!ctx) redirect("/login");
  if (ctx.orgs.length === 0) redirect("/onboarding");
  return ctx;
}

/** Page-level permission gate (UI only — the database enforces the same rule). */
export async function requirePermission(permission: Permission): Promise<AppContext> {
  const ctx = await requireContext();
  if (!ctx.canAnywhere(permission)) redirect("/dashboard?denied=" + encodeURIComponent(permission));
  return ctx;
}

/** Branch filter for queries: the selected branch, or every accessible branch. */
export function branchScope(ctx: AppContext): string[] {
  return ctx.branch ? [ctx.branch.id] : ctx.branches.map((b) => b.id);
}
