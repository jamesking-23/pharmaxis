"use server";
import { inviteSchema } from "@pharmaxis/core";
import { callRpc, done, fail, type ActionState } from "@/lib/actions";
import { requireContext } from "@/lib/session";
import { getAdminAuthClient, getServerSupabase } from "@/lib/supabase/server";
import { SITE_URL } from "@/lib/env";

export async function inviteStaff(input: { email: string; full_name: string; role_ids: string[]; branch_id: string | null }): Promise<ActionState> {
  const ctx = await requireContext();
  const p = inviteSchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0]!.message);
  const r = await callRpc<string>("create_staff_invitation", { p_org: ctx.org.id, p_email: p.data.email, p_full_name: p.data.full_name, p_role_ids: p.data.role_ids, p_branch: p.data.branch_id ?? null });
  if (r.error) return fail(r.error);
  // The invitation is authorised and recorded above (RLS + permission check). The secret key is used
  // only to send the Supabase Auth invitation email, which has no user-level API.
  const adminAuth = getAdminAuthClient();
  if (!adminAuth) return done(`Invitation created. Email sending is not configured: ask ${p.data.email} to sign up at ${SITE_URL}/signup with this email address.`, ["/staff"]);
  const { error } = await adminAuth.inviteUserByEmail(p.data.email, { redirectTo: `${SITE_URL}/auth/callback?next=/reset-password`, data: { full_name: p.data.full_name } });
  if (error && !/already been registered|already registered/i.test(error.message)) return done(`Invitation recorded, but the email could not be sent (${error.message}). Ask them to sign up with this email.`, ["/staff"]);
  return done(error ? `${p.data.email} already has an account — they'll join when they next sign in.` : `Invitation emailed to ${p.data.email}`, ["/staff"]);
}

export async function revokeInvitation(id: string): Promise<ActionState> {
  const r = await callRpc("revoke_staff_invitation", { p_id: id });
  return r.error ? fail(r.error) : done("Invitation revoked", ["/staff"]);
}

export async function setMemberRoles(userId: string, assignments: { role_id: string; branch_id: string | null }[]): Promise<ActionState> {
  const ctx = await requireContext();
  if (assignments.length === 0) return fail("Assign at least one role (or suspend the member instead).");
  const r = await callRpc("set_member_roles", { p_org: ctx.org.id, p_user: userId, p_assignments: assignments });
  return r.error ? fail(r.error) : done("Roles updated", ["/staff"]);
}

export async function setMemberStatus(userId: string, active: boolean): Promise<ActionState> {
  const ctx = await requireContext();
  const r = await callRpc("set_member_status", { p_org: ctx.org.id, p_user: userId, p_status: active ? "active" : "suspended" });
  return r.error ? fail(r.error) : done(active ? "Access restored" : "Access suspended", ["/staff"]);
}

export async function saveRole(roleId: string | null, name: string, description: string, permissions: string[]): Promise<ActionState> {
  const ctx = await requireContext();
  if (name.trim().length < 2) return fail("Enter a role name");
  const supabase = await getServerSupabase();
  let id = roleId;
  if (!id) {
    const { data, error } = await supabase.from("roles").insert({ org_id: ctx.org.id, name: name.trim(), description }).select("id").single();
    if (error) return fail(error.code === "23505" ? "A role with this name exists." : error.message);
    id = data.id;
  } else {
    const { error } = await supabase.from("roles").update({ name: name.trim(), description }).eq("id", id);
    if (error) return fail(error.message);
    const { error: de } = await supabase.from("role_permissions").delete().eq("role_id", id);
    if (de) return fail(de.message);
  }
  if (permissions.length) {
    const { error } = await supabase.from("role_permissions").insert(permissions.map((p) => ({ role_id: id!, permission_code: p })));
    if (error) return fail(error.message);
  }
  return done(roleId ? "Role updated" : "Role created", ["/staff/roles", "/staff"]);
}

export async function removeMember(userId: string, reason: string): Promise<ActionState> {
  const ctx = await requireContext();
  const r = await callRpc("remove_member", { p_org: ctx.org.id, p_user: userId, p_reason: reason || null });
  return r.error ? fail(r.error) : done("Member removed. Their past records are kept.", ["/staff"]);
}

export async function makeOwner(userId: string, keepMyOwnership: boolean): Promise<ActionState> {
  const ctx = await requireContext();
  const r = await callRpc("transfer_ownership", { p_org: ctx.org.id, p_user: userId, p_keep_current_owner: keepMyOwnership });
  return r.error ? fail(r.error) : done(keepMyOwnership ? "Co-owner added" : "Ownership transferred. You are now an administrator.", ["/", "/staff"]);
}
